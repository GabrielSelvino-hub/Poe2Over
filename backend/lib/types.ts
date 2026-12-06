export type ClanRole = 'owner' | 'officer' | 'member';
export type StashRule = 'free' | 'leveling' | 'loan' | 'project';
export type StashStatus = 'available' | 'reserved' | 'taken';
export type StashLogAction =
  | 'deposit'
  | 'reserve'
  | 'unreserve'
  | 'take'
  | 'return'
  | 'remove'
  | 'currency_in'
  | 'currency_out';
export type LoanKind = 'currency' | 'item';
export type LoanStatus = 'pending_confirm' | 'active' | 'paid' | 'cancelled';

export type RankingMetric =
  | 'max_gold'
  | 'maps_done'
  | 'played_total'
  | 'best_session'
  | 'avg_session'
  | 'deaths_total'
  | 'survival_rate'
  | 'weapon_dps'
  | 'loans_lent'
  | 'composite';

export interface CompositeWeights {
  max_gold: number;
  maps_done: number;
  played_total: number;
  survival_rate: number;
  weapon_dps: number;
  loans_lent: number;
}

export interface GearItemData {
  slot: string;
  name: string;
  base: string;
  itemClass: string;
  rarity: string;
  itemLevel?: number;
  levelReq?: number;
  quality?: number;
  sockets?: string;
  corrupted?: boolean;
  properties?: { label: string; value: string }[];
  mods: { kind: string; tier?: number; name?: string; text: string }[];
  dps?: {
    total: number;
    physical: number;
    elemental: number;
    chaos: number;
    aps: number;
    crit: number;
  };
  capturedAt?: string;
}

export interface GearSnapshot {
  slots: Record<string, GearItemData>;
  summary: {
    weaponDps: number;
    avgItemLevel: number;
    uniqueCount: number;
    rareCount: number;
    totalSlotsFilled: number;
  };
  capturedAt: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
  poeAccount: string;
  shareCode: string;
  shareEnabled: boolean;
  dev: boolean;
  createdAt: string;
  lastSeenAt: string;
}

/** Currency the player typed in the profile (Divine, Exalted, Chaos); each viewer converts it with today's prices. */
export interface CurrencyHoldings {
  divine: number;
  exalted: number;
  chaos: number;
}

export interface CharacterSummary {
  id: string;
  userId: string;
  name: string;
  className: string;
  level: number;
  league: string;
  playedSecsTotal: number;
  playedSecsCmd: number | null;
  deathsTotal: number;
  deathsCmd: number | null;
  currentGold: number;
  maxGold: number;
  weaponDps: number;
  currency: CurrencyHoldings;
  isActive: boolean;
  updatedAt: string;
  /** Stable client-side profile id (additive; null for rows created before profiles existed). */
  profileId?: string | null;
}

export interface PlaySessionRecord {
  id: string;
  userId: string;
  characterId: string | null;
  league: string;
  startedAt: string;
  endedAt: string;
  activeSecs: number;
  mapsCount: number;
  deathsCount: number;
  goldPeak: number;
}

export interface MapRunRecord {
  id: string;
  userId: string;
  characterId: string | null;
  league: string;
  mapId: string;
  areaLevel: number;
  durationSecs: number;
  deaths: number;
  startedAt: string;
}

export interface MemberCharacterGear {
  character: CharacterSummary;
  gear: GearSnapshot;
}

export interface MemberStatsView {
  userId: string;
  displayName: string;
  poeAccount: string;
  shareCode: string;
  role: ClanRole;
  joinedAt: string;
  lastSeenAt: string;
  character: CharacterSummary | null;
  gear: GearSnapshot | null;
  /**
   * Additive: every character of this user (in the requested league filter) that has a shared gear snapshot,
   * newest first. `character`/`gear` above stay as before (most recently updated character) for old clients.
   */
  characters?: MemberCharacterGear[];
  metrics: {
    playedSecsTotal: number;
    sessionsCount: number;
    avgSessionSecs: number;
    bestSessionSecs: number;
    lastSessionSecs: number;
    mapsDone: number;
    avgMapSecs: number;
    bestMapSecs: number;
    deathsTotal: number;
    mapDeaths: number;
    deathsPerMap: number | null;
    currentGold: number;
    maxGold: number;
    weaponDps: number;
    currency: CurrencyHoldings;
    loansLentCount: number;
    loansPaidCount: number;
  };
}

