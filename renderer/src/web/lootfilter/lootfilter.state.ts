// Shared state of the Loot Filter tab: the followed online filter, the tiers with the player's changes and the actions.
// Everything about files and the game happens in the main process (main/src/lootfilter/); this only shows and asks.
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  bridge,
  type ExiladoLootfilterApi,
  type LootfilterError,
  type LootfilterIntent,
  type LootfilterReply,
  type LootfilterStatus,
  type LootfilterTier,
  type LootfilterView,
} from '../background/bridge';
import { DataService } from '../background/data.service';
import { plainText as fold } from '../background/plain-text';
import { I18n } from '../i18n/i18n';
import type { SelectOption } from '../ui/select.component';
import { LootfilterNoticeService } from './lootfilter-notice.service';
import { LootfilterIconsService } from './lootfilter-icons.service';
import { FilterGroup, buildGroups, groupLabelKey } from './lootfilter-groups';
import { tierId, tierName } from './lootfilter-text';

/** Side menu entry with the list of changes (the other entries are the filter groups). */
export const CHANGES = 'changes';
/** Side menu entry with the "How to use" page. */
export const HELP = 'help';
const TOAST_MS = 5000;
const MIN_QUERY = 2;
const MAX_HITS = 80;

/** A base found by the search, with the tier that lists it. */
export interface BaseHit {
  base: string;
  tier: LootfilterTier;
}

const isError = <T>(r: LootfilterReply<T> | undefined): r is { error: LootfilterError } =>
  !r || (typeof r === 'object' && 'error' in r);

@Injectable()
export class LootfilterState {
  private i18n = inject(I18n);
  private notice = inject(LootfilterNoticeService);
  private data = inject(DataService);
  /** Item pictures (stored inside the app). */
  readonly icons = inject(LootfilterIconsService);
  /** Bridge to the main process (a browser preview may put a stand-in here). */
  api: ExiladoLootfilterApi = bridge.lootfilter;

  readonly status = signal<LootfilterStatus | null>(null);
  readonly view = signal<LootfilterView | null>(null);
  readonly error = signal<LootfilterError | ''>('');
  readonly busy = signal(false);
  readonly loaded = signal(false);
  /** Open side menu entry: a group id or CHANGES. */
  readonly open = signal('');
  readonly query = signal('');
  readonly toast = signal('');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly groups = computed(() => {
    const v = this.view();
    return v ? buildGroups(v) : [];
  });

  readonly current = computed(() => this.groups().find((g) => g.id === this.open()) ?? null);

  /** Tiers of each full `$type`, to offer where a base can be moved. */
  private readonly byType = computed(() => {
    const map = new Map<string, LootfilterTier[]>();
    for (const g of this.groups()) for (const t of g.tiers) map.set(t.type, [...(map.get(t.type) ?? []), t]);
    return map;
  });

  /** "Move to…" choices of each tier (same list for every base of the tier), built once per view. */
  private readonly moveChoices = computed(() => {
    const hides = this.i18n.t('lf.hidesTag');
    const map = new Map<string, SelectOption[]>();
    for (const g of this.groups())
      for (const t of g.tiers)
        map.set(
          tierId(t),
          this.moveTargets(t).map((d) => ({ value: tierId(d), label: `${tierName(d.type, d.tier)}${d.visibility === 'Hide' ? ' ' + hides : ''}` })),
        );
    return map;
  });

  /** Typing at least a couple of letters shows the search results in place of the open group. */
  readonly searching = computed(() => this.query().trim().length >= MIN_QUERY);

  /** Item name in the language chosen for the game (the filter itself always uses the English name). */
  displayName(base: string): string {
    return this.data.gameName(base);
  }

  /** Bases whose name (English or Portuguese) has the searched text: one more than shown, to know there are more. */
  private readonly hits = computed<BaseHit[]>(() => {
    if (!this.searching()) return [];
    const q = fold(this.query().trim());
    const hits: BaseHit[] = [];
    scan: for (const g of this.groups())
      for (const tier of g.tiers)
        for (const base of tier.bases) {
          if (!fold(base).includes(q) && !fold(this.data.ptName(base) ?? '').includes(q)) continue;
          hits.push({ base, tier });
          if (hits.length > MAX_HITS) break scan;
        }
    return hits;
  });

  readonly shownHits = computed(() => this.hits().slice(0, MAX_HITS));
  /** More results than shown: the list says so (the player refines the search). */
  readonly hitsCapped = computed(() => this.hits().length > MAX_HITS);

  /** Changes that did not fit the current version of the online filter, by position in the list. */
  readonly unresolved = computed(() => new Map((this.view()?.unresolved ?? []).map((u) => [u.index, u.reason])));

  /** Group name + tier name, for lists that mix groups. */
  tierLabel(type: string, tier: string): string {
    return `${this.i18n.t(groupLabelKey(type))} › ${tierName(type, tier)}`;
  }

