import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateRecoveryCode,
  generateShortCode,
  generateToken,
  hashSecret,
  normalizeShortCode,
  normCurrency,
} from './codes.js';
import {
  MAX_FILTERS_PER_USER,
  MAX_REVISIONS_PER_FILTER,
  LootFilterError,
  assertCanPublish,
  assertFilterContent,
} from './loot-filter-policy.js';
import type {
  CharacterSummary,
  ClanInfo,
  ClanInvite,
  ClanLoan,
  ClanLoanPayment,
  ClanLootFilter,
  ClanRole,
  GearItemData,
  GearSnapshot,
  GuildCurrencyEntry,
  GuildStashItem,
  GuildStashLog,
  GuildWishlistItem,
  LoanKind,
  LootFilterRevisionInfo,
  LootFilterRevisionInput,
  MapRunRecord,
  MemberCharacterGear,
  MemberStatsView,
  OwnLootFilter,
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
  /** Absent in databases created before this option: treated as false (code hidden from plain members). */
  inviteVisibleToMembers?: boolean;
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
  /** Loot filters: private library, immutable revisions (with text) and explicit per-clan publications. */
  lootFilters: StoredLootFilter[];
  lootFilterRevisions: StoredLootFilterRevision[];
  lootFilterPublications: StoredLootFilterPublication[];
}