export interface ClanInfo {
  id: string;
  name: string;
  tag: string;
  description: string;
  gggGuildName: string;
  gggGuildTag: string;
  gggGuildUrl: string;
  ownerId: string;
  createdAt: string;
  role: ClanRole;
  memberCount: number;
  /** Owner option: show an active invite code to authenticated members of this clan. Default false. */
  inviteVisibleToMembers: boolean;
}

export interface ClanInvite {
  code: string;
  clanId: string;
  createdBy: string;
  maxUses: number | null;
  usesCount: number;
  expiresAt: string | null;
  revoked: boolean;
  createdAt: string;
}

export interface GuildStashItem {
  id: string;
  clanId: string;
  league: string;
  tabName: string;
  rule: StashRule;
  status: StashStatus;
  itemName: string;
  itemBase: string;
  itemClass: string;
  slot: string;
  rarity: string;
  itemLevel: number | null;
  levelReq: number | null;
  weaponDps: number | null;
  estValueDiv: number | null;
  note: string;
  itemJson: GearItemData;
  searchText: string;
  depositedBy: string;
  depositedByName: string;
  reservedBy: string | null;
  reservedByName: string | null;
  reservedUntil: string | null;
  takenBy: string | null;
  takenByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GuildStashLog {
  id: string;
  clanId: string;
  userId: string;
  userName: string;
  action: StashLogAction;
  itemLabel: string;
  detail: string;
  createdAt: string;
}

export interface GuildWishlistItem {
  id: string;
  clanId: string;
  userId: string;
  userName: string;
  league: string;
  title: string;
  category: string;
  details: string;
  fulfilled: boolean;
  fulfilledBy: string | null;
  fulfilledByName: string | null;
  createdAt: string;
}

export interface GuildCurrencyEntry {
  currencyId: string;
  quantity: number;
  updatedByName: string;
  updatedAt: string;
}

export interface ClanLoanPayment {
  id: string;
  loanId: string;
  recordedBy: string;
  recordedByName: string;
  amount: number;
  note: string;
  createdAt: string;
}

export interface ClanLoan {
  id: string;
  clanId: string;
  league: string;
  lenderId: string;
  lenderName: string;
  borrowerId: string;
  borrowerName: string;
  createdBy: string;
  kind: LoanKind;
  currencyId: string | null;
  amountTotal: number | null;
  amountPaid: number;
  refRateDiv: number | null;
  itemLabel: string | null;
  itemJson: GearItemData | null;
  stashItemId: string | null;
  note: string;
  dueDate: string | null;
  status: LoanStatus;
  confirmedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  payments: ClanLoanPayment[];
}

export interface SyncGearProfile {
  /** Stable client-side id of the character profile; survives renames. */
  profileId: string;
  name: string;
  className: string;
  level: number;
  league: string;
  gear: GearSnapshot;
}

export interface SyncPayload {
  /** Additive: gear of the other character profiles (the live character keeps using `character` + `gear`). */
  gearProfiles?: SyncGearProfile[];
  character?: {
    /** Stable client-side id; lets a renamed character update its own row instead of creating another. */
    profileId?: string;
    name: string;
    className: string;
    level: number;
    league: string;
    playedSecsTotal: number;
    playedSecsCmd?: number | null;
    deathsTotal: number;
    deathsCmd?: number | null;
    currentGold: number;
    maxGold: number;
    weaponDps?: number;
    currency?: Partial<CurrencyHoldings>;
  };
  gear?: GearSnapshot;
  sessions?: Array<{
    id: string;
    league: string;
    startedAt: string;
    endedAt: string;
    activeSecs: number;
    mapsCount: number;
    deathsCount: number;
    goldPeak: number;
  }>;
  mapRuns?: Array<{
    id: string;
    league: string;
    mapId: string;
    areaLevel: number;
    durationSecs: number;
    deaths: number;
    startedAt: string;
  }>;
}

/** Immutable revision of a loot filter (metadata only; the text is served by the download route). */
export interface LootFilterRevisionInfo {
  id: string;
  /** 1, 2, 3... per filter. */
  revision: number;
  /** Version the author declares (not the game patch). */
  filterVersion: string;
  /** Empty string = all leagues. */
  league: string;
  /** Game patch, optional. */
  patch: string;
  credits: string;
  thirdParty: boolean;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface LootFilterPublicationInfo {
  clanId: string;
  revisionId: string;
  publishedAt: string;
}

/** A filter in its owner's private library, with the clans it is currently shared with. */
export interface OwnLootFilter {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  /** Newest first. */
  revisions: LootFilterRevisionInfo[];
  publications: LootFilterPublicationInfo[];
}

/** What other members of a clan see: only the published revision, never private data. */
export interface ClanLootFilter {
  filterId: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  publishedAt: string;
  revision: LootFilterRevisionInfo;
}

export interface LootFilterRevisionInput {
  filterVersion: string;
  league: string;
  patch: string;
  credits: string;
  thirdParty: boolean;
  content: string;
}

export interface SocialStore {
  readonly kind: 'neon' | 'local';
  health(): Promise<{ ok: boolean; kind: 'neon' | 'local' }>;

