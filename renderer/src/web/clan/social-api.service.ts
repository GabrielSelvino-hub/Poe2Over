import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { bridge, type SocialCaptureMode } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { CloudLoadState } from './own-gear';
import { toUploadBody, type ClanLootFilter, type FilterDraft, type OwnLootFilter } from './loot-filters';
import { SessionTrackerService } from './session-tracker.service';
import type {
  ClanInfo,
  ClanInvite,
  ClanLoan,
  CodeLookupResult,
  CompositeWeights,
  GearItemData,
  GuildCurrencyEntry,
  GuildStashItem,
  GuildStashLog,
  GuildWishlistItem,
  LoanKind,
  MemberStatsView,
  RankingEntry,
  RankingMetric,
  SocialUser,
  StashRule,
} from './social-models';

export const SOCIAL_API_URL = 'https://poe2over-backend.vercel.app';

/** Result of a loot filter operation: the panel shows `error` next to the action instead of the global banner. */
export type FilterOp<T> = { ok: true; data: T } | { ok: false; error: string };

@Injectable({ providedIn: 'root' })
export class SocialApiService {
  private cfg = inject(ConfigService);
  private tracker = inject(SessionTrackerService);
  private router = inject(Router);

  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly user = signal<SocialUser | null>(null);
  readonly lastRecoveryCode = signal<string | null>(null);
  readonly apiHealthy = signal<boolean | null>(null);
  readonly apiStorageKind = signal<'neon' | 'local' | null>(null);
  readonly lastSyncedAt = signal<string | null>(null);

  readonly clans = signal<ClanInfo[]>([]);
  readonly activeClanId = signal<string>('');
  readonly members = signal<MemberStatsView[]>([]);
  /** Status of the last clan-detail request; the profile uses it to tell loading, error and empty apart. */
  readonly clanDetailState = signal<CloudLoadState>('idle');
  readonly leagues = signal<string[]>([]);
  readonly invites = signal<ClanInvite[]>([]);

  readonly stashItems = signal<GuildStashItem[]>([]);
  readonly stashLogs = signal<GuildStashLog[]>([]);
  readonly wishlist = signal<GuildWishlistItem[]>([]);
  readonly currencies = signal<GuildCurrencyEntry[]>([]);
  readonly loans = signal<ClanLoan[]>([]);

  /** Private loot filter library of the logged user (metadata only; the text never stays in memory here). */
  readonly ownFilters = signal<OwnLootFilter[]>([]);
  readonly ownFiltersState = signal<CloudLoadState>('idle');

  readonly rankingEntries = signal<RankingEntry[]>([]);
  readonly inspectedCode = signal<CodeLookupResult | null>(null);
  readonly pendingDeepLinkCode = signal<string | null>(null);

  readonly captureMode = signal<SocialCaptureMode>(null);
  readonly lastCapturedStashItem = signal<GearItemData | null>(null);
  readonly lastCapturedLoanItem = signal<GearItemData | null>(null);

  /** This version always uses the project API on Vercel (Neon database). */
  readonly apiUrl = signal(SOCIAL_API_URL).asReadonly();
  readonly activeClan = computed(
    () => this.clans().find((c) => c.id === this.activeClanId()) ?? this.clans()[0] ?? null,
  );

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private initialized = false;

  constructor() {
    // The gear profiles are scoped by account: tell the tracker who is logged in.
    effect(() => this.tracker.setAccount(this.user()?.id ?? ''));
    // Auto-sync debounced whenever local tracker stats change (if logged in & enabled).
    effect(() => {
      const tick = this.tracker.changeTick();
      if (tick === 0 || !this.user() || !this.cfg.config().social?.autoSync) return;
      if (this.syncTimer) clearTimeout(this.syncTimer);
      this.syncTimer = setTimeout(() => void this.syncNow(true), 8000);
    });
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    bridge.social.onCapturedItem((ev) => void this.handleCapturedItem(ev.mode, ev.text));
    bridge.social.onDeepLink((dl) => void this.handleDeepLink(dl.code));

    const saved = await bridge.social.getSession();
    if (saved.authenticated && saved.user) {
      this.user.set({ ...saved.user, dev: false });
      const savedClan = this.cfg.config().social?.activeClanId || '';
      if (savedClan) this.activeClanId.set(savedClan);
    }

    await this.checkHealth();
    if (this.user()) {
      await this.refreshProfile();
    }

    const pending = await bridge.social.consumeDeepLink();
    if (pending?.code) void this.handleDeepLink(pending.code);
    this.ready.set(true);
  }

