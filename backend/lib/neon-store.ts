import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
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
  MemberCharacterGear,
  MemberStatsView,
  OwnLootFilter,
  SocialStore,
  StashRule,
  SyncPayload,
  UserProfile,
} from './types.js';

function rangeInterval(range: '7d' | '30d' | 'all' = 'all'): string | null {
  if (range === '7d') return '7 days';
  if (range === '30d') return '30 days';
  return null;
}

function buildSearchText(item: GearItemData, note = ''): string {
  return [
    item.name,
    item.base,
    item.itemClass,
    item.rarity,
    note,
    ...(item.mods || []).map((m) => m.text),
    ...(item.properties || []).map((p) => `${p.label} ${p.value}`),
  ]
    .join(' ')
    .toLowerCase();
}

function toIso(v: unknown): string {
  if (!v) return '';
  return v instanceof Date ? v.toISOString() : String(v);
}

/**
 * Production Neon PostgreSQL implementation using @neondatabase/serverless.
 * DATABASE_URL stays strictly on Vercel Environment Variables.
 */
export class NeonSocialStore implements SocialStore {
  readonly kind = 'neon' as const;
  private sql: NeonQueryFunction<false, false>;

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl);
  }

  private async uniqueShortCode(): Promise<string> {
    for (let i = 0; i < 40; i++) {
      const code = generateShortCode(4);
      const rows = await this.sql`
        SELECT 1 FROM users WHERE share_code = ${code}
        UNION ALL
        SELECT 1 FROM clan_invites WHERE code = ${code}
        LIMIT 1
      `;
      if (!rows.length) return code;
    }
    throw new Error('Falha ao gerar código único de 4 caracteres');
  }

  async health() {
    await this.sql`SELECT 1`;
    return { ok: true, kind: this.kind };
  }

  async registerUser(displayName: string, poeAccount: string) {
    const token = generateToken();
    const recoveryCode = generateRecoveryCode();
    const shareCode = await this.uniqueShortCode();
    const rows = await this.sql`
      INSERT INTO users (display_name, poe_account, token_hash, recovery_hash, share_code)
      VALUES (${displayName.trim()}, ${poeAccount.trim()}, ${hashSecret(token)}, ${hashSecret(recoveryCode)}, ${shareCode})
      RETURNING id, display_name, poe_account, share_code, share_enabled, created_at, last_seen_at, to_jsonb(users)->'dev' AS dev
    `;
    return { user: this.mapUser(rows[0]), token, recoveryCode };
  }

  async recoverUser(recoveryCode: string) {
    const rh = hashSecret(recoveryCode.toUpperCase());
    const token = generateToken();
    const rows = await this.sql`
      UPDATE users
      SET token_hash = ${hashSecret(token)}, last_seen_at = NOW()
      WHERE recovery_hash = ${rh}
      RETURNING id, display_name, poe_account, share_code, share_enabled, created_at, last_seen_at, to_jsonb(users)->'dev' AS dev
    `;
    if (!rows.length) return null;
    return { user: this.mapUser(rows[0]), token };
  }

  async regenerateRecoveryCode(userId: string) {
    const recoveryCode = generateRecoveryCode();
    // One UPDATE: either the new hash replaces the old one or nothing changes.
    const rows = await this.sql`
      UPDATE users SET recovery_hash = ${hashSecret(recoveryCode)} WHERE id = ${userId} RETURNING id
    `;
    return rows.length ? { recoveryCode } : null;
  }

  async findUserByToken(token: string) {
    const rows = await this.sql`
      UPDATE users
      SET last_seen_at = NOW()
      WHERE token_hash = ${hashSecret(token)}
      RETURNING id, display_name, poe_account, share_code, share_enabled, created_at, last_seen_at, to_jsonb(users)->'dev' AS dev
    `;
    return rows.length ? this.mapUser(rows[0]) : null;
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
    const newCode = patch.regenerateShareCode ? await this.uniqueShortCode() : null;
    const rows = await this.sql`
      UPDATE users
      SET
        display_name = COALESCE(${patch.displayName?.trim() ?? null}, display_name),
        poe_account = COALESCE(${patch.poeAccount?.trim() ?? null}, poe_account),
        share_enabled = COALESCE(${patch.shareEnabled ?? null}, share_enabled),
        share_code = COALESCE(${newCode}, share_code),
        last_seen_at = NOW()
      WHERE id = ${userId}
      RETURNING id, display_name, poe_account, share_code, share_enabled, created_at, last_seen_at, to_jsonb(users)->'dev' AS dev
    `;
    if (!rows.length) throw new Error('Usuário não encontrado');
    return this.mapUser(rows[0]);
  }

  /**
   * Name/league the row of this stable profile id should have. A rename is applied to the row owned by the id,
   * unless another row of the same user already uses the new name+league (then the old name is kept: no merge).
   */
  private async resolveProfileTarget(
    userId: string,
    profileId: string,
    name: string,
    league: string,
  ) {
    const own = await this
      .sql`SELECT id, name, league FROM characters WHERE user_id = ${userId} AND profile_id = ${profileId}`;
    if (!own.length) {
      // Legacy row (no id yet) with the same name+league: the conflict clause below adopts it.
      return { name, league };
    }
    const row = own[0];
    if (String(row.name) === name && String(row.league) === league) return { name, league };
    const clash = await this.sql`
      SELECT 1 FROM characters WHERE user_id = ${userId} AND name = ${name} AND league = ${league} AND id <> ${String(row.id)}
    `;
    if (clash.length) return { name: String(row.name), league: String(row.league) };
    await this
      .sql`UPDATE characters SET name = ${name}, league = ${league} WHERE id = ${String(row.id)}`;
    return { name, league };
  }

  /** Appends a snapshot unless this exact capture is already stored (a repeated sync never duplicates). */
  private async addGearSnapshot(characterId: string, gear: GearSnapshot): Promise<void> {
    await this.sql`
      INSERT INTO gear_snapshots (character_id, slots, summary, captured_at)
      SELECT ${characterId}, ${JSON.stringify(gear.slots)}::jsonb, ${JSON.stringify(gear.summary)}::jsonb, ${gear.capturedAt}::timestamptz
      WHERE NOT EXISTS (
        SELECT 1 FROM gear_snapshots WHERE character_id = ${characterId} AND captured_at = ${gear.capturedAt}::timestamptz
      )
    `;
  }

  async syncUserData(userId: string, payload: SyncPayload) {
    let characterId: string | null = null;
    if (payload.character) {
      const c = payload.character;
      // With a stable profile id a rename updates the same row; without it the legacy (name, league) key is used.
      const target = c.profileId
        ? await this.resolveProfileTarget(userId, c.profileId, c.name, c.league)
        : { name: c.name, league: c.league };
      const rows = await this.sql`
        INSERT INTO characters (
          user_id, name, class_name, level, league,
          played_secs_total, played_secs_cmd, deaths_total, deaths_cmd,
          current_gold, max_gold, weapon_dps, currency, is_active, updated_at
        )
        VALUES (
          ${userId}, ${target.name}, ${c.className}, ${c.level}, ${target.league},
          ${c.playedSecsTotal}, ${c.playedSecsCmd ?? null}, ${c.deathsTotal}, ${c.deathsCmd ?? null},
          ${c.currentGold}, ${Math.max(c.currentGold, c.maxGold)}, ${c.weaponDps ?? 0}, ${JSON.stringify(normCurrency(c.currency))}::jsonb, TRUE, NOW()
        )
        ON CONFLICT (user_id, name, league) DO UPDATE SET
          class_name = CASE WHEN EXCLUDED.class_name <> '' THEN EXCLUDED.class_name ELSE characters.class_name END,
          level = GREATEST(characters.level, EXCLUDED.level),
          played_secs_total = GREATEST(characters.played_secs_total, EXCLUDED.played_secs_total),
          played_secs_cmd = COALESCE(GREATEST(COALESCE(characters.played_secs_cmd, 0), COALESCE(EXCLUDED.played_secs_cmd, 0)), characters.played_secs_cmd),
          deaths_total = GREATEST(characters.deaths_total, EXCLUDED.deaths_total),
          deaths_cmd = COALESCE(GREATEST(COALESCE(characters.deaths_cmd, 0), COALESCE(EXCLUDED.deaths_cmd, 0)), characters.deaths_cmd),
          current_gold = EXCLUDED.current_gold,
          max_gold = GREATEST(characters.max_gold, EXCLUDED.max_gold, EXCLUDED.current_gold),
          weapon_dps = CASE WHEN EXCLUDED.weapon_dps > 0 THEN EXCLUDED.weapon_dps ELSE characters.weapon_dps END,
          currency = CASE WHEN ${!!c.currency}::boolean THEN EXCLUDED.currency ELSE characters.currency END,
          is_active = TRUE,
          updated_at = NOW()
        RETURNING id
      `;
      characterId = String(rows[0].id);
      if (c.profileId) {
        await this
          .sql`UPDATE characters SET profile_id = ${c.profileId} WHERE id = ${characterId} AND profile_id IS NULL`;
      }
      if (c.currentGold > 0) {
        await this
          .sql`INSERT INTO gold_records (character_id, gold_amount) VALUES (${characterId}, ${c.currentGold})`;
      }
    }

    if (payload.gear && characterId) {
      await this.addGearSnapshot(characterId, payload.gear);
      if (payload.gear.summary.weaponDps > 0) {
        await this
          .sql`UPDATE characters SET weapon_dps = ${payload.gear.summary.weaponDps} WHERE id = ${characterId}`;
      }
    }

    // Other character profiles: identity + gear only (stats stay with the live character). Needs the profile_id column.
    for (const p of payload.gearProfiles ?? []) {
      const target = await this.resolveProfileTarget(userId, p.profileId, p.name, p.league);
      const rows = await this.sql`
        INSERT INTO characters (user_id, name, class_name, level, league, weapon_dps, profile_id, is_active, updated_at)
        VALUES (${userId}, ${target.name}, ${p.className}, ${p.level}, ${target.league}, ${p.gear.summary.weaponDps}, ${p.profileId}, FALSE, ${p.gear.capturedAt}::timestamptz)
        ON CONFLICT (user_id, name, league) DO UPDATE SET
          class_name = CASE WHEN EXCLUDED.class_name <> '' THEN EXCLUDED.class_name ELSE characters.class_name END,
          level = GREATEST(characters.level, EXCLUDED.level),
          weapon_dps = CASE WHEN EXCLUDED.weapon_dps > 0 THEN EXCLUDED.weapon_dps ELSE characters.weapon_dps END,
          profile_id = COALESCE(characters.profile_id, EXCLUDED.profile_id)
        RETURNING id
      `;
      await this.addGearSnapshot(String(rows[0].id), p.gear);
    }

    if (payload.sessions?.length) {
      for (const s of payload.sessions) {
        await this.sql`
          INSERT INTO play_sessions (id, user_id, character_id, league, started_at, ended_at, active_secs, maps_count, deaths_count, gold_peak)
          VALUES (${s.id}, ${userId}, ${characterId}, ${s.league}, ${s.startedAt}, ${s.endedAt}, ${s.activeSecs}, ${s.mapsCount}, ${s.deathsCount}, ${s.goldPeak})
          ON CONFLICT (id) DO UPDATE SET
            ended_at = EXCLUDED.ended_at,
            active_secs = GREATEST(play_sessions.active_secs, EXCLUDED.active_secs),
            maps_count = GREATEST(play_sessions.maps_count, EXCLUDED.maps_count),
            deaths_count = GREATEST(play_sessions.deaths_count, EXCLUDED.deaths_count),
            gold_peak = GREATEST(play_sessions.gold_peak, EXCLUDED.gold_peak)
        `;
      }
    }

    if (payload.mapRuns?.length) {
      for (const r of payload.mapRuns) {
        await this.sql`
          INSERT INTO map_runs (id, user_id, character_id, league, map_id, area_level, duration_secs, deaths, started_at)
          VALUES (${r.id}, ${userId}, ${characterId}, ${r.league}, ${r.mapId}, ${r.areaLevel}, ${r.durationSecs}, ${r.deaths}, ${r.startedAt})
          ON CONFLICT (id) DO UPDATE SET
            duration_secs = GREATEST(map_runs.duration_secs, EXCLUDED.duration_secs),
            deaths = GREATEST(map_runs.deaths, EXCLUDED.deaths)
        `;
      }
    }

    return { syncedAt: new Date().toISOString(), characterId };
  }

  async listUserClans(userId: string) {
    const rows = await this.sql`
      SELECT c.*, cm.role, (SELECT COUNT(*)::int FROM clan_members m2 WHERE m2.clan_id = c.id) AS member_count
      FROM clans c
      JOIN clan_members cm ON cm.clan_id = c.id
      WHERE cm.user_id = ${userId}
      ORDER BY c.created_at DESC
    `;
    return rows.map((r) => this.mapClan(r));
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
    const rows = await this.sql`
      INSERT INTO clans (name, tag, description, ggg_guild_name, ggg_guild_tag, ggg_guild_url, owner_id)
      VALUES (
        ${input.name.trim()},
        ${input.tag.trim().toUpperCase()},
        ${(input.description ?? '').trim()},
        ${(input.gggGuildName ?? '').trim()},
        ${(input.gggGuildTag ?? '').trim().toUpperCase()},
        ${(input.gggGuildUrl ?? '').trim()},
        ${ownerId}
      )
      RETURNING *
    `;
    const clanId = String(rows[0].id);
    await this
      .sql`INSERT INTO clan_members (clan_id, user_id, role) VALUES (${clanId}, ${ownerId}, 'owner')`;
    const invite = await this.createInvite(clanId, ownerId, {});
    return { clan: this.mapClan({ ...rows[0], role: 'owner', member_count: 1 }), invite };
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
    const role = await this.getClanRole(clanId, userId);
    if (role !== 'owner' && role !== 'officer') throw new Error('Sem permissão para editar o clã');
    const rows = await this.sql`
      UPDATE clans
      SET
        name = COALESCE(${patch.name?.trim() ?? null}, name),
        tag = COALESCE(${patch.tag ? patch.tag.trim().toUpperCase() : null}, tag),
        description = COALESCE(${patch.description?.trim() ?? null}, description),
        ggg_guild_name = COALESCE(${patch.gggGuildName?.trim() ?? null}, ggg_guild_name),
        ggg_guild_tag = COALESCE(${patch.gggGuildTag !== undefined ? patch.gggGuildTag.trim().toUpperCase() : null}, ggg_guild_tag),
        ggg_guild_url = COALESCE(${patch.gggGuildUrl?.trim() ?? null}, ggg_guild_url)
      WHERE id = ${clanId}
      RETURNING *, (SELECT COUNT(*)::int FROM clan_members WHERE clan_id = clans.id) AS member_count
    `;
    if (!rows.length) throw new Error('Clã não encontrado');
    return this.mapClan({ ...rows[0], role });
  }

  async joinClanByCode(userId: string, rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const invRows = await this
      .sql`SELECT * FROM clan_invites WHERE code = ${code} AND revoked = FALSE`;
    if (!invRows.length) throw new Error('Código de convite inválido ou revogado');
    const inv = invRows[0];
    if (inv.expires_at && Date.parse(String(inv.expires_at)) < Date.now())
      throw new Error('Código de convite expirado');
    if (inv.max_uses !== null && Number(inv.uses_count) >= Number(inv.max_uses))
      throw new Error('Código de convite atingiu o limite de usos');

    const clanId = String(inv.clan_id);
    const existing = await this
      .sql`SELECT role FROM clan_members WHERE clan_id = ${clanId} AND user_id = ${userId}`;
    let alreadyMember = false;
    let role: ClanRole = 'member';
    if (existing.length) {
      alreadyMember = true;
      role = existing[0].role as ClanRole;
    } else {
      await this
        .sql`INSERT INTO clan_members (clan_id, user_id, role) VALUES (${clanId}, ${userId}, 'member')`;
      await this.sql`UPDATE clan_invites SET uses_count = uses_count + 1 WHERE code = ${code}`;
    }
    const clanRows = await this.sql`
      SELECT c.*, (SELECT COUNT(*)::int FROM clan_members WHERE clan_id = c.id) AS member_count
      FROM clans c WHERE c.id = ${clanId}
    `;
    return { clan: this.mapClan({ ...clanRows[0], role }), alreadyMember };
  }

  async leaveClan(clanId: string, userId: string) {
    const role = await this.getClanRole(clanId, userId);
    if (!role) return { deletedClan: false };
    await this.sql`DELETE FROM clan_members WHERE clan_id = ${clanId} AND user_id = ${userId}`;
    // Leaving a clan ends the member's filter publications there; they are not restored if the member rejoins.
    await this.sql`
      DELETE FROM loot_filter_publications p
      USING loot_filters f
      WHERE p.filter_id = f.id AND p.clan_id = ${clanId} AND f.owner_id = ${userId}
    `;
    const remaining = await this
      .sql`SELECT user_id FROM clan_members WHERE clan_id = ${clanId} ORDER BY joined_at ASC LIMIT 1`;
    if (!remaining.length) {
      await this.sql`DELETE FROM clans WHERE id = ${clanId}`;
      return { deletedClan: true };
    }
    if (role === 'owner') {
      const nextOwner = String(remaining[0].user_id);
      await this
        .sql`UPDATE clan_members SET role = 'owner' WHERE clan_id = ${clanId} AND user_id = ${nextOwner}`;
      await this.sql`UPDATE clans SET owner_id = ${nextOwner} WHERE id = ${clanId}`;
    }
    return { deletedClan: false };
  }

  async getClanRole(clanId: string, userId: string) {
    const rows = await this
      .sql`SELECT role FROM clan_members WHERE clan_id = ${clanId} AND user_id = ${userId}`;
    return rows.length ? (rows[0].role as ClanRole) : null;
  }

  private async buildMemberStats(
    userRow: Record<string, unknown>,
    role: ClanRole,
    joinedAt: string,
    clanId: string | null,
    league?: string,
    range: '7d' | '30d' | 'all' = 'all',
  ): Promise<MemberStatsView> {
    const userId = String(userRow.id);
    const leagueFilter = league && league !== 'all' ? league : null;
    const interval = rangeInterval(range);

    const charRows = leagueFilter
      ? await this
          .sql`SELECT * FROM characters WHERE user_id = ${userId} AND league = ${leagueFilter} ORDER BY updated_at DESC LIMIT 1`
      : await this
          .sql`SELECT * FROM characters WHERE user_id = ${userId} ORDER BY updated_at DESC LIMIT 1`;
    const character: CharacterSummary | null = charRows.length
      ? this.mapCharacter(charRows[0])
      : null;

    let gear: GearSnapshot | null = null;
    if (character) {
      const gRows = await this
        .sql`SELECT slots, summary, captured_at FROM gear_snapshots WHERE character_id = ${character.id} ORDER BY captured_at DESC LIMIT 1`;
      if (gRows.length) {
        gear = {
          slots: gRows[0].slots as GearSnapshot['slots'],
          summary: gRows[0].summary as GearSnapshot['summary'],
          capturedAt: toIso(gRows[0].captured_at),
        };
      }
    }

    // Every character with a shared gear snapshot (same visibility as `gear` above), newest first.
    const chRows = await this.sql`
      SELECT c.*, g.slots AS g_slots, g.summary AS g_summary, g.captured_at AS g_captured_at
      FROM characters c
      JOIN LATERAL (
        SELECT slots, summary, captured_at FROM gear_snapshots
        WHERE character_id = c.id ORDER BY captured_at DESC LIMIT 1
      ) g ON TRUE
      WHERE c.user_id = ${userId} AND (${leagueFilter}::text IS NULL OR c.league = ${leagueFilter})
      ORDER BY c.updated_at DESC
      LIMIT 12
    `;
    const characters: MemberCharacterGear[] = chRows.map((r) => ({
      character: this.mapCharacter(r),
      gear: {
        slots: r.g_slots as GearSnapshot['slots'],
        summary: r.g_summary as GearSnapshot['summary'],
        capturedAt: toIso(r.g_captured_at),
      },
    }));

    const sessRows = await this.sql`
      SELECT
        COUNT(*)::int AS cnt,
        COALESCE(SUM(active_secs), 0)::int AS total_secs,
        COALESCE(AVG(active_secs), 0)::int AS avg_secs,
        COALESCE(MAX(active_secs), 0)::int AS best_secs,
        COALESCE(SUM(deaths_count), 0)::int AS sess_deaths
      FROM play_sessions
      WHERE user_id = ${userId}
        AND (${leagueFilter}::text IS NULL OR league = ${leagueFilter})
        AND (${interval}::text IS NULL OR started_at >= NOW() - ${interval}::interval)
    `;
    const lastSess = await this.sql`
      SELECT active_secs FROM play_sessions
      WHERE user_id = ${userId} AND (${leagueFilter}::text IS NULL OR league = ${leagueFilter})
      ORDER BY started_at DESC LIMIT 1
    `;
    const mapRows = await this.sql`
      SELECT
        COUNT(*)::int AS cnt,
        COALESCE(AVG(duration_secs), 0)::int AS avg_secs,
        COALESCE(MIN(duration_secs), 0)::int AS best_secs,
        COALESCE(SUM(deaths), 0)::int AS map_deaths
      FROM map_runs
      WHERE user_id = ${userId}
        AND (${leagueFilter}::text IS NULL OR league = ${leagueFilter})
        AND (${interval}::text IS NULL OR started_at >= NOW() - ${interval}::interval)
    `;

    let loansLentCount = 0;
    let loansPaidCount = 0;
    if (clanId) {
      const lRows = await this.sql`
        SELECT
          COUNT(*) FILTER (WHERE lender_id = ${userId} AND status IN ('active', 'paid'))::int AS lent,
          COUNT(*) FILTER (WHERE borrower_id = ${userId} AND status = 'paid')::int AS paid
        FROM clan_loans
        WHERE clan_id = ${clanId}
          AND (${leagueFilter}::text IS NULL OR league = ${leagueFilter})
          AND (${interval}::text IS NULL OR created_at >= NOW() - ${interval}::interval)
      `;
      loansLentCount = Number(lRows[0]?.lent ?? 0);
      loansPaidCount = Number(lRows[0]?.paid ?? 0);
    }

    const s = sessRows[0];
    const mp = mapRows[0];
    const sessionsSecs = Number(s.total_secs ?? 0);
    const mapsDone = Number(mp.cnt ?? 0);
    const mapDeaths = Number(mp.map_deaths ?? 0);
    const playedSecsTotal =
      range === 'all'
        ? Math.max(sessionsSecs, character?.playedSecsTotal ?? 0, character?.playedSecsCmd ?? 0)
        : sessionsSecs;
    const deathsTotal =
      range === 'all'
        ? Math.max(mapDeaths, character?.deathsTotal ?? 0, character?.deathsCmd ?? 0)
        : mapDeaths + Number(s.sess_deaths ?? 0);

    return {
      userId,
      displayName: String(userRow.display_name),
      poeAccount: String(userRow.poe_account ?? ''),
      shareCode: String(userRow.share_code).trim(),
      role,
      joinedAt,
      lastSeenAt: toIso(userRow.last_seen_at),
      character,
      gear,
      characters,
      metrics: {
        playedSecsTotal,
        sessionsCount: Number(s.cnt ?? 0),
        avgSessionSecs: Number(s.avg_secs ?? 0),
        bestSessionSecs: Number(s.best_secs ?? 0),
        lastSessionSecs: Number(lastSess[0]?.active_secs ?? 0),
        mapsDone,
        avgMapSecs: Number(mp.avg_secs ?? 0),
        bestMapSecs: Number(mp.best_secs ?? 0),
        deathsTotal,
        mapDeaths,
        deathsPerMap: mapsDone > 0 ? Math.round((mapDeaths / mapsDone) * 100) / 100 : null,
        currentGold: character?.currentGold ?? 0,
        maxGold: character?.maxGold ?? 0,
        weaponDps: character?.weaponDps ?? gear?.summary.weaponDps ?? 0,
        currency: normCurrency(character?.currency),
        loansLentCount,
        loansPaidCount,
      },
    };
  }

  async getClanDetail(clanId: string, league?: string, range: '7d' | '30d' | 'all' = 'all') {
    const clanRows = await this.sql`
      SELECT c.*, (SELECT COUNT(*)::int FROM clan_members WHERE clan_id = c.id) AS member_count
      FROM clans c WHERE c.id = ${clanId}
    `;
    if (!clanRows.length) throw new Error('Clã não encontrado');
    const memberRows = await this.sql`
      SELECT u.*, cm.role, cm.joined_at
      FROM clan_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.clan_id = ${clanId}
      ORDER BY cm.joined_at ASC
    `;
    const leagueRows = await this.sql`
      SELECT DISTINCT ch.league
      FROM characters ch
      JOIN clan_members cm ON cm.user_id = ch.user_id
      WHERE cm.clan_id = ${clanId}
      ORDER BY ch.league ASC
    `;
    const members = await Promise.all(
      memberRows.map((m) =>
        this.buildMemberStats(m, m.role as ClanRole, toIso(m.joined_at), clanId, league, range),
      ),
    );
    return {
      clan: this.mapClan({ ...clanRows[0], role: 'member' }),
      members,
      leagues: leagueRows.map((r) => String(r.league)),
    };
  }

  async listInvites(clanId: string) {
    const rows = await this.sql`
      SELECT * FROM clan_invites WHERE clan_id = ${clanId} AND revoked = FALSE ORDER BY created_at DESC
    `;
    return rows.map((r) => this.mapInvite(r));
  }

  async createInvite(
    clanId: string,
    userId: string,
    opts: { maxUses?: number | null; expiresInHours?: number | null },
  ) {
    const code = await this.uniqueShortCode();
    const expiresAt = opts.expiresInHours
      ? new Date(Date.now() + opts.expiresInHours * 3600 * 1000).toISOString()
      : null;
    const rows = await this.sql`
      INSERT INTO clan_invites (code, clan_id, created_by, max_uses, expires_at)
      VALUES (${code}, ${clanId}, ${userId}, ${opts.maxUses ?? null}, ${expiresAt})
      RETURNING *
    `;
    return this.mapInvite(rows[0]);
  }

  async revokeInvite(clanId: string, rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const rows = await this.sql`
      UPDATE clan_invites SET revoked = TRUE WHERE clan_id = ${clanId} AND code = ${code} RETURNING code
    `;
    return rows.length > 0;
  }

  async getInviteVisibility(clanId: string) {
    // SELECT * on purpose: before the additive migration the column is simply absent and reads as false.
    const rows = await this.sql`SELECT * FROM clans WHERE id = ${clanId}`;
    return rows.length > 0 && Boolean(rows[0].invite_visible_to_members);
  }

  async setInviteVisibility(clanId: string, visible: boolean) {
    const rows = await this
      .sql`UPDATE clans SET invite_visible_to_members = ${visible} WHERE id = ${clanId} RETURNING id`;
    return rows.length > 0;
  }

  async setMemberRole(clanId: string, userId: string, role: 'officer' | 'member') {
    // The owner row is excluded: designating officers never transfers or removes ownership.
    const rows = await this.sql`
      UPDATE clan_members SET role = ${role}
      WHERE clan_id = ${clanId} AND user_id = ${userId} AND role <> 'owner'
      RETURNING user_id
    `;
    return rows.length > 0;
  }

  async lookupCode(rawCode: string) {
    const code = normalizeShortCode(rawCode);
    const invRows = await this.sql`
      SELECT c.id, c.name, c.tag, (SELECT COUNT(*)::int FROM clan_members WHERE clan_id = c.id) AS member_count
      FROM clan_invites ci
      JOIN clans c ON c.id = ci.clan_id
      WHERE ci.code = ${code} AND ci.revoked = FALSE AND (ci.expires_at IS NULL OR ci.expires_at >= NOW())
      LIMIT 1
    `;
    if (invRows.length) {
      return {
        kind: 'clan' as const,
        code,
        clan: {
          id: String(invRows[0].id),
          name: String(invRows[0].name),
          tag: String(invRows[0].tag),
          memberCount: Number(invRows[0].member_count),
        },
      };
    }
    const profile = await this.getSharedProfile(code);
    if (profile) return { kind: 'profile' as const, code, profile };
    return null;
  }

  async getSharedProfile(rawCode: string, league?: string) {
    const code = normalizeShortCode(rawCode);
    const rows = await this
      .sql`SELECT * FROM users WHERE share_code = ${code} AND share_enabled = TRUE LIMIT 1`;
    if (!rows.length) return null;
    return this.buildMemberStats(rows[0], 'member', toIso(rows[0].created_at), null, league, 'all');
  }

  async listStash(clanId: string, league?: string) {
    const leagueFilter = league && league !== 'all' ? league : null;
    await this.sql`
      UPDATE guild_stash_items
      SET status = 'available', reserved_by = NULL, reserved_until = NULL
      WHERE clan_id = ${clanId} AND status = 'reserved' AND reserved_until < NOW()
    `;
    const rows = await this.sql`
      SELECT s.*, u1.display_name AS dep_name, u2.display_name AS res_name, u3.display_name AS tak_name
      FROM guild_stash_items s
      JOIN users u1 ON u1.id = s.deposited_by
      LEFT JOIN users u2 ON u2.id = s.reserved_by
      LEFT JOIN users u3 ON u3.id = s.taken_by
      WHERE s.clan_id = ${clanId} AND (${leagueFilter}::text IS NULL OR s.league = ${leagueFilter})
      ORDER BY s.created_at DESC
    `;
    const logRows = await this.sql`
      SELECT l.*, u.display_name AS user_name
      FROM guild_stash_logs l
      JOIN users u ON u.id = l.user_id
      WHERE l.clan_id = ${clanId}
      ORDER BY l.created_at DESC LIMIT 60
    `;
    return {
      items: rows.map((r) => this.mapStashItem(r)),
      logs: logRows.map((l) => ({
        id: String(l.id),
        clanId: String(l.clan_id),
        userId: String(l.user_id),
        userName: String(l.user_name),
        action: l.action as GuildStashLog['action'],
        itemLabel: String(l.item_label),
        detail: String(l.detail ?? ''),
        createdAt: toIso(l.created_at),
      })),
    };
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
    const searchText = buildSearchText(input.item, input.note);
    const rows = await this.sql`
      INSERT INTO guild_stash_items (
        clan_id, league, tab_name, rule, item_name, item_base, item_class, slot, rarity,
        item_level, level_req, weapon_dps, est_value_div, note, item_json, search_text, deposited_by
      ) VALUES (
        ${clanId}, ${input.league || 'Standard'}, ${input.tabName.trim() || 'Geral'}, ${input.rule},
        ${input.item.name}, ${input.item.base || ''}, ${input.item.itemClass || ''}, ${input.item.slot || 'other'},
        ${input.item.rarity || 'Rare'}, ${input.item.itemLevel ?? null}, ${input.item.levelReq ?? null},
        ${input.item.dps?.total ?? null}, ${input.estValueDiv ?? null}, ${(input.note ?? '').trim()},
        ${JSON.stringify(input.item)}::jsonb, ${searchText}, ${userId}
      )
      RETURNING *
    `;
    await this.sql`
      INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail)
      VALUES (${clanId}, ${userId}, 'deposit', ${input.item.name}, ${`${input.tabName} (${input.rule})`})
    `;
    const uRows = await this.sql`SELECT display_name FROM users WHERE id = ${userId}`;
    return this.mapStashItem({
      ...rows[0],
      dep_name: uRows[0]?.display_name ?? 'Exilado',
      res_name: null,
      tak_name: null,
    });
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
    const existing = await this
      .sql`SELECT * FROM guild_stash_items WHERE clan_id = ${clanId} AND id = ${itemId}`;
    if (!existing.length) throw new Error('Item não encontrado no baú');
    const row = existing[0];
    let createdLoanId: string | undefined;

    if (action.type === 'edit') {
      const nextNote = action.note !== undefined ? action.note.trim() : String(row.note ?? '');
      const nextSearch = buildSearchText(row.item_json as GearItemData, nextNote);
      await this.sql`
        UPDATE guild_stash_items
        SET tab_name = COALESCE(${action.tabName?.trim() ?? null}, tab_name),
            rule = COALESCE(${action.rule ?? null}, rule),
            note = ${nextNote},
            search_text = ${nextSearch},
            updated_at = NOW()
        WHERE id = ${itemId}
      `;
    } else if (action.type === 'reserve') {
      const hours = Math.max(1, Math.min(72, action.hours ?? 2));
      const until = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      await this.sql`
        UPDATE guild_stash_items SET status = 'reserved', reserved_by = ${userId}, reserved_until = ${until}, updated_at = NOW() WHERE id = ${itemId}
      `;
      await this
        .sql`INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail) VALUES (${clanId}, ${userId}, 'reserve', ${String(row.item_name)}, ${`${hours}h`})`;
    } else if (action.type === 'unreserve') {
      await this.sql`
        UPDATE guild_stash_items SET status = 'available', reserved_by = NULL, reserved_until = NULL, updated_at = NOW() WHERE id = ${itemId}
      `;
      await this
        .sql`INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail) VALUES (${clanId}, ${userId}, 'unreserve', ${String(row.item_name)}, '')`;
    } else if (action.type === 'take') {
      await this.sql`
        UPDATE guild_stash_items SET status = 'taken', taken_by = ${userId}, reserved_by = NULL, reserved_until = NULL, updated_at = NOW() WHERE id = ${itemId}
      `;
      await this
        .sql`INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail) VALUES (${clanId}, ${userId}, 'take', ${String(row.item_name)}, ${String(row.tab_name)})`;
      if (action.createLoan && String(row.deposited_by) !== userId) {
        const loan = await this.createLoan(clanId, userId, {
          league: String(row.league),
          lenderId: String(row.deposited_by),
          borrowerId: userId,
          kind: 'item',
          itemLabel: String(row.item_name),
          itemJson: row.item_json as GearItemData,
          stashItemId: itemId,
          note: `Retirado do Baú da Guilda (${String(row.tab_name)})`,
        });
        createdLoanId = loan.id;
      }
    } else if (action.type === 'return') {
      await this.sql`
        UPDATE guild_stash_items SET status = 'available', taken_by = NULL, reserved_by = NULL, reserved_until = NULL, updated_at = NOW() WHERE id = ${itemId}
      `;
      await this
        .sql`INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail) VALUES (${clanId}, ${userId}, 'return', ${String(row.item_name)}, ${String(row.tab_name)})`;
    }

    const updated = await this.sql`
      SELECT s.*, u1.display_name AS dep_name, u2.display_name AS res_name, u3.display_name AS tak_name
      FROM guild_stash_items s
      JOIN users u1 ON u1.id = s.deposited_by
      LEFT JOIN users u2 ON u2.id = s.reserved_by
      LEFT JOIN users u3 ON u3.id = s.taken_by
      WHERE s.id = ${itemId}
    `;
    return { item: this.mapStashItem(updated[0]), createdLoanId };
  }

  async deleteStashItem(clanId: string, itemId: string, userId: string) {
    const rows = await this
      .sql`DELETE FROM guild_stash_items WHERE clan_id = ${clanId} AND id = ${itemId} RETURNING item_name, tab_name`;
    if (!rows.length) return false;
    await this.sql`
      INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail)
      VALUES (${clanId}, ${userId}, 'remove', ${String(rows[0].item_name)}, ${String(rows[0].tab_name)})
    `;
    return true;
  }

  async listWishlist(clanId: string, league?: string) {
    const leagueFilter = league && league !== 'all' ? league : null;
    const rows = await this.sql`
      SELECT w.*, u1.display_name AS user_name, u2.display_name AS fulfilled_by_name
      FROM guild_wishlist w
      JOIN users u1 ON u1.id = w.user_id
      LEFT JOIN users u2 ON u2.id = w.fulfilled_by
      WHERE w.clan_id = ${clanId} AND (${leagueFilter}::text IS NULL OR w.league = ${leagueFilter})
      ORDER BY w.fulfilled ASC, w.created_at DESC
    `;
    return rows.map((w) => ({
      id: String(w.id),
      clanId: String(w.clan_id),
      userId: String(w.user_id),
      userName: String(w.user_name),
      league: String(w.league),
      title: String(w.title),
      category: String(w.category),
      details: String(w.details ?? ''),
      fulfilled: Boolean(w.fulfilled),
      fulfilledBy: w.fulfilled_by ? String(w.fulfilled_by) : null,
      fulfilledByName: w.fulfilled_by_name ? String(w.fulfilled_by_name) : null,
      createdAt: toIso(w.created_at),
    }));
  }

  async addWishlistItem(
    clanId: string,
    userId: string,
    input: { league: string; title: string; category?: string; details?: string },
  ) {
    const rows = await this.sql`
      INSERT INTO guild_wishlist (clan_id, user_id, league, title, category, details)
      VALUES (${clanId}, ${userId}, ${input.league || 'Standard'}, ${input.title.trim()}, ${input.category?.trim() || 'gear'}, ${input.details?.trim() || ''})
      RETURNING *
    `;
    const uRows = await this.sql`SELECT display_name FROM users WHERE id = ${userId}`;
    const w = rows[0];
    return {
      id: String(w.id),
      clanId: String(w.clan_id),
      userId: String(w.user_id),
      userName: String(uRows[0]?.display_name ?? 'Exilado'),
      league: String(w.league),
      title: String(w.title),
      category: String(w.category),
      details: String(w.details ?? ''),
      fulfilled: false,
      fulfilledBy: null,
      fulfilledByName: null,
      createdAt: toIso(w.created_at),
    };
  }

  async toggleWishlistItem(clanId: string, wishId: string, userId: string, fulfilled: boolean) {
    const rows = await this.sql`
      UPDATE guild_wishlist
      SET fulfilled = ${fulfilled}, fulfilled_by = ${fulfilled ? userId : null}
      WHERE clan_id = ${clanId} AND id = ${wishId}
      RETURNING *
    `;
    if (!rows.length) throw new Error('Pedido não encontrado');
    const list = await this.listWishlist(clanId);
    const found = list.find((x) => x.id === wishId);
    if (!found) throw new Error('Pedido não encontrado');
    return found;
  }

  async deleteWishlistItem(clanId: string, wishId: string) {
    const rows = await this
      .sql`DELETE FROM guild_wishlist WHERE clan_id = ${clanId} AND id = ${wishId} RETURNING id`;
    return rows.length > 0;
  }

  async listCurrencies(clanId: string, league: string) {
    const rows = await this.sql`
      SELECT c.*, u.display_name AS updated_by_name
      FROM guild_currencies c
      LEFT JOIN users u ON u.id = c.updated_by
      WHERE c.clan_id = ${clanId} AND c.league = ${league}
      ORDER BY c.quantity DESC
    `;
    return rows.map((r) => ({
      currencyId: String(r.currency_id),
      quantity: Number(r.quantity),
      updatedByName: String(r.updated_by_name ?? ''),
      updatedAt: toIso(r.updated_at),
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
    const curRows = await this
      .sql`SELECT quantity FROM guild_currencies WHERE clan_id = ${clanId} AND league = ${input.league} AND currency_id = ${input.currencyId}`;
    const prev = curRows.length ? Number(curRows[0].quantity) : 0;
    const next = Math.max(
      0,
      input.setQuantity !== undefined ? input.setQuantity : prev + (input.delta ?? 0),
    );
    const rows = await this.sql`
      INSERT INTO guild_currencies (clan_id, league, currency_id, quantity, updated_by, updated_at)
      VALUES (${clanId}, ${input.league}, ${input.currencyId}, ${next}, ${userId}, NOW())
      ON CONFLICT (clan_id, league, currency_id) DO UPDATE SET
        quantity = EXCLUDED.quantity, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING *
    `;
    const diff = next - prev;
    if (diff !== 0) {
      await this.sql`
        INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail)
        VALUES (${clanId}, ${userId}, ${diff > 0 ? 'currency_in' : 'currency_out'}, ${`${diff > 0 ? '+' : ''}${diff} ${input.currencyId}`}, ${input.note || `Saldo: ${next}`})
      `;
    }
    const uRows = await this.sql`SELECT display_name FROM users WHERE id = ${userId}`;
    return {
      currencyId: String(rows[0].currency_id),
      quantity: Number(rows[0].quantity),
      updatedByName: String(uRows[0]?.display_name ?? 'Exilado'),
      updatedAt: toIso(rows[0].updated_at),
    };
  }

  async listLoans(clanId: string, league?: string) {
    const leagueFilter = league && league !== 'all' ? league : null;
    const rows = await this.sql`
      SELECT l.*, u1.display_name AS lender_name, u2.display_name AS borrower_name
      FROM clan_loans l
      JOIN users u1 ON u1.id = l.lender_id
      JOIN users u2 ON u2.id = l.borrower_id
      WHERE l.clan_id = ${clanId} AND (${leagueFilter}::text IS NULL OR l.league = ${leagueFilter})
      ORDER BY l.created_at DESC
    `;
    const payRows = await this.sql`
      SELECT p.*, u.display_name AS recorded_by_name
      FROM clan_loan_payments p
      JOIN clan_loans l ON l.id = p.loan_id
      JOIN users u ON u.id = p.recorded_by
      WHERE l.clan_id = ${clanId}
      ORDER BY p.created_at ASC
    `;
    const byLoan = new Map<string, ClanLoanPayment[]>();
    for (const p of payRows) {
      const lid = String(p.loan_id);
      const list = byLoan.get(lid) ?? [];
      list.push({
        id: String(p.id),
        loanId: lid,
        recordedBy: String(p.recorded_by),
        recordedByName: String(p.recorded_by_name),
        amount: Number(p.amount),
        note: String(p.note ?? ''),
        createdAt: toIso(p.created_at),
      });
      byLoan.set(lid, list);
    }
    return rows.map((r) => this.mapLoan(r, byLoan.get(String(r.id)) ?? []));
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
    const rows = await this.sql`
      INSERT INTO clan_loans (
        clan_id, league, lender_id, borrower_id, created_by, kind,
        currency_id, amount_total, ref_rate_div, item_label, item_json, stash_item_id, note, due_date
      ) VALUES (
        ${clanId}, ${input.league || 'Standard'}, ${input.lenderId}, ${input.borrowerId}, ${createdBy}, ${input.kind},
        ${input.kind === 'currency' ? input.currencyId || 'divine' : null},
        ${input.kind === 'currency' ? Number(input.amountTotal || 0) : null},
        ${input.refRateDiv ?? null},
        ${input.kind === 'item' ? input.itemLabel || input.itemJson?.name || 'Item' : null},
        ${input.kind === 'item' && input.itemJson ? JSON.stringify(input.itemJson) : null}::jsonb,
        ${input.stashItemId ?? null},
        ${(input.note ?? '').trim()},
        ${input.dueDate ?? null}
      )
      RETURNING id
    `;
    const list = await this.listLoans(clanId);
    const created = list.find((l) => l.id === String(rows[0].id));
    if (!created) throw new Error('Falha ao criar empréstimo');
    return created;
  }

  async updateLoanStatus(
    clanId: string,
    loanId: string,
    userId: string,
    action: 'confirm' | 'cancel' | 'mark_returned',
    returnToStash = false,
  ) {
    const rows = await this
      .sql`SELECT * FROM clan_loans WHERE clan_id = ${clanId} AND id = ${loanId}`;
    if (!rows.length) throw new Error('Empréstimo não encontrado');
    const loan = rows[0];
    if (userId !== String(loan.lender_id) && userId !== String(loan.borrower_id))
      throw new Error('Sem permissão');

    if (action === 'confirm') {
      if (loan.status !== 'pending_confirm')
        throw new Error('Empréstimo não está aguardando confirmação');
      if (userId === String(loan.created_by))
        throw new Error('A outra parte do empréstimo precisa confirmar');
      await this
        .sql`UPDATE clan_loans SET status = 'active', confirmed_at = NOW() WHERE id = ${loanId}`;
    } else if (action === 'cancel') {
      if (loan.status === 'paid') throw new Error('Empréstimo já quitado não pode ser cancelado');
      await this.sql`UPDATE clan_loans SET status = 'cancelled' WHERE id = ${loanId}`;
    } else if (action === 'mark_returned') {
      await this.sql`
        UPDATE clan_loans
        SET status = 'paid', paid_at = NOW(), amount_paid = COALESCE(amount_total, amount_paid)
        WHERE id = ${loanId}
      `;
      if (returnToStash && loan.stash_item_id) {
        const st = await this.sql`
          UPDATE guild_stash_items SET status = 'available', taken_by = NULL, updated_at = NOW()
          WHERE id = ${String(loan.stash_item_id)} AND clan_id = ${clanId}
          RETURNING item_name
        `;
        if (st.length) {
          await this.sql`
            INSERT INTO guild_stash_logs (clan_id, user_id, action, item_label, detail)
            VALUES (${clanId}, ${userId}, 'return', ${String(st[0].item_name)}, 'Devolvido via empréstimo')
          `;
        }
      }
    }
    const list = await this.listLoans(clanId);
    const updated = list.find((l) => l.id === loanId);
    if (!updated) throw new Error('Empréstimo não encontrado');
    return updated;
  }

  async addLoanPayment(clanId: string, loanId: string, userId: string, amount: number, note = '') {
    const rows = await this
      .sql`SELECT * FROM clan_loans WHERE clan_id = ${clanId} AND id = ${loanId}`;
    if (!rows.length) throw new Error('Empréstimo não encontrado');
    const loan = rows[0];
    if (loan.kind !== 'currency' || loan.amount_total == null)
      throw new Error('Pagamento parcial só vale para moedas');
    if (loan.status !== 'active' && loan.status !== 'pending_confirm')
      throw new Error('Empréstimo não está ativo');
    if (userId !== String(loan.lender_id) && userId !== String(loan.borrower_id))
      throw new Error('Sem permissão');

    await this.sql`
      INSERT INTO clan_loan_payments (loan_id, recorded_by, amount, note)
      VALUES (${loanId}, ${userId}, ${amount}, ${note.trim()})
    `;
    const nextPaid = Math.min(
      Number(loan.amount_total),
      Math.round((Number(loan.amount_paid) + amount) * 100) / 100,
    );
    const done = nextPaid >= Number(loan.amount_total);
    await this.sql`
      UPDATE clan_loans
      SET amount_paid = ${nextPaid},
          status = ${done ? 'paid' : 'active'},
          confirmed_at = COALESCE(confirmed_at, NOW()),
          paid_at = CASE WHEN ${done} THEN NOW() ELSE paid_at END
      WHERE id = ${loanId}
    `;
    const list = await this.listLoans(clanId);
    const updated = list.find((l) => l.id === loanId);
    if (!updated) throw new Error('Empréstimo não encontrado');
    return updated;
  }

  // --- Loot filters ---
  private mapRevision(r: Record<string, unknown>): LootFilterRevisionInfo {
    return {
      id: String(r.id),
      revision: Number(r.revision),
      filterVersion: String(r.filter_version),
      league: String(r.league ?? ''),
      patch: String(r.patch ?? ''),
      credits: String(r.credits ?? ''),
      thirdParty: Boolean(r.third_party),
      sizeBytes: Number(r.size_bytes),
      sha256: String(r.sha256),
      createdAt: toIso(r.created_at),
    };
  }

  /** Library of one user (metadata only: the text column is never selected here). */
  private async loadOwnFilters(userId: string, onlyId: string | null): Promise<OwnLootFilter[]> {
    const filters = onlyId
      ? await this.sql`
          SELECT id, title, description, created_at, updated_at FROM loot_filters
          WHERE owner_id = ${userId} AND id = ${onlyId}`
      : await this.sql`
          SELECT id, title, description, created_at, updated_at FROM loot_filters
          WHERE owner_id = ${userId} ORDER BY updated_at DESC`;
    if (!filters.length) return [];
    const ids = filters.map((f) => String(f.id));
    const revs = await this.sql`
      SELECT id, filter_id, revision, filter_version, league, patch, credits, third_party,
             size_bytes, sha256, created_at
      FROM loot_filter_revisions WHERE filter_id = ANY(${ids}::uuid[]) ORDER BY revision DESC`;
    const pubs = await this.sql`
      SELECT clan_id, filter_id, revision_id, published_at
      FROM loot_filter_publications WHERE filter_id = ANY(${ids}::uuid[])`;
    return filters.map((f) => ({
      id: String(f.id),
      title: String(f.title),
      description: String(f.description ?? ''),
      createdAt: toIso(f.created_at),
      updatedAt: toIso(f.updated_at),
      revisions: revs.filter((r) => String(r.filter_id) === String(f.id)).map((r) => this.mapRevision(r)),
      publications: pubs
        .filter((p) => String(p.filter_id) === String(f.id))
        .map((p) => ({
          clanId: String(p.clan_id),
          revisionId: String(p.revision_id),
          publishedAt: toIso(p.published_at),
        })),
    }));
  }

  private async insertRevisionIfNew(filterId: string, input: LootFilterRevisionInput): Promise<void> {
    const { sizeBytes, sha256 } = assertFilterContent(input.content);
    const latest = await this.sql`
      SELECT sha256, filter_version, league, patch, credits, third_party
      FROM loot_filter_revisions WHERE filter_id = ${filterId} ORDER BY revision DESC LIMIT 1`;
    const l = latest[0];
    // Same text and same metadata as the latest revision: recognised by hash, nothing is duplicated.
    if (
      l &&
      String(l.sha256) === sha256 &&
      String(l.filter_version) === input.filterVersion &&
      String(l.league) === input.league &&
      String(l.patch) === input.patch &&
      String(l.credits) === input.credits &&
      Boolean(l.third_party) === input.thirdParty
    ) {
      return;
    }
    const cnt = await this
      .sql`SELECT COUNT(*)::int AS n FROM loot_filter_revisions WHERE filter_id = ${filterId}`;
    if (Number(cnt[0].n) >= MAX_REVISIONS_PER_FILTER) {
      throw new LootFilterError(
        409,
        `Limite de ${MAX_REVISIONS_PER_FILTER} revisões por filtro atingido. Apague o filtro e envie de novo.`,
      );
    }
    // The unique (filter_id, revision) constraint rejects a concurrent insert of the same number.
    await this.sql`
      INSERT INTO loot_filter_revisions
        (filter_id, revision, filter_version, league, patch, credits, third_party, size_bytes, sha256, content)
      SELECT ${filterId}::uuid, COALESCE(MAX(revision), 0) + 1, ${input.filterVersion}::text,
             ${input.league}::text, ${input.patch}::text, ${input.credits}::text,
             ${input.thirdParty}::boolean, ${sizeBytes}::int, ${sha256}::text, ${input.content}::text
      FROM loot_filter_revisions WHERE filter_id = ${filterId}`;
    await this.sql`UPDATE loot_filters SET updated_at = NOW() WHERE id = ${filterId}`;
  }

  async createLootFilter(
    userId: string,
    input: { title: string; description: string } & LootFilterRevisionInput,
  ) {
    const cnt = await this
      .sql`SELECT COUNT(*)::int AS n FROM loot_filters WHERE owner_id = ${userId}`;
    if (Number(cnt[0].n) >= MAX_FILTERS_PER_USER) {
      throw new LootFilterError(
        409,
        `Limite de ${MAX_FILTERS_PER_USER} filtros por usuário atingido. Apague algum para enviar outro.`,
      );
    }
    assertFilterContent(input.content);
    const rows = await this.sql`
      INSERT INTO loot_filters (owner_id, title, description)
      VALUES (${userId}, ${input.title}, ${input.description}) RETURNING id`;
    const id = String(rows[0].id);
    try {
      await this.insertRevisionIfNew(id, input);
    } catch (err) {
      await this.sql`DELETE FROM loot_filters WHERE id = ${id}`;
      throw err;
    }
    return (await this.loadOwnFilters(userId, id))[0];
  }

  async addLootFilterRevision(userId: string, filterId: string, input: LootFilterRevisionInput) {
    const own = await this
      .sql`SELECT 1 FROM loot_filters WHERE id = ${filterId} AND owner_id = ${userId}`;
    if (!own.length) return null;
    await this.insertRevisionIfNew(filterId, input);
    return (await this.loadOwnFilters(userId, filterId))[0] ?? null;
  }

  async listOwnLootFilters(userId: string) {
    return this.loadOwnFilters(userId, null);
  }

  async deleteLootFilter(userId: string, filterId: string) {
    const rows = await this
      .sql`DELETE FROM loot_filters WHERE id = ${filterId} AND owner_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }

  async publishLootFilter(
    userId: string,
    filterId: string,
    clanId: string,
    revisionId: string | null,
    redistributionConfirmed: boolean,
  ) {
    const own = await this
      .sql`SELECT 1 FROM loot_filters WHERE id = ${filterId} AND owner_id = ${userId}`;
    if (!own.length) return null;
    const member = await this
      .sql`SELECT 1 FROM clan_members WHERE clan_id = ${clanId} AND user_id = ${userId}`;
    if (!member.length) return null;
    const revRows = revisionId
      ? await this.sql`
          SELECT id, third_party, credits FROM loot_filter_revisions
          WHERE id = ${revisionId} AND filter_id = ${filterId}`
      : await this.sql`
          SELECT id, third_party, credits FROM loot_filter_revisions
          WHERE filter_id = ${filterId} ORDER BY revision DESC LIMIT 1`;
    if (!revRows.length) return null;
    assertCanPublish(
      { thirdParty: Boolean(revRows[0].third_party), credits: String(revRows[0].credits ?? '') },
      redistributionConfirmed,
    );
    await this.sql`
      INSERT INTO loot_filter_publications (clan_id, filter_id, revision_id)
      VALUES (${clanId}, ${filterId}, ${String(revRows[0].id)})
      ON CONFLICT (clan_id, filter_id)
      DO UPDATE SET revision_id = EXCLUDED.revision_id, published_at = NOW()`;
    return (await this.loadOwnFilters(userId, filterId))[0] ?? null;
  }

  async unpublishLootFilter(userId: string, filterId: string, clanId: string) {
    const rows = await this.sql`
      DELETE FROM loot_filter_publications p
      USING loot_filters f
      WHERE p.filter_id = f.id AND f.id = ${filterId} AND f.owner_id = ${userId}
        AND p.clan_id = ${clanId}
      RETURNING p.filter_id`;
    return rows.length > 0;
  }

  private mapClanFilter(r: Record<string, unknown>): ClanLootFilter {
    return {
      filterId: String(r.filter_id),
      ownerId: String(r.owner_id),
      ownerName: String(r.owner_name),
      title: String(r.title),
      description: String(r.description ?? ''),
      publishedAt: toIso(r.published_at),
      revision: this.mapRevision({ ...r, id: r.rev_id, created_at: r.rev_created_at }),
    };
  }

  async listClanMemberLootFilters(clanId: string, memberId: string) {
    // The join on clan_members hides a publication as soon as its author is no longer in the clan.
    const rows = await this.sql`
      SELECT p.filter_id, p.published_at, f.owner_id, f.title, f.description,
             u.display_name AS owner_name,
             r.id AS rev_id, r.revision, r.filter_version, r.league, r.patch, r.credits,
             r.third_party, r.size_bytes, r.sha256, r.created_at AS rev_created_at
      FROM loot_filter_publications p
      JOIN loot_filters f ON f.id = p.filter_id
      JOIN loot_filter_revisions r ON r.id = p.revision_id AND r.filter_id = f.id
      JOIN users u ON u.id = f.owner_id
      JOIN clan_members cm ON cm.clan_id = p.clan_id AND cm.user_id = f.owner_id
      WHERE p.clan_id = ${clanId} AND f.owner_id = ${memberId}
      ORDER BY p.published_at DESC`;
    return rows.map((r) => this.mapClanFilter(r));
  }

  async getClanLootFilterDownload(clanId: string, filterId: string) {
    const rows = await this.sql`
      SELECT p.filter_id, p.published_at, f.owner_id, f.title, f.description,
             u.display_name AS owner_name,
             r.id AS rev_id, r.revision, r.filter_version, r.league, r.patch, r.credits,
             r.third_party, r.size_bytes, r.sha256, r.created_at AS rev_created_at, r.content
      FROM loot_filter_publications p
      JOIN loot_filters f ON f.id = p.filter_id
      JOIN loot_filter_revisions r ON r.id = p.revision_id AND r.filter_id = f.id
      JOIN users u ON u.id = f.owner_id
      JOIN clan_members cm ON cm.clan_id = p.clan_id AND cm.user_id = f.owner_id
      WHERE p.clan_id = ${clanId} AND p.filter_id = ${filterId}`;
    if (!rows.length) return null;
    return { filter: this.mapClanFilter(rows[0]), content: String(rows[0].content) };
  }

  private mapUser(r: Record<string, unknown>): UserProfile {
    return {
      id: String(r.id),
      displayName: String(r.display_name),
      poeAccount: String(r.poe_account ?? ''),
      shareCode: String(r.share_code).trim(),
      shareEnabled: Boolean(r.share_enabled),
      dev: r.dev === true,
      createdAt: toIso(r.created_at),
      lastSeenAt: toIso(r.last_seen_at),
    };
  }

  private mapClan(r: Record<string, unknown>): ClanInfo {
    return {
      id: String(r.id),
      name: String(r.name),
      tag: String(r.tag),
      description: String(r.description ?? ''),
      gggGuildName: String(r.ggg_guild_name ?? ''),
      gggGuildTag: String(r.ggg_guild_tag ?? ''),
      gggGuildUrl: String(r.ggg_guild_url ?? ''),
      ownerId: String(r.owner_id),
      createdAt: toIso(r.created_at),
      role: (r.role as ClanRole) || 'member',
      memberCount: Number(r.member_count ?? 1),
      // Column added by an additive migration; absent/false = code hidden from plain members.
      inviteVisibleToMembers: Boolean(r.invite_visible_to_members),
    };
  }

  private mapInvite(r: Record<string, unknown>): ClanInvite {
    return {
      code: String(r.code).trim(),
      clanId: String(r.clan_id),
      createdBy: String(r.created_by),
      maxUses: r.max_uses === null ? null : Number(r.max_uses),
      usesCount: Number(r.uses_count ?? 0),
      expiresAt: r.expires_at ? toIso(r.expires_at) : null,
      revoked: Boolean(r.revoked),
      createdAt: toIso(r.created_at),
    };
  }

  private mapCharacter(r: Record<string, unknown>): CharacterSummary {
    return {
      id: String(r.id),
      userId: String(r.user_id),
      name: String(r.name),
      className: String(r.class_name ?? ''),
      level: Number(r.level ?? 1),
      league: String(r.league ?? 'Standard'),
      playedSecsTotal: Number(r.played_secs_total ?? 0),
      playedSecsCmd: r.played_secs_cmd === null ? null : Number(r.played_secs_cmd),
      deathsTotal: Number(r.deaths_total ?? 0),
      deathsCmd: r.deaths_cmd === null ? null : Number(r.deaths_cmd),
      currentGold: Number(r.current_gold ?? 0),
      maxGold: Number(r.max_gold ?? 0),
      weaponDps: Number(r.weapon_dps ?? 0),
      currency: normCurrency(r.currency),
      profileId: r.profile_id ? String(r.profile_id) : null,
      isActive: Boolean(r.is_active),
      updatedAt: toIso(r.updated_at),
    };
  }

  private mapStashItem(r: Record<string, unknown>): GuildStashItem {
    return {
      id: String(r.id),
      clanId: String(r.clan_id),
      league: String(r.league),
      tabName: String(r.tab_name),
      rule: r.rule as StashRule,
      status: r.status as GuildStashItem['status'],
      itemName: String(r.item_name),
      itemBase: String(r.item_base ?? ''),
      itemClass: String(r.item_class ?? ''),
      slot: String(r.slot ?? 'other'),
      rarity: String(r.rarity ?? 'Rare'),
      itemLevel: r.item_level === null ? null : Number(r.item_level),
      levelReq: r.level_req === null ? null : Number(r.level_req),
      weaponDps: r.weapon_dps === null ? null : Number(r.weapon_dps),
      estValueDiv: r.est_value_div === null ? null : Number(r.est_value_div),
      note: String(r.note ?? ''),
      itemJson: r.item_json as GearItemData,
      searchText: String(r.search_text ?? ''),
      depositedBy: String(r.deposited_by),
      depositedByName: String(r.dep_name ?? ''),
      reservedBy: r.reserved_by ? String(r.reserved_by) : null,
      reservedByName: r.res_name ? String(r.res_name) : null,
      reservedUntil: r.reserved_until ? toIso(r.reserved_until) : null,
      takenBy: r.taken_by ? String(r.taken_by) : null,
      takenByName: r.tak_name ? String(r.tak_name) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  private mapLoan(r: Record<string, unknown>, payments: ClanLoanPayment[]): ClanLoan {
    return {
      id: String(r.id),
      clanId: String(r.clan_id),
      league: String(r.league),
      lenderId: String(r.lender_id),
      lenderName: String(r.lender_name),
      borrowerId: String(r.borrower_id),
      borrowerName: String(r.borrower_name),
      createdBy: String(r.created_by),
      kind: r.kind as LoanKind,
      currencyId: r.currency_id ? String(r.currency_id) : null,
      amountTotal: r.amount_total === null ? null : Number(r.amount_total),
      amountPaid: Number(r.amount_paid ?? 0),
      refRateDiv: r.ref_rate_div === null ? null : Number(r.ref_rate_div),
      itemLabel: r.item_label ? String(r.item_label) : null,
      itemJson: (r.item_json as GearItemData | null) ?? null,
      stashItemId: r.stash_item_id ? String(r.stash_item_id) : null,
      note: String(r.note ?? ''),
      dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
      status: r.status as ClanLoan['status'],
      confirmedAt: r.confirmed_at ? toIso(r.confirmed_at) : null,
      paidAt: r.paid_at ? toIso(r.paid_at) : null,
      createdAt: toIso(r.created_at),
      payments,
    };
  }
}