  // Auth & Profile
  registerUser(
    displayName: string,
    poeAccount: string,
  ): Promise<{ user: UserProfile; token: string; recoveryCode: string }>;
  recoverUser(recoveryCode: string): Promise<{ user: UserProfile; token: string } | null>;
  /**
   * Replaces the account's recovery code hash with a fresh one and returns the new plain code (shown once, never stored).
   * The session token, account, clans and gear are untouched. If the write fails the old hash stays valid. Null = unknown user.
   */
  regenerateRecoveryCode(userId: string): Promise<{ recoveryCode: string } | null>;
  findUserByToken(token: string): Promise<UserProfile | null>;
  updateProfile(
    userId: string,
    patch: {
      displayName?: string;
      poeAccount?: string;
      shareEnabled?: boolean;
      regenerateShareCode?: boolean;
    },
  ): Promise<UserProfile>;

  // Sync
  syncUserData(
    userId: string,
    payload: SyncPayload,
  ): Promise<{ syncedAt: string; characterId: string | null }>;

  // Clans & Invites
  listUserClans(userId: string): Promise<ClanInfo[]>;
  createClan(
    ownerId: string,
    input: {
      name: string;
      tag: string;
      description?: string;
      gggGuildName?: string;
      gggGuildTag?: string;
      gggGuildUrl?: string;
    },
  ): Promise<{ clan: ClanInfo; invite: ClanInvite }>;
  updateClan(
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
  ): Promise<ClanInfo>;
  joinClanByCode(userId: string, code: string): Promise<{ clan: ClanInfo; alreadyMember: boolean }>;
  leaveClan(clanId: string, userId: string): Promise<{ deletedClan: boolean }>;
  getClanRole(clanId: string, userId: string): Promise<ClanRole | null>;
  getClanDetail(
    clanId: string,
    league?: string,
    range?: '7d' | '30d' | 'all',
  ): Promise<{ clan: ClanInfo; members: MemberStatsView[]; leagues: string[] }>;

  listInvites(clanId: string): Promise<ClanInvite[]>;
  createInvite(
    clanId: string,
    userId: string,
    opts: { maxUses?: number | null; expiresInHours?: number | null },
  ): Promise<ClanInvite>;
  revokeInvite(clanId: string, code: string): Promise<boolean>;
  /** Owner-only option (checked by the router): show an active invite code to members. */
  setInviteVisibility(clanId: string, visible: boolean): Promise<boolean>;
  getInviteVisibility(clanId: string): Promise<boolean>;
  /** Owner-only (checked by the router): designate/demote an officer. Never changes ownership. */
  setMemberRole(clanId: string, userId: string, role: 'officer' | 'member'): Promise<boolean>;