  /**
   * Other tiers of the same kind that list bases by name: where a base of `tier` can go. A tier without a list of names
   * cannot take a base (adding one would narrow it); a tier the player emptied is off, and Your changes undoes that.
   */
  moveTargets(tier: LootfilterTier): LootfilterTier[] {
    return (this.byType().get(tier.type) ?? []).filter((t) => tierId(t) !== tierId(tier) && t.editable && t.bases.length > 0);
  }

  /** "Move to…" choices for the bases of `tier` (value = tier id); the same array while the view does not change. */
  moveOptions(tier: LootfilterTier): SelectOption[] {
    return this.moveChoices().get(tierId(tier)) ?? [];
  }

  setVisibility(tier: LootfilterTier, visibility: 'Show' | 'Hide'): Promise<void> {
    return this.edit({ type: 'set-visibility', target: { type: tier.type, tier: tier.tier }, visibility });
  }

  turnOn(tier: LootfilterTier): Promise<void> {
    return this.edit({ type: 'set-enabled', target: { type: tier.type, tier: tier.tier }, enabled: true });
  }

  moveBase(from: LootfilterTier, base: string, targetId: string | number | null): Promise<void> {
    const target = this.moveTargets(from).find((t) => tierId(t) === targetId);
    if (!target || !this.lastBaseOk(from)) return Promise.resolve();
    return this.edit({ type: 'move-base', target: { type: target.type, tier: target.tier }, from: from.tier, base });
  }

  removeBase(tier: LootfilterTier, base: string): Promise<void> {
    if (!this.lastBaseOk(tier)) return Promise.resolve();
    return this.edit({ type: 'remove-base', target: { type: tier.type, tier: tier.tier }, base });
  }

  /* ---------- drag and drop between tiers ---------- */

  /** Item being dragged and the tier it comes from (null when nothing is dragged). */
  readonly dragging = signal<{ base: string; from: LootfilterTier } | null>(null);

  /** Ids of the tiers that accept the dragged item (same kind of tier, with a list of names). */
  readonly dropTargets = computed(() => {
    const d = this.dragging();
    return new Set(d ? this.moveTargets(d.from).map(tierId) : []);
  });

  canDrop(tier: LootfilterTier): boolean {
    return this.dropTargets().has(tierId(tier));
  }

  /** Dropping the dragged item on a tier moves it there (same rules as "Move to…"). */
  dropOn(tier: LootfilterTier): Promise<void> {
    const d = this.dragging();
    // Checked before the drag ends: the accepted tiers come from the dragged item.
    const accepted = !!d && this.canDrop(tier);
    this.dragging.set(null);
    if (!d || !accepted) return Promise.resolve();
    return this.moveBase(d.from, d.base, tierId(tier));
  }

  /* ---------- per group: changes, reset, add ---------- */

