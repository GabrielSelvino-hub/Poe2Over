import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generateRecoveryCode, generateShortCode, generateToken, hashSecret, normalizeShortCode, normCurrency } from './codes.js';
import type {
  CharacterSummary,
  ClanInfo,
  ClanInvite,
  ClanLoan,
  ClanLoanPayment,
  ClanRole,
  GearItemData,
  GearSnapshot,
  GuildCurrencyEntry,
  GuildStashItem,
  GuildStashLog,
  GuildWishlistItem,
  LoanKind,
  MapRunRecord,
  MemberStatsView,
  PlaySessionRecord,
  SocialStore,
  StashLogAction,
  StashRule,
  SyncPayload,
  UserProfile,
} from './types.js';

interface StoredUser extends UserProfile {
  tokenHash: string;
  recoveryHash: string;
}

interface StoredClan {
  id: string;
  name: string;
  tag: string;
  description: string;
  gggGuildName: string;
  gggGuildTag: string;
  gggGuildUrl: string;
  ownerId: string;
  createdAt: string;
}

interface StoredMember {
  clanId: string;
  userId: string;
  role: ClanRole;
  joinedAt: string;
}

interface StoredGear {
  id: string;
  characterId: string;
  snapshot: GearSnapshot;
}

interface StoredCurrency {
  clanId: string;
  league: string;
  currencyId: string;
  quantity: number;
  updatedBy: string;
  updatedAt: string;
}

interface LocalDbData {
  users: StoredUser[];
  clans: StoredClan[];
  members: StoredMember[];
  invites: ClanInvite[];
  characters: CharacterSummary[];
  gear: StoredGear[];
  sessions: PlaySessionRecord[];
  mapRuns: MapRunRecord[];
  stashItems: Omit<GuildStashItem, 'depositedByName' | 'reservedByName' | 'takenByName'>[];
  stashLogs: Omit<GuildStashLog, 'userName'>[];
  wishlist: Omit<GuildWishlistItem, 'userName' | 'fulfilledByName'>[];
  currencies: StoredCurrency[];
  loans: Omit<ClanLoan, 'lenderName' | 'borrowerName' | 'payments'>[];
  loanPayments: Omit<ClanLoanPayment, 'recordedByName'>[];
}

function emptyDb(): LocalDbData {
  return {
    users: [],
    clans: [],
    members: [],
    invites: [],
    characters: [],
    gear: [],
    sessions: [],
    mapRuns: [],
    stashItems: [],
    stashLogs: [],
    wishlist: [],
    currencies: [],
    loans: [],
    loanPayments: [],
  };
}

function rangeCutoff(range: '7d' | '30d' | 'all' = 'all'): number {
  if (range === '7d') return Date.now() - 7 * 86400 * 1000;
  if (range === '30d') return Date.now() - 30 * 86400 * 1000;
  return 0;
}

function buildSearchText(item: GearItemData, note = ''): string {
  const parts = [
    item.name,
    item.base,
    item.itemClass,
    item.rarity,
    note,
    ...(item.mods || []).map((m) => m.text),
    ...(item.properties || []).map((p) => `${p.label} ${p.value}`),
  ];
  return parts.join(' ').toLowerCase();
}

export class LocalSocialStore implements SocialStore {
  readonly kind = 'local' as const;
  private filePath: string | null;
  private db: LocalDbData;

  constructor(filePath: string | null = path.resolve(process.cwd(), '.local-db.json')) {
    this.filePath = filePath;
    this.db = this.load();
  }