  // Share / Deep-link lookup
  lookupCode(
    code: string,
  ): Promise<
    | {
        kind: 'clan';
        clan: { id: string; name: string; tag: string; memberCount: number };
        code: string;
      }
    | { kind: 'profile'; profile: MemberStatsView; code: string }
    | null
  >;
  getSharedProfile(code: string, league?: string): Promise<MemberStatsView | null>;

  // Guild Stash
  listStash(
    clanId: string,
    league?: string,
  ): Promise<{ items: GuildStashItem[]; logs: GuildStashLog[] }>;
  addStashItem(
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
  ): Promise<GuildStashItem>;
  updateStashItem(
    clanId: string,
    itemId: string,
    userId: string,
    action:
      | { type: 'edit'; tabName?: string; rule?: StashRule; note?: string }
      | { type: 'reserve'; hours?: number }
      | { type: 'unreserve' }
      | { type: 'take'; createLoan?: boolean }
      | { type: 'return' },
  ): Promise<{ item: GuildStashItem; createdLoanId?: string }>;
  deleteStashItem(clanId: string, itemId: string, userId: string): Promise<boolean>;

  // Wishlist
  listWishlist(clanId: string, league?: string): Promise<GuildWishlistItem[]>;
  addWishlistItem(
    clanId: string,
    userId: string,
    input: { league: string; title: string; category?: string; details?: string },
  ): Promise<GuildWishlistItem>;
  toggleWishlistItem(
    clanId: string,
    wishId: string,
    userId: string,
    fulfilled: boolean,
  ): Promise<GuildWishlistItem>;
  deleteWishlistItem(clanId: string, wishId: string, userId: string): Promise<boolean>;

  // Guild Currencies
  listCurrencies(clanId: string, league: string): Promise<GuildCurrencyEntry[]>;
  adjustCurrency(
    clanId: string,
    userId: string,
    input: {
      league: string;
      currencyId: string;
      delta?: number;
      setQuantity?: number;
      note?: string;
    },
  ): Promise<GuildCurrencyEntry>;

  // Loans
  listLoans(clanId: string, league?: string): Promise<ClanLoan[]>;
  createLoan(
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
  ): Promise<ClanLoan>;
  updateLoanStatus(
    clanId: string,
    loanId: string,
    userId: string,
    action: 'confirm' | 'cancel' | 'mark_returned',
    returnToStash?: boolean,
  ): Promise<ClanLoan>;
  addLoanPayment(
    clanId: string,
    loanId: string,
    userId: string,
    amount: number,
    note?: string,
  ): Promise<ClanLoan>;

  // Loot filters (private library + explicit per-clan publication). Content is validated by the router.
  /** Throws LootFilterError when the per-user limit is reached. */
  createLootFilter(
    userId: string,
    input: { title: string; description: string } & LootFilterRevisionInput,
  ): Promise<OwnLootFilter>;
  /** Returns null when the filter does not exist or is not owned by the user. Same content as the latest revision is not duplicated. */
  addLootFilterRevision(
    userId: string,
    filterId: string,
    input: LootFilterRevisionInput,
  ): Promise<OwnLootFilter | null>;
  listOwnLootFilters(userId: string): Promise<OwnLootFilter[]>;
  deleteLootFilter(userId: string, filterId: string): Promise<boolean>;
  /** Publishes a revision (default: latest) to a clan the owner belongs to. Null when filter/revision/membership is invalid. */
  publishLootFilter(
    userId: string,
    filterId: string,
    clanId: string,
    revisionId: string | null,
    redistributionConfirmed: boolean,
  ): Promise<OwnLootFilter | null>;
  unpublishLootFilter(userId: string, filterId: string, clanId: string): Promise<boolean>;
  /** Only filters this member published in this clan, and only while the member is still in it. */
  listClanMemberLootFilters(clanId: string, memberId: string): Promise<ClanLootFilter[]>;
  /** Null unless the publication is active and its author is still a member of the clan. */
  getClanLootFilterDownload(
    clanId: string,
    filterId: string,
  ): Promise<{ filter: ClanLootFilter; content: string } | null>;
}