  /** How many changes each group has (by its categories). */
  readonly groupChanges = computed(() => {
    const counts = new Map<string, number>();
    const groupOfType = new Map<string, string>();
    for (const g of this.groups()) for (const t of g.types) groupOfType.set(t, g.id);
    for (const i of this.view()?.intents ?? []) {
      const g = groupOfType.get(i.target.type);
      if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return counts;
  });

  async resetGroup(group: FilterGroup): Promise<void> {
    if (!confirm(this.i18n.t('lf.resetGroupConfirm'))) return;
    await this.change(() => this.api.reset(group.types));
  }

  /**
   * Item names the filter knows, per kind of tier (full `$type`; lowercase without accents → name as written). Only these can be added:
   * a typo would break the filter in the game, and an item of another kind would never match the tier.
   */
  private readonly knownBases = computed(() => {
    const byType = new Map<string, Map<string, string>>();
    for (const g of this.groups())
      for (const t of g.tiers) {
        const map = byType.get(t.type) ?? new Map<string, string>();
        for (const b of t.bases) {
          map.set(fold(b), b);
          // The Portuguese name also finds the item (the filter gets the English one).
          const pt = this.data.ptName(b);
          if (pt) map.set(fold(pt), b);
        }
        byType.set(t.type, map);
      }
    return byType;
  });

  /** "Add item" suggestions for a kind of tier, in alphabetical order (built once per view). */
  private readonly namesByType = computed(() => {
    const collator = new Intl.Collator('en', { sensitivity: 'base' });
    return new Map(
      [...this.knownBases()].map(([type, map]) => [type, [...new Set(map.values())].map((b) => this.displayName(b)).sort(collator.compare)]),
    );
  });

  baseNamesFor(type: string): string[] {
    return this.namesByType().get(type) ?? [];
  }

  /** The name as the filter writes it for this kind of tier, or '' when it does not know it. */
  knownBase(type: string, name: string): string {
    return this.knownBases().get(type)?.get(fold(name.trim())) ?? '';
  }

  /** Adds a known item; one already in another tier of the same kind is moved instead (never listed twice). */
  addBase(tier: LootfilterTier, name: string): Promise<void> {
    const base = this.knownBase(tier.type, name);
    if (!base || tier.bases.includes(base)) return Promise.resolve();
    const holder = (this.byType().get(tier.type) ?? []).find((t) => t.enabled && tierId(t) !== tierId(tier) && t.bases.includes(base));
    // A tier the app cannot edit keeps the item: a move would only become a change that never applies.
    if (holder && !holder.editable) {
      this.say(this.i18n.t('lf.addLocked'));
      return Promise.resolve();
    }
    if (holder) return this.moveBase(holder, base, tierId(tier));
    return this.edit({ type: 'add-base', target: { type: tier.type, tier: tier.tier }, base });
  }

  /** Taking the only item out of a tier switches the tier off (an empty list would catch every item): asked first. */
  private lastBaseOk(tier: LootfilterTier): boolean {
    return tier.bases.length > 1 || confirm(this.i18n.t('lf.lastBaseConfirm'));
  }

  constructor() {
    // A new version of the online filter while the tab is open: its tiers and the banner are read again.
    const unsub = bridge.lootfilter.onUpdate((s) => {
      if (s?.updateAvailable !== this.status()?.updateAvailable && this.loaded()) void this.refresh();
    });
    inject(DestroyRef).onDestroy(unsub);
  }

  async start(): Promise<void> {
    void this.icons.load();
    await this.refresh();
    this.loaded.set(true);
  }

  /** Reads the game folder again (new online filters, a new version of the followed one). */
  async refresh(): Promise<void> {
    await this.run(async () => {
      const status = await this.api.status();
      if (isError(status)) return this.fail(status);
      this.setStatus(status);
      if (status.active) await this.loadView();
      else this.view.set(null);
    });
  }

  async pickFolder(): Promise<void> {
    await this.run(async () => {
      const status = await this.api.pickFolder();
      if (isError(status)) return this.fail(status);
      this.setStatus(status);
      this.error.set('');
      if (status.active) await this.loadView();
    });
  }

  async select(file: string): Promise<void> {
    await this.run(async () => {
      const status = await this.api.select(file);
      if (isError(status)) return this.fail(status);
      this.setStatus(status);
      this.open.set('');
      // Never the tiers of the previous filter under the name of the new one.
      this.view.set(null);
      await this.loadView();
    });
  }

  edit(intent: LootfilterIntent): Promise<void> {
    return this.change(() => this.api.edit(intent));
  }

  undo(index: number): Promise<void> {
    return this.change(() => this.api.undo(index));
  }

  async resetAll(): Promise<void> {
    if (!confirm(this.i18n.t('lf.resetConfirm'))) return;
    await this.change(() => this.api.reset());
  }

  /** Writes the filter with the changes and asks the game to load it (one chat message). */
  async apply(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.apply();
      if (isError(r)) return this.fail(r);
      const msg = this.i18n.t(r.sent ? 'lf.applied' : 'lf.saved', { command: r.command });
      this.say(r.unresolved ? `${msg} ${this.i18n.t('lf.appliedUnresolved', { n: r.unresolved })}` : msg);
      await this.refreshStatus();
    });
  }

  /** Asks the game for the newest version of the online filter (one chat message). */
  async fetchUpdate(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.fetchUpdate();
      if (isError(r)) return this.fail(r);
      this.say(this.i18n.t(r.sent ? 'lf.fetchSent' : 'lf.fetchNotSent', { command: r.command }));
    });
  }

  /** New status for the tab and for the dot on the top menu. */
  private setStatus(status: LootfilterStatus): void {
    this.status.set(status);
    this.notice.set(status.updateAvailable);
  }

  private async loadView(): Promise<void> {
    const view = await this.api.view();
    if (isError(view)) return this.fail(view);
    this.view.set(view);
    if (!this.open()) this.open.set(buildGroups(view)[0]?.id ?? CHANGES);
  }

  private async refreshStatus(): Promise<void> {
    const status = await this.api.status();
    if (!isError(status)) this.setStatus(status);
  }

  /** A change to the list of changes: the tiers and the status (pending, count) come back updated. */
  private async change(call: () => Promise<LootfilterReply<LootfilterView>>): Promise<void> {
    await this.run(async () => {
      const view = await call();
      if (isError(view)) return this.fail(view);
      this.view.set(view);
      await this.refreshStatus();
    });
  }

  private async run(job: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    // An old error goes away with the next action.
    this.error.set('');
    try {
      await job();
    } catch (err) {
      console.warn('lootfilter: unexpected', err);
      this.error.set('unexpected');
    } finally {
      this.busy.set(false);
    }
  }

  private fail(r: { error: LootfilterError } | undefined): void {
    this.error.set(r ? r.error : 'unexpected');
  }

  private say(text: string): void {
    this.toast.set(text);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), TOAST_MS);
  }
}