  private flashNotice(msg: string): void {
    this.notice.set(msg);
    setTimeout(() => {
      if (this.notice() === msg) this.notice.set(null);
    }, 4500);
  }

  private async req<T>(pathname: string, method = 'GET', body?: unknown, skipAuth = false) {
    return bridge.social.request<T>({ baseUrl: this.apiUrl(), method, pathname, body, skipAuth });
  }

  async checkHealth(): Promise<boolean> {
    const r = await this.req<{ ok: boolean; kind: 'neon' | 'local' }>(
      '/api/health',
      'GET',
      undefined,
      true,
    );
    this.apiHealthy.set(r.ok && !!r.data?.ok);
    this.apiStorageKind.set(r.ok ? r.data.kind : null);
    return r.ok;
  }

  async register(displayName: string, poeAccount = ''): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.req<{ user: SocialUser; token: string; recoveryCode: string }>(
        '/api/auth/register',
        'POST',
        { displayName: displayName.trim(), poeAccount: poeAccount.trim() },
        true,
      );
      if (!r.ok) {
        this.error.set(r.error);
        return false;
      }
      await bridge.social.setSession({ token: r.data.token, user: r.data.user });
      this.user.set(r.data.user);
      this.lastRecoveryCode.set(r.data.recoveryCode);
      this.cfg.patch('social', { displayName: r.data.user.displayName });
      await this.syncNow(true);
      await this.refreshProfile();
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async recover(recoveryCode: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.req<{ user: SocialUser; token: string }>(
        '/api/auth/recover',
        'POST',
        { recoveryCode: recoveryCode.trim() },
        true,
      );
      if (!r.ok) {
        this.error.set(r.error);
        return false;
      }
      await bridge.social.setSession({ token: r.data.token, user: r.data.user });
      this.user.set(r.data.user);
      await this.refreshProfile();
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * New recovery code for the signed-in account (the old one stops working; the session stays).
   * The plain code is only returned to the caller: never kept in a signal, the config or localStorage.
   */
  async regenerateRecoveryCode(): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
    const r = await this.req<{ recoveryCode: string }>('/api/auth/recovery-code', 'POST');
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, code: r.data.recoveryCode };
  }

  async logout(): Promise<void> {
    await bridge.social.clearSession();
    this.user.set(null);
    this.clans.set([]);
    this.activeClanId.set('');
    this.members.set([]);
    this.clanDetailState.set('idle');
    this.invites.set([]);
    this.stashItems.set([]);
    this.loans.set([]);
    this.rankingEntries.set([]);
    this.ownFilters.set([]);
    this.ownFiltersState.set('idle');
  }

  async updateProfile(patch: {
    displayName?: string;
    poeAccount?: string;
    shareEnabled?: boolean;
    regenerateShareCode?: boolean;
  }): Promise<boolean> {
    this.error.set(null);
    const r = await this.req<{ user: SocialUser }>('/api/profile', 'PATCH', patch);
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.user.set(r.data.user);
    this.flashNotice('Perfil atualizado!');
    return true;
  }

  async refreshProfile(): Promise<void> {
    const userId = this.user()?.id;
    const r = await this.req<{ user: SocialUser; clans: ClanInfo[] }>('/api/profile');
    if (this.user()?.id !== userId) return;
    if (!r.ok) {
      if (r.status === 401) await this.logout();
      return;
    }
    this.user.set(r.data.user);
    this.clans.set(r.data.clans);
    const cur = this.activeClanId();
    const chosen = r.data.clans.some((c) => c.id === cur) ? cur : (r.data.clans[0]?.id ?? '');
    this.activeClanId.set(chosen);
    if (chosen) {
      this.cfg.patch('social', { activeClanId: chosen });
      await this.loadClanDetail(chosen);
    }
  }

  async syncNow(silent = false): Promise<boolean> {
    if (!this.user()) return false;
    if (!silent) {
      this.busy.set(true);
      this.error.set(null);
    }
    try {
      const r = await this.req<{ syncedAt: string }>(
        '/api/sync',
        'POST',
        this.tracker.buildSyncPayload(),
      );
      if (!r.ok) {
        if (!silent) this.error.set(r.error);
        return false;
      }
      this.lastSyncedAt.set(r.data.syncedAt);
      if (!silent) {
        this.flashNotice('Dados sincronizados com a nuvem!');
        if (this.activeClanId()) await this.loadClanDetail(this.activeClanId());
      }
      return true;
    } finally {
      if (!silent) this.busy.set(false);
    }
  }

  async createClan(input: {
    name: string;
    tag: string;
    description?: string;
    gggGuildName?: string;
    gggGuildTag?: string;
    gggGuildUrl?: string;
  }): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.req<{ clan: ClanInfo; invite: ClanInvite }>('/api/clans', 'POST', input);
      if (!r.ok) {
        this.error.set(r.error);
        return false;
      }
      this.clans.update((l) => [r.data.clan, ...l]);
      await this.selectClan(r.data.clan.id);
      this.flashNotice(`Clã criado! Código de convite: ${r.data.invite.code}`);
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async joinClan(code: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.req<{ clan: ClanInfo; alreadyMember: boolean }>(
        '/api/clans/join',
        'POST',
        { code: code.trim().toUpperCase() },
      );
      if (!r.ok) {
        this.error.set(r.error);
        return false;
      }
      await this.refreshProfile();
      await this.selectClan(r.data.clan.id);
      this.flashNotice(
        r.data.alreadyMember
          ? `Você já faz parte de [${r.data.clan.tag}] ${r.data.clan.name}`
          : `Bem-vindo ao clã [${r.data.clan.tag}] ${r.data.clan.name}!`,
      );
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async leaveClan(clanId: string): Promise<boolean> {
    const r = await this.req<{ deletedClan: boolean }>(`/api/clans/${clanId}`, 'DELETE');
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    await this.refreshProfile();
    this.flashNotice('Você saiu do clã.');
    return true;
  }

  async selectClan(clanId: string): Promise<void> {
    this.activeClanId.set(clanId);
    this.cfg.patch('social', { activeClanId: clanId });
    await this.loadClanDetail(clanId);
  }

  async loadClanDetail(
    clanId = this.activeClanId(),
    league = 'all',
    range: '7d' | '30d' | 'all' = 'all',
  ): Promise<void> {
    if (!clanId) return;
    const qs = new URLSearchParams();
    if (league && league !== 'all') qs.set('league', league);
    if (range !== 'all') qs.set('range', range);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    this.clanDetailState.set('loading');
    const r = await this.req<{
      clan: ClanInfo;
      members: MemberStatsView[];
      leagues: string[];
      invites: ClanInvite[];
    }>(`/api/clans/${clanId}${suffix}`);
    if (!r.ok) {
      this.clanDetailState.set('error');
      this.error.set(r.error);
      return;
    }
    this.clanDetailState.set('ok');
    this.members.set(r.data.members);
    this.leagues.set(r.data.leagues);
    this.invites.set(r.data.invites || []);
  }

  async createInvite(
    maxUses?: number | null,
    expiresInHours?: number | null,
  ): Promise<ClanInvite | null> {
    const cid = this.activeClanId();
    if (!cid) return null;
    const r = await this.req<{ invite: ClanInvite }>(`/api/clans/${cid}/invites`, 'POST', {
      maxUses: maxUses ?? null,
      expiresInHours: expiresInHours ?? null,
    });
    if (!r.ok) {
      this.error.set(r.error);
      return null;
    }
    this.invites.update((l) => [r.data.invite, ...l]);
    this.flashNotice(`Novo código gerado: ${r.data.invite.code}`);
    return r.data.invite;
  }

  async revokeInvite(code: string): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    const r = await this.req<{ revoked: boolean }>(`/api/clans/${cid}/invites/${code}`, 'DELETE');
    if (r.ok) this.invites.update((l) => l.filter((i) => i.code !== code));
    else this.error.set(r.error);
  }

  /** Owner only: revoke the code and get a new one in a single step. */
  async rotateInvite(code: string): Promise<ClanInvite | null> {
    const cid = this.activeClanId();
    if (!cid) return null;
    const r = await this.req<{ invite: ClanInvite }>(
      `/api/clans/${cid}/invites/${code}/rotate`,
      'POST',
    );
    if (!r.ok) {
      this.error.set(r.error);
      return null;
    }
    this.invites.update((l) => [r.data.invite, ...l.filter((i) => i.code !== code)]);
    return r.data.invite;
  }

  /** Owner only: show (or hide) an active invite code to the authenticated members of this clan. */
  async setInviteVisibility(visible: boolean): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ inviteVisibleToMembers: boolean }>(
      `/api/clans/${cid}/invite-visibility`,
      'PUT',
      { visibleToMembers: visible },
    );
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.clans.update((l) =>
      l.map((c) => (c.id === cid ? { ...c, inviteVisibleToMembers: visible } : c)),
    );
    return true;
  }

  /** Owner only: designate or demote an officer (never transfers ownership). */
  async setMemberRole(userId: string, role: 'officer' | 'member'): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ role: string }>(`/api/clans/${cid}/members/${userId}`, 'PATCH', {
      role,
    });
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.members.update((l) => l.map((m) => (m.userId === userId ? { ...m, role } : m)));
    return true;
  }

  async lookupCode(code: string): Promise<CodeLookupResult | null> {
    this.error.set(null);
    const clean = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);
    if (clean.length !== 4) {
      this.error.set('Digite um código de 4 caracteres (letras e números).');
      return null;
    }
    const r = await this.req<CodeLookupResult>(`/api/share/${clean}`, 'GET', undefined, true);
    if (!r.ok) {
      this.error.set(r.error);
      this.inspectedCode.set(null);
      return null;
    }
    this.inspectedCode.set(r.data);
    return r.data;
  }

  async loadRanking(
    metric: RankingMetric,
    league = 'all',
    range: '7d' | '30d' | 'all' = 'all',
    weights?: Partial<CompositeWeights>,
  ): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    const qs = new URLSearchParams({ metric, range });
    if (league && league !== 'all') qs.set('league', league);
    if (weights) {
      for (const [k, v] of Object.entries(weights)) qs.set(`w_${k}`, String(v));
    }
    const r = await this.req<{ entries: RankingEntry[]; leagues: string[] }>(
      `/api/clans/${cid}/ranking?${qs.toString()}`,
    );
    if (!r.ok) {
      this.error.set(r.error);
      return;
    }
    this.rankingEntries.set(r.data.entries);
    if (r.data.leagues.length) this.leagues.set(r.data.leagues);
  }

  // --- Guild Stash ---
  async loadStash(league = 'all'): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    const qs = league && league !== 'all' ? `?league=${encodeURIComponent(league)}` : '';
    const curLeague = league && league !== 'all' ? league : this.tracker.league();
    const [st, wl, cu] = await Promise.all([
      this.req<{ items: GuildStashItem[]; logs: GuildStashLog[] }>(`/api/clans/${cid}/stash${qs}`),
      this.req<{ wishlist: GuildWishlistItem[] }>(`/api/clans/${cid}/wishlist${qs}`),
      this.req<{ currencies: GuildCurrencyEntry[] }>(
        `/api/clans/${cid}/currencies?league=${encodeURIComponent(curLeague)}`,
      ),
    ]);
    if (st.ok) {
      this.stashItems.set(st.data.items);
      this.stashLogs.set(st.data.logs);
    }
    if (wl.ok) this.wishlist.set(wl.data.wishlist);
    if (cu.ok) this.currencies.set(cu.data.currencies);
  }

  async addStashItem(input: {
    league: string;
    tabName: string;
    rule: StashRule;
    note?: string;
    estValueDiv?: number | null;
    item: GearItemData;
  }): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ item: GuildStashItem }>(`/api/clans/${cid}/stash`, 'POST', input);
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.flashNotice(`${r.data.item.itemName} adicionado ao Baú da Guilda!`);
    await this.loadStash();
    return true;
  }

  async updateStashItem(itemId: string, body: Record<string, unknown>): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ item: GuildStashItem; createdLoanId?: string }>(
      `/api/clans/${cid}/stash/${itemId}`,
      'PATCH',
      body,
    );
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    if (r.data.createdLoanId) {
      this.flashNotice('Item retirado e registrado automaticamente em Empréstimos!');
      await this.loadLoans();
    }
    await this.loadStash();
    return true;
  }

  async deleteStashItem(itemId: string): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    await this.req(`/api/clans/${cid}/stash/${itemId}`, 'DELETE');
    await this.loadStash();
  }

  async addWishlist(
    title: string,
    category: string,
    details: string,
    league: string,
  ): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req(`/api/clans/${cid}/wishlist`, 'POST', {
      title,
      category,
      details,
      league,
    });
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    await this.loadStash();
    return true;
  }

  async toggleWishlist(wishId: string, fulfilled: boolean): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    await this.req(`/api/clans/${cid}/wishlist/${wishId}`, 'PATCH', { fulfilled });
    await this.loadStash();
  }

  async deleteWishlist(wishId: string): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    await this.req(`/api/clans/${cid}/wishlist/${wishId}`, 'DELETE');
    await this.loadStash();
  }

  async adjustCurrency(
    league: string,
    currencyId: string,
    delta: number,
    note = '',
  ): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    await this.req(`/api/clans/${cid}/currencies`, 'POST', { league, currencyId, delta, note });
    await this.loadStash(league);
  }

  // --- Loans ---
  async loadLoans(league = 'all'): Promise<void> {
    const cid = this.activeClanId();
    if (!cid) return;
    const qs = league && league !== 'all' ? `?league=${encodeURIComponent(league)}` : '';
    const r = await this.req<{ loans: ClanLoan[] }>(`/api/clans/${cid}/loans${qs}`);
    if (r.ok) this.loans.set(r.data.loans);
  }

  async createLoan(input: {
    league: string;
    lenderId: string;
    borrowerId: string;
    kind: LoanKind;
    currencyId?: string;
    amountTotal?: number;
    refRateDiv?: number | null;
    itemLabel?: string;
    itemJson?: GearItemData | null;
    note?: string;
    dueDate?: string | null;
  }): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ loan: ClanLoan }>(`/api/clans/${cid}/loans`, 'POST', input);
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.flashNotice('Empréstimo registrado! Aguardando confirmação da outra parte.');
    await this.loadLoans();
    return true;
  }

  async updateLoan(
    loanId: string,
    action: 'confirm' | 'cancel' | 'mark_returned',
    returnToStash = false,
  ): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ loan: ClanLoan }>(`/api/clans/${cid}/loans/${loanId}`, 'PATCH', {
      action,
      returnToStash,
    });
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    await this.loadLoans();
    if (returnToStash) await this.loadStash();
    return true;
  }

  async addLoanPayment(loanId: string, amount: number, note = ''): Promise<boolean> {
    const cid = this.activeClanId();
    if (!cid) return false;
    const r = await this.req<{ loan: ClanLoan }>(
      `/api/clans/${cid}/loans/${loanId}/payments`,
      'POST',
      { amount, note },
    );
    if (!r.ok) {
      this.error.set(r.error);
      return false;
    }
    this.flashNotice('Pagamento registrado!');
    await this.loadLoans();
    return true;
  }

  // --- Loot filters (private library + explicit publication per clan) ---
  async loadOwnFilters(): Promise<void> {
    if (!this.user()) return;
    this.ownFiltersState.set('loading');
    const r = await this.req<{ filters: OwnLootFilter[] }>('/api/loot-filters');
    if (!r.ok) {
      this.ownFiltersState.set('error');
      return;
    }
    this.ownFilters.set(r.data.filters);
    this.ownFiltersState.set('ok');
  }

  private replaceOwnFilter(f: OwnLootFilter): void {
    this.ownFilters.update((l) =>
      l.some((x) => x.id === f.id) ? l.map((x) => (x.id === f.id ? f : x)) : [f, ...l],
    );
  }

  /** Saves privately: a new filter, or a new revision when `targetFilterId` is given. Never shares by itself. */
  async saveFilter(
    draft: FilterDraft,
    targetFilterId: string | null,
  ): Promise<FilterOp<OwnLootFilter>> {
    const body = toUploadBody(draft);
    const r = targetFilterId
      ? await this.req<{ filter: OwnLootFilter }>(
          `/api/loot-filters/${targetFilterId}/revisions`,
          'POST',
          body,
        )
      : await this.req<{ filter: OwnLootFilter }>('/api/loot-filters', 'POST', body);
    if (!r.ok) return { ok: false, error: r.error };
    this.replaceOwnFilter(r.data.filter);
    return { ok: true, data: r.data.filter };
  }

  /** Explicit publication of one revision (default: the newest) to one clan. */
  async shareFilter(
    filterId: string,
    clanId: string,
    redistributionConfirmed: boolean,
    revisionId: string | null = null,
  ): Promise<FilterOp<OwnLootFilter>> {
    const r = await this.req<{ filter: OwnLootFilter }>(
      `/api/loot-filters/${filterId}/publications/${clanId}`,
      'PUT',
      { revisionId, redistributionConfirmed },
    );
    if (!r.ok) return { ok: false, error: r.error };
    this.replaceOwnFilter(r.data.filter);
    return { ok: true, data: r.data.filter };
  }

  async unshareFilter(filterId: string, clanId: string): Promise<FilterOp<true>> {
    const r = await this.req<{ unpublished: boolean }>(
      `/api/loot-filters/${filterId}/publications/${clanId}`,
      'DELETE',
    );
    if (!r.ok) return { ok: false, error: r.error };
    this.ownFilters.update((l) =>
      l.map((f) =>
        f.id === filterId
          ? { ...f, publications: f.publications.filter((p) => p.clanId !== clanId) }
          : f,
      ),
    );
    return { ok: true, data: true };
  }

  async deleteFilter(filterId: string): Promise<FilterOp<true>> {
    const r = await this.req<{ deleted: boolean }>(`/api/loot-filters/${filterId}`, 'DELETE');
    if (!r.ok) return { ok: false, error: r.error };
    this.ownFilters.update((l) => l.filter((f) => f.id !== filterId));
    return { ok: true, data: true };
  }

  /** Filters a member published in the ACTIVE clan (the server also checks that the reader is still a member). */
  async loadMemberFilters(userId: string): Promise<FilterOp<ClanLootFilter[]>> {
    const cid = this.activeClanId();
    if (!cid) return { ok: false, error: '' };
    const r = await this.req<{ filters: ClanLootFilter[] }>(
      `/api/clans/${cid}/members/${userId}/loot-filters`,
    );
    return r.ok ? { ok: true, data: r.data.filters } : { ok: false, error: r.error };
  }

  /** Authenticated download of a published revision (text + metadata), for an explicit install. */
  async downloadFilter(
    filterId: string,
  ): Promise<FilterOp<{ filter: ClanLootFilter; content: string }>> {
    const cid = this.activeClanId();
    if (!cid) return { ok: false, error: '' };
    const r = await this.req<{ filter: ClanLootFilter; content: string }>(
      `/api/clans/${cid}/loot-filters/${filterId}/download`,
    );
    return r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error };
  }

  // --- Capture mode & Deep links ---
  setCaptureMode(mode: SocialCaptureMode): void {
    this.captureMode.set(mode);
    bridge.social.setCaptureMode(mode);
  }

  private async handleCapturedItem(
    mode: Exclude<SocialCaptureMode, null>,
    rawText: string,
  ): Promise<void> {
    if (mode === 'gear') {
      const item = await this.tracker.captureGearFromText(rawText);
      if (item) this.flashNotice(`Gear capturado: ${item.name} (${item.slot})`);
    } else if (mode === 'stash') {
      const item = await this.tracker.parseRawItem(rawText);
      if (item) {
        this.lastCapturedStashItem.set(item);
        this.flashNotice(`Item pronto para o Baú: ${item.name}`);
      }
    } else if (mode === 'loan') {
      const item = await this.tracker.parseRawItem(rawText);
      if (item) {
        this.lastCapturedLoanItem.set(item);
        this.flashNotice(`Item pronto para empréstimo: ${item.name}`);
      }
    }
  }

  private async handleDeepLink(code: string): Promise<void> {
    const clean = code.trim().toUpperCase().slice(0, 4);
    if (clean.length !== 4) return;
    this.pendingDeepLinkCode.set(clean);
    await this.lookupCode(clean);
    void this.router.navigate(['/cla'], { queryParams: { tab: 'inspect', code: clean } });
  }

  buildShareLink(code: string): string {
    return `${this.apiUrl()}/open/${code}`;
  }
}
