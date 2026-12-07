export type ClanRole = 'owner' | 'officer' | 'member';
export type StashRule = 'free' | 'leveling' | 'loan' | 'project';
export type StashStatus = 'available' | 'reserved' | 'taken';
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

export interface SocialUser {
  id: string;
  displayName: string;
  poeAccount: string;
  shareCode: string;
  shareEnabled: boolean;
  dev?: boolean;
  createdAt?: string;
  lastSeenAt?: string;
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
  currency?: CurrencyHoldings;
  isActive: boolean;
  updatedAt: string;
  profileId?: string | null;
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
  /** Every character of this player with gear already shared with the clan (newest first). Absent on old servers. */
  characters?: { character: CharacterSummary; gear: GearSnapshot }[];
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
    currency?: CurrencyHoldings;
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
  /** Owner option: an active invite code is shown to plain members. Absent on old servers = hidden. */
  inviteVisibleToMembers?: boolean;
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
  action: string;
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

export interface RankingEntry {
  rank: number;
  userId: string;
  displayName: string;
  characterName: string;
  className: string;
  level: number;
  league: string;
  value: number;
  secondaryLabel: string;
  pctOfLeader: number;
  member: MemberStatsView;
}

export interface CodeLookupResult {
  kind: 'clan' | 'profile';
  code: string;
  clan?: { id: string; name: string; tag: string; memberCount: number };
  profile?: MemberStatsView;
}

export interface LocalPlaySession {
  id: string;
  league: string;
  character: string;
  startedAt: string;
  endedAt: string;
  activeSecs: number;
  mapsCount: number;
  deathsCount: number;
  goldPeak: number;
}