interface StoredLootFilter {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredLootFilterRevision extends LootFilterRevisionInfo {
  filterId: string;
  content: string;
}

interface StoredLootFilterPublication {
  clanId: string;
  filterId: string;
  revisionId: string;
  publishedAt: string;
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
    lootFilters: [],
    lootFilterRevisions: [],
    lootFilterPublications: [],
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
      dev: u.dev === true,
      createdAt: u.createdAt,
      lastSeenAt: u.lastSeenAt,
    };
  }

  private toClanInfo(c: StoredClan, role: ClanRole): ClanInfo {
    const memberCount = this.db.members.filter((m) => m.clanId === c.id).length;
    return { ...c, role, memberCount, inviteVisibleToMembers: !!c.inviteVisibleToMembers };
  }

  private buildMemberStats(
    user: StoredUser,
    role: ClanRole,
    joinedAt: string,
    clanId: string | null,
    league?: string,
    range: '7d' | '30d' | 'all' = 'all',
  ): MemberStatsView {
    const cutoff = rangeCutoff(range);
    const userChars = this.db.characters
      .filter((c) => c.userId === user.id && (!league || league === 'all' || c.league === league))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const character = userChars[0] ?? null;

    const latestGear = character
      ? (this.db.gear
          .filter((g) => g.characterId === character.id)
          .sort((a, b) => Date.parse(b.snapshot.capturedAt) - Date.parse(a.snapshot.capturedAt))[0]
          ?.snapshot ?? null)
      : null;

    // Every character with a shared gear snapshot (same visibility as `gear` above), newest first.
    const characters: MemberCharacterGear[] = [];
    for (const ch of userChars) {
      if (characters.length >= 12) break;
      const snap = this.db.gear
        .filter((g) => g.characterId === ch.id)
        .sort(
          (a, b) => Date.parse(b.snapshot.capturedAt) - Date.parse(a.snapshot.capturedAt),
        )[0]?.snapshot;
      if (snap) characters.push({ character: ch, gear: snap });
    }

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
    const loansPaidCount = clanLoans.filter(
      (l) => l.borrowerId === user.id && l.status === 'paid',
    ).length;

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
      characters,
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

  private addStashLog(
    clanId: string,
    userId: string,
    action: StashLogAction,
    itemLabel: string,
    detail = '',
  ): void {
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
    if (
      raw.status === 'reserved' &&
      raw.reservedUntil &&
      Date.parse(raw.reservedUntil) < Date.now()
    ) {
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
      dev: false,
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

  async regenerateRecoveryCode(userId: string) {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) return null;
    const previousHash = user.recoveryHash;
    const recoveryCode = generateRecoveryCode();
    user.recoveryHash = hashSecret(recoveryCode);
    try {
      this.persist();
    } catch (err) {
      user.recoveryHash = previousHash; // the old code keeps working if nothing was saved
      throw err;
    }
    return { recoveryCode };
  }

  async findUserByToken(token: string) {
    const th = hashSecret(token);
    const user = this.db.users.find((u) => u.tokenHash === th);
    if (!user) return null;
    user.lastSeenAt = new Date().toISOString();
    return this.toPublicUser(user);
  }

  async updateProfile(
    userId: string,
    patch: {
      displayName?: string;
      poeAccount?: string;
      shareEnabled?: boolean;
      regenerateShareCode?: boolean;
    },
  ) {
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

  /** Stable profile id first (rename-safe); otherwise the legacy (name, league) key. Never crosses users. */
  private findCharacter(
    userId: string,
    profileId: string | undefined,
    name: string,
    league: string,
  ) {
    if (profileId) {
      const byProfile = this.db.characters.find(
        (x) => x.userId === userId && x.profileId === profileId,
      );
      if (byProfile) return byProfile;
    }
    return this.db.characters.find(
      (x) => x.userId === userId && x.name === name && x.league === league,
    );
  }

  /** Attaches the stable id to a legacy row and applies a rename/league change unless it would collide with another row. */
  private adoptProfile(
    ch: CharacterSummary,
    userId: string,
    profileId: string | undefined,
    name: string,
    league: string,
  ): void {
    if (!profileId) return;
    if (!ch.profileId) ch.profileId = profileId;
    if (ch.profileId !== profileId) return;
    if (ch.name === name && ch.league === league) return;
    const clash = this.db.characters.some(
      (x) => x.userId === userId && x.id !== ch.id && x.name === name && x.league === league,
    );
    if (!clash) {
      ch.name = name;
      ch.league = league;
    }
  }

  /** Appends a snapshot unless this exact capture is already stored (a repeated sync never duplicates). */
  private addGearSnapshot(characterId: string, snapshot: GearSnapshot): void {
    const dup = this.db.gear.some(
      (g) => g.characterId === characterId && g.snapshot.capturedAt === snapshot.capturedAt,
    );
    if (!dup) this.db.gear.push({ id: crypto.randomUUID(), characterId, snapshot });
  }

  async syncUserData(userId: string, payload: SyncPayload) {
    const now = new Date().toISOString();
    const user = this.db.users.find((u) => u.id === userId);
    if (user) user.lastSeenAt = now;

    let characterId: string | null = null;
    if (payload.character) {
      const c = payload.character;
      let existing = this.findCharacter(userId, c.profileId, c.name, c.league);
      if (!existing) {
        existing = {
          id: crypto.randomUUID(),
          profileId: c.profileId ?? null,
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
        this.adoptProfile(existing, userId, c.profileId, c.name, c.league);
        existing.className = c.className || existing.className;
        existing.level = Math.max(existing.level, c.level);
        existing.playedSecsTotal = Math.max(existing.playedSecsTotal, c.playedSecsTotal);
        if (c.playedSecsCmd != null)
          existing.playedSecsCmd = Math.max(existing.playedSecsCmd ?? 0, c.playedSecsCmd);
        existing.deathsTotal = Math.max(existing.deathsTotal, c.deathsTotal);
        if (c.deathsCmd != null)
          existing.deathsCmd = Math.max(existing.deathsCmd ?? 0, c.deathsCmd);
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
      this.addGearSnapshot(characterId, payload.gear);
      const ch = this.db.characters.find((x) => x.id === characterId);
      if (ch && payload.gear.summary.weaponDps > 0) ch.weaponDps = payload.gear.summary.weaponDps;
    }

    // Other character profiles: identity + gear only (stats stay with the live character), never invents a character.
    for (const p of payload.gearProfiles ?? []) {
      let ch = this.findCharacter(userId, p.profileId, p.name, p.league);
      if (!ch) {
        ch = {
          id: crypto.randomUUID(),
          profileId: p.profileId,
          userId,
          name: p.name,
          className: p.className,
          level: p.level,
          league: p.league,
          playedSecsTotal: 0,
          playedSecsCmd: null,
          deathsTotal: 0,
          deathsCmd: null,
          currentGold: 0,
          maxGold: 0,
          weaponDps: p.gear.summary.weaponDps,
          currency: normCurrency(undefined),
          isActive: false,
          updatedAt: p.gear.capturedAt || now,
        };
        this.db.characters.push(ch);
      } else {
        this.adoptProfile(ch, userId, p.profileId, p.name, p.league);
        ch.className = p.className || ch.className;
        ch.level = Math.max(ch.level, p.level);
        if (p.gear.summary.weaponDps > 0) ch.weaponDps = p.gear.summary.weaponDps;
      }
      this.addGearSnapshot(ch.id, p.gear);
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

  async createClan(
    ownerId: string,
    input: {
      name: string;
      tag: string;
      description?: string;
      gggGuildName?: string;
      gggGuildTag?: string;
      gggGuildUrl?: string;
    },
  ) {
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
      inviteVisibleToMembers: false,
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

  async updateClan(
    clanId: string,
    userId: string,
    patch: {
      name?: string;
      tag?: string;
      description?: string;
      gggGuildName?: string;
      gggGuildTag?: string;
      gggGuildUrl?: string;
    },
  ) {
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
    if (inv.expiresAt && Date.parse(inv.expiresAt) < Date.now())
      throw new Error('Código de convite expirado');
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses)
      throw new Error('Código de convite atingiu o limite de usos');
    const clan = this.db.clans.find((c) => c.id === inv.clanId);
    if (!clan) throw new Error('Clã não encontrado');

    const existing = this.db.members.find((m) => m.clanId === clan.id && m.userId === userId);
    if (existing) return { clan: this.toClanInfo(clan, existing.role), alreadyMember: true };

    this.db.members.push({
      clanId: clan.id,
      userId,
      role: 'member',
      joinedAt: new Date().toISOString(),
    });
    inv.usesCount += 1;
    this.persist();
    return { clan: this.toClanInfo(clan, 'member'), alreadyMember: false };
  }

  async leaveClan(clanId: string, userId: string) {
    const idx = this.db.members.findIndex((m) => m.clanId === clanId && m.userId === userId);
    if (idx < 0) return { deletedClan: false };
    const wasOwner = this.db.members[idx].role === 'owner';
    this.db.members.splice(idx, 1);
    // Leaving a clan ends the member's filter publications there; they are not restored if the member rejoins.
    const ownFilterIds = new Set(
      this.db.lootFilters.filter((f) => f.ownerId === userId).map((f) => f.id),
    );
    this.db.lootFilterPublications = this.db.lootFilterPublications.filter(
      (p) => !(p.clanId === clanId && ownFilterIds.has(p.filterId)),
    );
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

  async createInvite(
    clanId: string,
    userId: string,
    opts: { maxUses?: number | null; expiresInHours?: number | null },
  ) {
    const now = Date.now();
    const invite: ClanInvite = {
      code: this.uniqueShortCode(),
      clanId,
      createdBy: userId,
      maxUses: opts.maxUses ?? null,
      usesCount: 0,
      expiresAt: opts.expiresInHours
        ? new Date(now + opts.expiresInHours * 3600 * 1000).toISOString()
        : null,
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

  async getInviteVisibility(clanId: string) {
    return !!this.db.clans.find((c) => c.id === clanId)?.inviteVisibleToMembers;
  }

  async setInviteVisibility(clanId: string, visible: boolean) {
    const clan = this.db.clans.find((c) => c.id === clanId);
    if (!clan) return false;
    clan.inviteVisibleToMembers = visible;
    this.persist();
    return true;
  }

  async setMemberRole(clanId: string, userId: string, role: 'officer' | 'member') {
    const m = this.db.members.find((x) => x.clanId === clanId && x.userId === userId);
    // The owner row is never touched here: ownership is not transferred by designating officers.
    if (!m || m.role === 'owner') return false;
    m.role = role;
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
    input: {
      league: string;
      tabName: string;
      rule: StashRule;
      note?: string;
      estValueDiv?: number | null;
      item: GearItemData;
    },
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
      .sort(
        (a, b) =>
          Number(a.fulfilled) - Number(b.fulfilled) ||
          Date.parse(b.createdAt) - Date.parse(a.createdAt),
      )
      .map((w) => ({
        ...w,
        userName: this.userName(w.userId),
        fulfilledByName: w.fulfilledBy ? this.userName(w.fulfilledBy) : null,
      }));
  }

  async addWishlistItem(
    clanId: string,
    userId: string,
    input: { league: string; title: string; category?: string; details?: string },
  ) {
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
    return {
      ...w,
      userName: this.userName(w.userId),
      fulfilledByName: w.fulfilledBy ? this.userName(w.fulfilledBy) : null,
    };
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
    input: {
      league: string;
      currencyId: string;
      delta?: number;
      setQuantity?: number;
      note?: string;
    },
  ) {
    const now = new Date().toISOString();
    let entry = this.db.currencies.find(
      (c) => c.clanId === clanId && c.league === input.league && c.currencyId === input.currencyId,
    );
    const prev = entry?.quantity ?? 0;
    const next = Math.max(
      0,
      input.setQuantity !== undefined ? input.setQuantity : prev + (input.delta ?? 0),
    );
    if (!entry) {
      entry = {
        clanId,
        league: input.league,
        currencyId: input.currencyId,
        quantity: next,
        updatedBy: userId,
        updatedAt: now,
      };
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
    return {
      currencyId: entry.currencyId,
      quantity: entry.quantity,
      updatedByName: this.userName(userId),
      updatedAt: now,
    };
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
    if (input.lenderId === input.borrowerId)
      throw new Error('Credor e devedor não podem ser a mesma pessoa');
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
      itemJson: input.kind === 'item' ? (input.itemJson ?? null) : null,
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

  async updateLoanStatus(
    clanId: string,
    loanId: string,
    userId: string,
    action: 'confirm' | 'cancel' | 'mark_returned',
    returnToStash = false,
  ) {
    const loan = this.db.loans.find((l) => l.clanId === clanId && l.id === loanId);
    if (!loan) throw new Error('Empréstimo não encontrado');
    if (userId !== loan.lenderId && userId !== loan.borrowerId)
      throw new Error('Apenas envolvidos podem alterar este empréstimo');
    const now = new Date().toISOString();

    if (action === 'confirm') {
      if (loan.status !== 'pending_confirm')
        throw new Error('Empréstimo não está aguardando confirmação');
      if (userId === loan.createdBy)
        throw new Error('A outra parte do empréstimo precisa confirmar');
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
    if (loan.kind !== 'currency' || loan.amountTotal == null)
      throw new Error('Pagamento parcial só vale para empréstimo de moedas');
    if (loan.status !== 'active' && loan.status !== 'pending_confirm')
      throw new Error('Empréstimo não está ativo');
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

  // --- Loot filters ---
  private revisionInfo(r: StoredLootFilterRevision): LootFilterRevisionInfo {
    return {
      id: r.id,
      revision: r.revision,
      filterVersion: r.filterVersion,
      league: r.league,
      patch: r.patch,
      credits: r.credits,
      thirdParty: r.thirdParty,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      createdAt: r.createdAt,
    };
  }

  private revisionsOf(filterId: string): StoredLootFilterRevision[] {
    return this.db.lootFilterRevisions
      .filter((r) => r.filterId === filterId)
      .sort((a, b) => b.revision - a.revision);
  }

  private hydrateOwnFilter(f: StoredLootFilter): OwnLootFilter {
    return {
      id: f.id,
      title: f.title,
      description: f.description,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
      revisions: this.revisionsOf(f.id).map((r) => this.revisionInfo(r)),
      publications: this.db.lootFilterPublications
        .filter((p) => p.filterId === f.id)
        .map((p) => ({ clanId: p.clanId, revisionId: p.revisionId, publishedAt: p.publishedAt })),
    };
  }

  private ownFilter(userId: string, filterId: string): StoredLootFilter | undefined {
    return this.db.lootFilters.find((f) => f.id === filterId && f.ownerId === userId);
  }

  private pushRevision(filter: StoredLootFilter, input: LootFilterRevisionInput): void {
    const { sizeBytes, sha256 } = assertFilterContent(input.content);
    const existing = this.revisionsOf(filter.id);
    const latest = existing[0];
    // Same text and same metadata as the latest revision: recognised by hash, nothing is duplicated.
    if (
      latest &&
      latest.sha256 === sha256 &&
      latest.filterVersion === input.filterVersion &&
      latest.league === input.league &&
      latest.patch === input.patch &&
      latest.credits === input.credits &&
      latest.thirdParty === input.thirdParty
    ) {
      return;
    }
    if (existing.length >= MAX_REVISIONS_PER_FILTER) {
      throw new LootFilterError(
        409,
        `Limite de ${MAX_REVISIONS_PER_FILTER} revisões por filtro atingido. Apague o filtro e envie de novo.`,
      );
    }
    const now = new Date().toISOString();
    this.db.lootFilterRevisions.push({
      id: crypto.randomUUID(),
      filterId: filter.id,
      revision: (latest?.revision ?? 0) + 1,
      filterVersion: input.filterVersion,
      league: input.league,
      patch: input.patch,
      credits: input.credits,
      thirdParty: input.thirdParty,
      sizeBytes,
      sha256,
      content: input.content,
      createdAt: now,
    });
    filter.updatedAt = now;
  }

  async createLootFilter(
    userId: string,
    input: { title: string; description: string } & LootFilterRevisionInput,
  ) {
    if (this.db.lootFilters.filter((f) => f.ownerId === userId).length >= MAX_FILTERS_PER_USER) {
      throw new LootFilterError(
        409,
        `Limite de ${MAX_FILTERS_PER_USER} filtros por usuário atingido. Apague algum para enviar outro.`,
      );
    }
    assertFilterContent(input.content);
    const now = new Date().toISOString();
    const filter: StoredLootFilter = {
      id: crypto.randomUUID(),
      ownerId: userId,
      title: input.title,
      description: input.description,
      createdAt: now,
      updatedAt: now,
    };
    this.pushRevision(filter, input);
    this.db.lootFilters.push(filter);
    this.persist();
    return this.hydrateOwnFilter(filter);
  }

  async addLootFilterRevision(userId: string, filterId: string, input: LootFilterRevisionInput) {
    const filter = this.ownFilter(userId, filterId);
    if (!filter) return null;
    this.pushRevision(filter, input);
    this.persist();
    return this.hydrateOwnFilter(filter);
  }

  async listOwnLootFilters(userId: string) {
    return this.db.lootFilters
      .filter((f) => f.ownerId === userId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((f) => this.hydrateOwnFilter(f));
  }

  async deleteLootFilter(userId: string, filterId: string) {
    if (!this.ownFilter(userId, filterId)) return false;
    this.db.lootFilters = this.db.lootFilters.filter((f) => f.id !== filterId);
    this.db.lootFilterRevisions = this.db.lootFilterRevisions.filter((r) => r.filterId !== filterId);
    this.db.lootFilterPublications = this.db.lootFilterPublications.filter(
      (p) => p.filterId !== filterId,
    );
    this.persist();
    return true;
  }

  async publishLootFilter(
    userId: string,
    filterId: string,
    clanId: string,
    revisionId: string | null,
    redistributionConfirmed: boolean,
  ) {
    const filter = this.ownFilter(userId, filterId);
    if (!filter) return null;
    if (!this.db.members.some((m) => m.clanId === clanId && m.userId === userId)) return null;
    const revs = this.revisionsOf(filterId);
    const rev = revisionId ? revs.find((r) => r.id === revisionId) : revs[0];
    if (!rev) return null;
    assertCanPublish(rev, redistributionConfirmed);
    const now = new Date().toISOString();
    const current = this.db.lootFilterPublications.find(
      (p) => p.clanId === clanId && p.filterId === filterId,
    );
    if (current) {
      current.revisionId = rev.id;
      current.publishedAt = now;
    } else {
      this.db.lootFilterPublications.push({
        clanId,
        filterId,
        revisionId: rev.id,
        publishedAt: now,
      });
    }
    this.persist();
    return this.hydrateOwnFilter(filter);
  }

  async unpublishLootFilter(userId: string, filterId: string, clanId: string) {
    if (!this.ownFilter(userId, filterId)) return false;
    const before = this.db.lootFilterPublications.length;
    this.db.lootFilterPublications = this.db.lootFilterPublications.filter(
      (p) => !(p.clanId === clanId && p.filterId === filterId),
    );
    const removed = this.db.lootFilterPublications.length < before;
    if (removed) this.persist();
    return removed;
  }

  /** A publication is visible only while the publication exists and its author is still a member of that clan. */
  private visibleClanFilter(p: StoredLootFilterPublication): {
    view: ClanLootFilter;
    rev: StoredLootFilterRevision;
  } | null {
    const filter = this.db.lootFilters.find((f) => f.id === p.filterId);
    if (!filter) return null;
    if (!this.db.members.some((m) => m.clanId === p.clanId && m.userId === filter.ownerId))
      return null;
    const rev = this.db.lootFilterRevisions.find((r) => r.id === p.revisionId);
    if (!rev || rev.filterId !== filter.id) return null;
    return {
      rev,
      view: {
        filterId: filter.id,
        ownerId: filter.ownerId,
        ownerName: this.userName(filter.ownerId),
        title: filter.title,
        description: filter.description,
        publishedAt: p.publishedAt,
        revision: this.revisionInfo(rev),
      },
    };
  }

  async listClanMemberLootFilters(clanId: string, memberId: string) {
    const out: ClanLootFilter[] = [];
    for (const p of this.db.lootFilterPublications) {
      if (p.clanId !== clanId) continue;
      const v = this.visibleClanFilter(p);
      if (v && v.view.ownerId === memberId) out.push(v.view);
    }
    return out.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  async getClanLootFilterDownload(clanId: string, filterId: string) {
    const p = this.db.lootFilterPublications.find(
      (x) => x.clanId === clanId && x.filterId === filterId,
    );
    if (!p) return null;
    const v = this.visibleClanFilter(p);
    return v ? { filter: v.view, content: v.rev.content } : null;
  }
}