  private load(): LocalDbData {
    if (!this.filePath) return emptyDb();
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<LocalDbData>;
        return { ...emptyDb(), ...parsed };
      }
    } catch {
      /* corrupt local file: start clean */
    }
    return emptyDb();
  }

  private persist(): void {
    if (!this.filePath) return;
    const tmp = this.filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  private uniqueShortCode(): string {
    for (let i = 0; i < 50; i++) {
      const code = generateShortCode(4);
      const usedByUser = this.db.users.some((u) => u.shareCode === code);
      const usedByInvite = this.db.invites.some((inv) => inv.code === code);
      if (!usedByUser && !usedByInvite) return code;
    }
    throw new Error('Falha ao gerar código único de 4 caracteres');
  }

  private userName(userId: string | null | undefined): string {
    if (!userId) return '';
    return this.db.users.find((u) => u.id === userId)?.displayName ?? 'Exilado';
  }

  private toPublicUser(u: StoredUser): UserProfile {
    return {
      id: u.id,
      displayName: u.displayName,
      poeAccount: u.poeAccount,
      shareCode: u.shareCode,
      shareEnabled: u.shareEnabled,
      createdAt: u.createdAt,
      lastSeenAt: u.lastSeenAt,
    };
  }

  private toClanInfo(c: StoredClan, role: ClanRole): ClanInfo {
    const memberCount = this.db.members.filter((m) => m.clanId === c.id).length;
    return { ...c, role, memberCount };
  }

  private buildMemberStats(user: StoredUser, role: ClanRole, joinedAt: string, clanId: string | null, league?: string, range: '7d' | '30d' | 'all' = 'all'): MemberStatsView {
    const cutoff = rangeCutoff(range);
    const userChars = this.db.characters
      .filter((c) => c.userId === user.id && (!league || league === 'all' || c.league === league))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const character = userChars[0] ?? null;

    const latestGear = character
      ? this.db.gear
          .filter((g) => g.characterId === character.id)
          .sort((a, b) => Date.parse(b.snapshot.capturedAt) - Date.parse(a.snapshot.capturedAt))[0]?.snapshot ?? null
      : null;

    const sessions = this.db.sessions
      .filter(
        (s) =>
          s.userId === user.id &&
          (!league || league === 'all' || s.league === league) &&
          Date.parse(s.startedAt) >= cutoff,
      )
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

    const maps = this.db.mapRuns.filter(
      (r) =>
        r.userId === user.id &&
        (!league || league === 'all' || r.league === league) &&
        Date.parse(r.startedAt) >= cutoff,
    );

    const sessionsSecs = sessions.reduce((acc, s) => acc + s.activeSecs, 0);
    const playedSecsTotal =
      range === 'all'
        ? Math.max(sessionsSecs, character?.playedSecsTotal ?? 0, character?.playedSecsCmd ?? 0)
        : sessionsSecs;
    const avgSessionSecs = sessions.length ? Math.round(sessionsSecs / sessions.length) : 0;
    const bestSessionSecs = sessions.length ? Math.max(...sessions.map((s) => s.activeSecs)) : 0;
    const lastSessionSecs = sessions[0]?.activeSecs ?? 0;

    const mapsDone = maps.length;
    const totalMapSecs = maps.reduce((acc, r) => acc + r.durationSecs, 0);
    const avgMapSecs = mapsDone ? Math.round(totalMapSecs / mapsDone) : 0;
    const bestMapSecs = mapsDone ? Math.min(...maps.map((r) => r.durationSecs)) : 0;
    const mapDeaths = maps.reduce((acc, r) => acc + r.deaths, 0);
    const deathsTotal =
      range === 'all'
        ? Math.max(mapDeaths, character?.deathsTotal ?? 0, character?.deathsCmd ?? 0)
        : mapDeaths + sessions.reduce((acc, s) => acc + s.deathsCount, 0);

    const clanLoans = clanId
      ? this.db.loans.filter(
          (l) =>
            l.clanId === clanId &&
            (!league || league === 'all' || l.league === league) &&
            Date.parse(l.createdAt) >= cutoff &&
            (l.status === 'active' || l.status === 'paid'),
        )
      : [];
    const loansLentCount = clanLoans.filter((l) => l.lenderId === user.id).length;
    const loansPaidCount = clanLoans.filter((l) => l.borrowerId === user.id && l.status === 'paid').length;

    return {
      userId: user.id,
      displayName: user.displayName,
      poeAccount: user.poeAccount,
      shareCode: user.shareCode,
      role,
      joinedAt,
      lastSeenAt: user.lastSeenAt,
      character,
      gear: latestGear,
      metrics: {
        playedSecsTotal,
        sessionsCount: sessions.length,
        avgSessionSecs,
        bestSessionSecs,
        lastSessionSecs,
        mapsDone,
        avgMapSecs,
        bestMapSecs,
        deathsTotal,
        mapDeaths,
        deathsPerMap: mapsDone > 0 ? Math.round((mapDeaths / mapsDone) * 100) / 100 : null,
        currentGold: character?.currentGold ?? 0,
        maxGold: character?.maxGold ?? 0,
        weaponDps: character?.weaponDps ?? latestGear?.summary.weaponDps ?? 0,
        currency: normCurrency(character?.currency),
        loansLentCount,
        loansPaidCount,
      },
    };
  }

  private addStashLog(clanId: string, userId: string, action: StashLogAction, itemLabel: string, detail = ''): void {
    this.db.stashLogs.unshift({
      id: crypto.randomUUID(),
      clanId,
      userId,
      action,
      itemLabel,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.db.stashLogs.length > 500) this.db.stashLogs.length = 500;
  }

  private hydrateStashItem(raw: LocalDbData['stashItems'][number]): GuildStashItem {
    // Auto-expire reservation
    if (raw.status === 'reserved' && raw.reservedUntil && Date.parse(raw.reservedUntil) < Date.now()) {
      raw.status = 'available';
      raw.reservedBy = null;
      raw.reservedUntil = null;
    }
    return {
      ...raw,
      depositedByName: this.userName(raw.depositedBy),
      reservedByName: raw.reservedBy ? this.userName(raw.reservedBy) : null,
      takenByName: raw.takenBy ? this.userName(raw.takenBy) : null,
    };
  }

  private hydrateLoan(raw: LocalDbData['loans'][number]): ClanLoan {
    const payments: ClanLoanPayment[] = this.db.loanPayments
      .filter((p) => p.loanId === raw.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((p) => ({ ...p, recordedByName: this.userName(p.recordedBy) }));
    return {
      ...raw,
      lenderName: this.userName(raw.lenderId),
      borrowerName: this.userName(raw.borrowerId),
      payments,
    };
  }

  async health() {
    return { ok: true, kind: this.kind };
  }

  async registerUser(displayName: string, poeAccount: string) {
    const token = generateToken();
    const recoveryCode = generateRecoveryCode();
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      displayName: displayName.trim(),
      poeAccount: poeAccount.trim(),
      tokenHash: hashSecret(token),
      recoveryHash: hashSecret(recoveryCode),
      shareCode: this.uniqueShortCode(),
      shareEnabled: true,
      createdAt: now,
      lastSeenAt: now,
    };
    this.db.users.push(user);
    this.persist();
    return { user: this.toPublicUser(user), token, recoveryCode };
  }

  async recoverUser(recoveryCode: string) {
    const rh = hashSecret(recoveryCode.toUpperCase());
    const user = this.db.users.find((u) => u.recoveryHash === rh);
    if (!user) return null;
    const token = generateToken();
    user.tokenHash = hashSecret(token);
    user.lastSeenAt = new Date().toISOString();
    this.persist();
    return { user: this.toPublicUser(user), token };
  }

  async findUserByToken(token: string) {
    const th = hashSecret(token);
    const user = this.db.users.find((u) => u.tokenHash === th);
    if (!user) return null;
    user.lastSeenAt = new Date().toISOString();
    return this.toPublicUser(user);
  }

  async updateProfile(userId: string, patch: { displayName?: string; poeAccount?: string; shareEnabled?: boolean; regenerateShareCode?: boolean }) {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) throw new Error('Usuário não encontrado');
    if (patch.displayName !== undefined) user.displayName = patch.displayName.trim();
    if (patch.poeAccount !== undefined) user.poeAccount = patch.poeAccount.trim();
    if (patch.shareEnabled !== undefined) user.shareEnabled = patch.shareEnabled;
    if (patch.regenerateShareCode) user.shareCode = this.uniqueShortCode();
    user.lastSeenAt = new Date().toISOString();
    this.persist();
    return this.toPublicUser(user);
  }

  async syncUserData(userId: string, payload: SyncPayload) {
    const now = new Date().toISOString();
    const user = this.db.users.find((u) => u.id === userId);
    if (user) user.lastSeenAt = now;

    let characterId: string | null = null;
    if (payload.character) {
      const c = payload.character;
      let existing = this.db.characters.find((x) => x.userId === userId && x.name === c.name && x.league === c.league);
      if (!existing) {
        existing = {
          id: crypto.randomUUID(),
          userId,
          name: c.name,
          className: c.className,
          level: c.level,
          league: c.league,
          playedSecsTotal: c.playedSecsTotal,
          playedSecsCmd: c.playedSecsCmd ?? null,
          deathsTotal: c.deathsTotal,
          deathsCmd: c.deathsCmd ?? null,
          currentGold: c.currentGold,
          maxGold: Math.max(c.currentGold, c.maxGold),
          weaponDps: c.weaponDps ?? 0,
          currency: normCurrency(c.currency),
          isActive: true,
          updatedAt: now,
        };
        this.db.characters.push(existing);
      } else {
        existing.className = c.className || existing.className;
        existing.level = Math.max(existing.level, c.level);
        existing.playedSecsTotal = Math.max(existing.playedSecsTotal, c.playedSecsTotal);
        if (c.playedSecsCmd != null) existing.playedSecsCmd = Math.max(existing.playedSecsCmd ?? 0, c.playedSecsCmd);
        existing.deathsTotal = Math.max(existing.deathsTotal, c.deathsTotal);
        if (c.deathsCmd != null) existing.deathsCmd = Math.max(existing.deathsCmd ?? 0, c.deathsCmd);
        existing.currentGold = c.currentGold;
        existing.maxGold = Math.max(existing.maxGold, c.maxGold, c.currentGold);
        if (c.weaponDps != null) existing.weaponDps = c.weaponDps;
        if (c.currency) existing.currency = normCurrency({ ...existing.currency, ...c.currency });
        existing.isActive = true;
        existing.updatedAt = now;
      }
      characterId = existing.id;
    }

    if (payload.gear && characterId) {
      this.db.gear.push({ id: crypto.randomUUID(), characterId, snapshot: payload.gear });
      const ch = this.db.characters.find((x) => x.id === characterId);
      if (ch && payload.gear.summary.weaponDps > 0) ch.weaponDps = payload.gear.summary.weaponDps;
    }

    if (payload.sessions?.length) {
      for (const s of payload.sessions) {
        const idx = this.db.sessions.findIndex((x) => x.id === s.id);
        const rec: PlaySessionRecord = { ...s, userId, characterId };
        if (idx >= 0) this.db.sessions[idx] = rec;
        else this.db.sessions.push(rec);
      }
    }

    if (payload.mapRuns?.length) {
      for (const r of payload.mapRuns) {
        const idx = this.db.mapRuns.findIndex((x) => x.id === r.id);
        const rec: MapRunRecord = { ...r, userId, characterId };
        if (idx >= 0) this.db.mapRuns[idx] = rec;
        else this.db.mapRuns.push(rec);
      }
    }

    this.persist();
    return { syncedAt: now, characterId };
  }

  async listUserClans(userId: string) {
    return this.db.members
      .filter((m) => m.userId === userId)
      .map((m) => {
        const c = this.db.clans.find((x) => x.id === m.clanId);
        return c ? this.toClanInfo(c, m.role) : null;
      })
      .filter((x): x is ClanInfo => x !== null);
  }

  async createClan(ownerId: string, input: { name: string; tag: string; description?: string; gggGuildName?: string; gggGuildTag?: string; gggGuildUrl?: string }) {
    const now = new Date().toISOString();
    const clan: StoredClan = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      tag: input.tag.trim().toUpperCase(),
      description: (input.description ?? '').trim(),
      gggGuildName: (input.gggGuildName ?? '').trim(),
      gggGuildTag: (input.gggGuildTag ?? '').trim().toUpperCase(),
      gggGuildUrl: (input.gggGuildUrl ?? '').trim(),
      ownerId,
      createdAt: now,
    };
    this.db.clans.push(clan);
    this.db.members.push({ clanId: clan.id, userId: ownerId, role: 'owner', joinedAt: now });
    const invite: ClanInvite = {
      code: this.uniqueShortCode(),
      clanId: clan.id,
      createdBy: ownerId,
      maxUses: null,
      usesCount: 0,
      expiresAt: null,
      revoked: false,
      createdAt: now,
    };
    this.db.invites.push(invite);
    this.persist();
    return { clan: this.toClanInfo(clan, 'owner'), invite };
  }

  async updateClan(clanId: string, userId: string, patch: { name?: string; tag?: string; description?: string; gggGuildName?: string; gggGuildTag?: string; gggGuildUrl?: string }) {
    const clan = this.db.clans.find((c) => c.id === clanId);
    if (!clan) throw new Error('Clã não encontrado');
    const role = await this.getClanRole(clanId, userId);
    if (role !== 'owner' && role !== 'officer') throw new Error('Sem permissão para editar o clã');
    if (patch.name !== undefined) clan.name = patch.name.trim();
    if (patch.tag !== undefined) clan.tag = patch.tag.trim().toUpperCase();
    if (patch.description !== undefined) clan.description = patch.description.trim();
    if (patch.gggGuildName !== undefined) clan.gggGuildName = patch.gggGuildName.trim();
    if (patch.gggGuildTag !== undefined) clan.gggGuildTag = patch.gggGuildTag.trim().toUpperCase();
    if (patch.gggGuildUrl !== undefined) clan.gggGuildUrl = patch.gggGuildUrl.trim();
    this.persist();
    return this.toClanInfo(clan, role);
  }

  async joinClanByCode(userId: string, rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const inv = this.db.invites.find((x) => x.code === code);
    if (!inv || inv.revoked) throw new Error('Código de convite inválido ou revogado');
    if (inv.expiresAt && Date.parse(inv.expiresAt) < Date.now()) throw new Error('Código de convite expirado');
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) throw new Error('Código de convite atingiu o limite de usos');
    const clan = this.db.clans.find((c) => c.id === inv.clanId);
    if (!clan) throw new Error('Clã não encontrado');

    const existing = this.db.members.find((m) => m.clanId === clan.id && m.userId === userId);
    if (existing) return { clan: this.toClanInfo(clan, existing.role), alreadyMember: true };

    this.db.members.push({ clanId: clan.id, userId, role: 'member', joinedAt: new Date().toISOString() });
    inv.usesCount += 1;
    this.persist();
    return { clan: this.toClanInfo(clan, 'member'), alreadyMember: false };
  }

  async leaveClan(clanId: string, userId: string) {
    const idx = this.db.members.findIndex((m) => m.clanId === clanId && m.userId === userId);
    if (idx < 0) return { deletedClan: false };
    const wasOwner = this.db.members[idx].role === 'owner';
    this.db.members.splice(idx, 1);
    const remaining = this.db.members.filter((m) => m.clanId === clanId);
    if (!remaining.length) {
      this.db.clans = this.db.clans.filter((c) => c.id !== clanId);
      this.db.invites = this.db.invites.filter((i) => i.clanId !== clanId);
      this.persist();
      return { deletedClan: true };
    }
    if (wasOwner) {
      remaining[0].role = 'owner';
      const clan = this.db.clans.find((c) => c.id === clanId);
      if (clan) clan.ownerId = remaining[0].userId;
    }
    this.persist();
    return { deletedClan: false };
  }

  async getClanRole(clanId: string, userId: string) {
    return this.db.members.find((m) => m.clanId === clanId && m.userId === userId)?.role ?? null;
  }

  async getClanDetail(clanId: string, league?: string, range: '7d' | '30d' | 'all' = 'all') {
    const clan = this.db.clans.find((c) => c.id === clanId);
    if (!clan) throw new Error('Clã não encontrado');
    const membersRaw = this.db.members.filter((m) => m.clanId === clanId);
    const memberIds = new Set(membersRaw.map((m) => m.userId));
    const leaguesSet = new Set<string>();
    for (const ch of this.db.characters) {
      if (memberIds.has(ch.userId) && ch.league) leaguesSet.add(ch.league);
    }
    const members: MemberStatsView[] = [];
    for (const m of membersRaw) {
      const user = this.db.users.find((u) => u.id === m.userId);
      if (!user) continue;
      members.push(this.buildMemberStats(user, m.role, m.joinedAt, clanId, league, range));
    }
    return {
      clan: this.toClanInfo(clan, 'member'),
      members,
      leagues: [...leaguesSet].sort(),
    };
  }

  async listInvites(clanId: string) {
    return this.db.invites
      .filter((i) => i.clanId === clanId && !i.revoked)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async createInvite(clanId: string, userId: string, opts: { maxUses?: number | null; expiresInHours?: number | null }) {
    const now = Date.now();
    const invite: ClanInvite = {
      code: this.uniqueShortCode(),
      clanId,
      createdBy: userId,
      maxUses: opts.maxUses ?? null,
      usesCount: 0,
      expiresAt: opts.expiresInHours ? new Date(now + opts.expiresInHours * 3600 * 1000).toISOString() : null,
      revoked: false,
      createdAt: new Date(now).toISOString(),
    };
    this.db.invites.push(invite);
    this.persist();
    return invite;
  }

  async revokeInvite(clanId: string, rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const inv = this.db.invites.find((i) => i.clanId === clanId && i.code === code);
    if (!inv) return false;
    inv.revoked = true;
    this.persist();
    return true;
  }

  async lookupCode(rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const inv = this.db.invites.find((i) => i.code === code && !i.revoked);
    if (inv && (!inv.expiresAt || Date.parse(inv.expiresAt) >= Date.now())) {
      const clan = this.db.clans.find((c) => c.id === inv.clanId);
      if (clan) {
        return {
          kind: 'clan' as const,
          code,
          clan: {
            id: clan.id,
            name: clan.name,
            tag: clan.tag,
            memberCount: this.db.members.filter((m) => m.clanId === clan.id).length,
          },
        };
      }
    }
    const profile = await this.getSharedProfile(code);
    if (profile) return { kind: 'profile' as const, code, profile };
    return null;
  }

  async getSharedProfile(rawCode: string, league?: string) {
    const code = normalizeShortCode(rawCode);
    const user = this.db.users.find((u) => u.shareCode === code && u.shareEnabled);
    if (!user) return null;
    return this.buildMemberStats(user, 'member', user.createdAt, null, league, 'all');
  }

  async listStash(clanId: string, league?: string) {
    const items = this.db.stashItems
      .filter((i) => i.clanId === clanId && (!league || league === 'all' || i.league === league))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((i) => this.hydrateStashItem(i));
    const logs = this.db.stashLogs
      .filter((l) => l.clanId === clanId)
      .slice(0, 60)
      .map((l) => ({ ...l, userName: this.userName(l.userId) }));
    return { items, logs };
  }

  async addStashItem(
    clanId: string,
    userId: string,
    input: { league: string; tabName: string; rule: StashRule; note?: string; estValueDiv?: number | null; item: GearItemData },
  ) {
    const now = new Date().toISOString();
    const raw: LocalDbData['stashItems'][number] = {
      id: crypto.randomUUID(),
      clanId,
      league: input.league || 'Standard',
      tabName: input.tabName.trim() || 'Geral',
      rule: input.rule,
      status: 'available',
      itemName: input.item.name,
      itemBase: input.item.base || '',
      itemClass: input.item.itemClass || '',
      slot: input.item.slot || 'other',
      rarity: input.item.rarity || 'Rare',
      itemLevel: input.item.itemLevel ?? null,
      levelReq: input.item.levelReq ?? null,
      weaponDps: input.item.dps?.total ?? null,
      estValueDiv: input.estValueDiv ?? null,
      note: (input.note ?? '').trim(),
      itemJson: input.item,
      searchText: buildSearchText(input.item, input.note),
      depositedBy: userId,
      reservedBy: null,
      reservedUntil: null,
      takenBy: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.stashItems.unshift(raw);
    this.addStashLog(clanId, userId, 'deposit', raw.itemName, `${raw.tabName} (${raw.rule})`);
    this.persist();
    return this.hydrateStashItem(raw);
  }

  async updateStashItem(
    clanId: string,
    itemId: string,
    userId: string,
    action:
      | { type: 'edit'; tabName?: string; rule?: StashRule; note?: string }
      | { type: 'reserve'; hours?: number }
      | { type: 'unreserve' }
      | { type: 'take'; createLoan?: boolean }
      | { type: 'return' },
  ) {
    const raw = this.db.stashItems.find((i) => i.clanId === clanId && i.id === itemId);
    if (!raw) throw new Error('Item não encontrado no baú');
    const now = new Date().toISOString();
    let createdLoanId: string | undefined;

    if (action.type === 'edit') {
      if (action.tabName !== undefined) raw.tabName = action.tabName.trim() || raw.tabName;
      if (action.rule !== undefined) raw.rule = action.rule;
      if (action.note !== undefined) raw.note = action.note.trim();
      raw.searchText = buildSearchText(raw.itemJson, raw.note);
    } else if (action.type === 'reserve') {
      const hours = Math.max(1, Math.min(72, action.hours ?? 2));
      raw.status = 'reserved';
      raw.reservedBy = userId;
      raw.reservedUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      this.addStashLog(clanId, userId, 'reserve', raw.itemName, `${hours}h`);
    } else if (action.type === 'unreserve') {
      raw.status = 'available';
      raw.reservedBy = null;
      raw.reservedUntil = null;
      this.addStashLog(clanId, userId, 'unreserve', raw.itemName);
    } else if (action.type === 'take') {
      raw.status = 'taken';
      raw.takenBy = userId;
      raw.reservedBy = null;
      raw.reservedUntil = null;
      this.addStashLog(clanId, userId, 'take', raw.itemName, raw.tabName);
      if (action.createLoan && raw.depositedBy !== userId) {
        const loan = await this.createLoan(clanId, userId, {
          league: raw.league,
          lenderId: raw.depositedBy,
          borrowerId: userId,
          kind: 'item',
          itemLabel: raw.itemName,
          itemJson: raw.itemJson,
          stashItemId: raw.id,
          note: `Retirado do Baú da Guilda (${raw.tabName})`,
        });
        createdLoanId = loan.id;
      }
    } else if (action.type === 'return') {
      raw.status = 'available';
      raw.takenBy = null;
      raw.reservedBy = null;
      raw.reservedUntil = null;
      this.addStashLog(clanId, userId, 'return', raw.itemName, raw.tabName);
    }
    raw.updatedAt = now;
    this.persist();
    return { item: this.hydrateStashItem(raw), createdLoanId };
  }

  async deleteStashItem(clanId: string, itemId: string, userId: string) {
    const idx = this.db.stashItems.findIndex((i) => i.clanId === clanId && i.id === itemId);
    if (idx < 0) return false;
    const [removed] = this.db.stashItems.splice(idx, 1);
    this.addStashLog(clanId, userId, 'remove', removed.itemName, removed.tabName);
    this.persist();
    return true;
  }

  async listWishlist(clanId: string, league?: string) {
    return this.db.wishlist
      .filter((w) => w.clanId === clanId && (!league || league === 'all' || w.league === league))
      .sort((a, b) => Number(a.fulfilled) - Number(b.fulfilled) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((w) => ({
        ...w,
        userName: this.userName(w.userId),
        fulfilledByName: w.fulfilledBy ? this.userName(w.fulfilledBy) : null,
      }));
  }

  async addWishlistItem(clanId: string, userId: string, input: { league: string; title: string; category?: string; details?: string }) {
    const raw = {
      id: crypto.randomUUID(),
      clanId,
      userId,
      league: input.league || 'Standard',
      title: input.title.trim(),
      category: input.category?.trim() || 'gear',
      details: input.details?.trim() || '',
      fulfilled: false,
      fulfilledBy: null,
      createdAt: new Date().toISOString(),
    };
    this.db.wishlist.unshift(raw);
    this.persist();
    return { ...raw, userName: this.userName(userId), fulfilledByName: null };
  }

  async toggleWishlistItem(clanId: string, wishId: string, userId: string, fulfilled: boolean) {
    const w = this.db.wishlist.find((x) => x.clanId === clanId && x.id === wishId);
    if (!w) throw new Error('Pedido não encontrado');
    w.fulfilled = fulfilled;
    w.fulfilledBy = fulfilled ? userId : null;
    this.persist();
    return { ...w, userName: this.userName(w.userId), fulfilledByName: w.fulfilledBy ? this.userName(w.fulfilledBy) : null };
  }

  async deleteWishlistItem(clanId: string, wishId: string) {
    const before = this.db.wishlist.length;
    this.db.wishlist = this.db.wishlist.filter((x) => !(x.clanId === clanId && x.id === wishId));
    if (this.db.wishlist.length !== before) this.persist();
    return this.db.wishlist.length !== before;
  }

  async listCurrencies(clanId: string, league: string) {
    return this.db.currencies
      .filter((c) => c.clanId === clanId && c.league === league)
      .sort((a, b) => b.quantity - a.quantity)
      .map((c) => ({
        currencyId: c.currencyId,
        quantity: c.quantity,
        updatedByName: this.userName(c.updatedBy),
        updatedAt: c.updatedAt,
      }));
  }

  async adjustCurrency(
    clanId: string,
    userId: string,
    input: { league: string; currencyId: string; delta?: number; setQuantity?: number; note?: string },
  ) {
    const now = new Date().toISOString();
    let entry = this.db.currencies.find((c) => c.clanId === clanId && c.league === input.league && c.currencyId === input.currencyId);
    const prev = entry?.quantity ?? 0;
    const next = Math.max(0, input.setQuantity !== undefined ? input.setQuantity : prev + (input.delta ?? 0));
    if (!entry) {
      entry = { clanId, league: input.league, currencyId: input.currencyId, quantity: next, updatedBy: userId, updatedAt: now };
      this.db.currencies.push(entry);
    } else {
      entry.quantity = next;
      entry.updatedBy = userId;
      entry.updatedAt = now;
    }
    const diff = next - prev;
    if (diff !== 0) {
      this.addStashLog(
        clanId,
        userId,
        diff > 0 ? 'currency_in' : 'currency_out',
        `${diff > 0 ? '+' : ''}${diff} ${input.currencyId}`,
        input.note || `Saldo: ${next}`,
      );
    }
    this.persist();
    return { currencyId: entry.currencyId, quantity: entry.quantity, updatedByName: this.userName(userId), updatedAt: now };
  }

  async listLoans(clanId: string, league?: string) {
    return this.db.loans
      .filter((l) => l.clanId === clanId && (!league || league === 'all' || l.league === league))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((l) => this.hydrateLoan(l));
  }

  async createLoan(
    clanId: string,
    createdBy: string,
    input: {
      league: string;
      lenderId: string;
      borrowerId: string;
      kind: LoanKind;
      currencyId?: string | null;
      amountTotal?: number | null;
      refRateDiv?: number | null;
      itemLabel?: string | null;
      itemJson?: GearItemData | null;
      stashItemId?: string | null;
      note?: string;
      dueDate?: string | null;
    },
  ) {
    if (input.lenderId === input.borrowerId) throw new Error('Credor e devedor não podem ser a mesma pessoa');
    const now = new Date().toISOString();
    const raw: LocalDbData['loans'][number] = {
      id: crypto.randomUUID(),
      clanId,
      league: input.league || 'Standard',
      lenderId: input.lenderId,
      borrowerId: input.borrowerId,
      createdBy,
      kind: input.kind,
      currencyId: input.kind === 'currency' ? input.currencyId || 'divine' : null,
      amountTotal: input.kind === 'currency' ? Number(input.amountTotal || 0) : null,
      amountPaid: 0,
      refRateDiv: input.refRateDiv ?? null,
      itemLabel: input.kind === 'item' ? input.itemLabel || input.itemJson?.name || 'Item' : null,
      itemJson: input.kind === 'item' ? input.itemJson ?? null : null,
      stashItemId: input.stashItemId ?? null,
      note: (input.note ?? '').trim(),
      dueDate: input.dueDate ?? null,
      status: 'pending_confirm',
      confirmedAt: null,
      paidAt: null,
      createdAt: now,
    };
    this.db.loans.unshift(raw);
    this.persist();
    return this.hydrateLoan(raw);
  }

  async updateLoanStatus(clanId: string, loanId: string, userId: string, action: 'confirm' | 'cancel' | 'mark_returned', returnToStash = false) {
    const loan = this.db.loans.find((l) => l.clanId === clanId && l.id === loanId);
    if (!loan) throw new Error('Empréstimo não encontrado');
    if (userId !== loan.lenderId && userId !== loan.borrowerId) throw new Error('Apenas envolvidos podem alterar este empréstimo');
    const now = new Date().toISOString();

    if (action === 'confirm') {
      if (loan.status !== 'pending_confirm') throw new Error('Empréstimo não está aguardando confirmação');
      if (userId === loan.createdBy) throw new Error('A outra parte do empréstimo precisa confirmar');
      loan.status = 'active';
      loan.confirmedAt = now;
    } else if (action === 'cancel') {
      if (loan.status === 'paid') throw new Error('Empréstimo já quitado não pode ser cancelado');
      loan.status = 'cancelled';
    } else if (action === 'mark_returned') {
      if (loan.kind === 'currency' && loan.amountTotal != null) {
        loan.amountPaid = loan.amountTotal;
      }
      loan.status = 'paid';
      loan.paidAt = now;
      if (returnToStash && loan.stashItemId) {
        const st = this.db.stashItems.find((i) => i.id === loan.stashItemId && i.clanId === clanId);
        if (st) {
          st.status = 'available';
          st.takenBy = null;
          st.updatedAt = now;
          this.addStashLog(clanId, userId, 'return', st.itemName, 'Devolvido via empréstimo');
        }
      }
    }

    this.persist();
    return this.hydrateLoan(loan);
  }

  async addLoanPayment(clanId: string, loanId: string, userId: string, amount: number, note = '') {
    const loan = this.db.loans.find((l) => l.clanId === clanId && l.id === loanId);
    if (!loan) throw new Error('Empréstimo não encontrado');
    if (loan.kind !== 'currency' || loan.amountTotal == null) throw new Error('Pagamento parcial só vale para empréstimo de moedas');
    if (loan.status !== 'active' && loan.status !== 'pending_confirm') throw new Error('Empréstimo não está ativo');
    if (userId !== loan.lenderId && userId !== loan.borrowerId) throw new Error('Sem permissão');

    const now = new Date().toISOString();
    if (loan.status === 'pending_confirm') {
      loan.status = 'active';
      loan.confirmedAt = now;
    }
    this.db.loanPayments.push({
      id: crypto.randomUUID(),
      loanId: loan.id,
      recordedBy: userId,
      amount,
      note: note.trim(),
      createdAt: now,
    });
    loan.amountPaid = Math.round((loan.amountPaid + amount) * 100) / 100;
    if (loan.amountPaid >= loan.amountTotal) {
      loan.amountPaid = loan.amountTotal;
      loan.status = 'paid';
      loan.paidAt = now;
    }
    this.persist();
    return this.hydrateLoan(loan);
  }
}
