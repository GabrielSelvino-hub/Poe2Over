import { Injectable, computed, inject } from '@angular/core';
import { ConfigService } from './config.service';

/** Stable ids of the optional top-bar tabs (Settings and Help are never optional). Order = bar order. */
export const NAV_TABS = [
  { id: 'campaign', path: '/campanha', icon: 'map', label: 'nav.campaign' },
  { id: 'regex', path: '/regex', icon: 'search', label: 'nav.regex' },
  { id: 'guides', path: '/guias', icon: 'book', label: 'nav.guides' },
  { id: 'builds', path: '/builds', icon: 'swords', label: 'nav.builds' },
  { id: 'economy', path: '/economia', icon: 'coins', label: 'nav.economy' },
  { id: 'tools', path: '/ferramentas', icon: 'sliders', label: 'nav.tools' },
  { id: 'clan', path: '/cla', icon: 'users', label: 'nav.clan' },
  { id: 'ranking', path: '/ranking', icon: 'trophy', label: 'nav.ranking' },
] as const;
export type NavTabId = (typeof NAV_TABS)[number]['id'];

/** Stable ids of the Tools sub-tabs (same ids as `?tab=` in /ferramentas). Order = side menu order. */
export const TOOL_TABS = [
  { id: 'macros', icon: 'chat', label: 'tools.tab.macros' },
  { id: 'craft', icon: 'hammer', label: 'tools.tab.craft' },
  { id: 'profit', icon: 'spark', label: 'tools.tab.profit' },
  { id: 'alarm', icon: 'timer', label: 'tools.tab.alarm' },
  { id: 'notes', icon: 'book', label: 'tools.tab.notes' },
  { id: 'trades', icon: 'swap', label: 'tools.tab.trades' },
] as const;
export type ToolTabId = (typeof TOOL_TABS)[number]['id'];

/** Stable ids of the Clan sub-tabs (order = side menu order). */
export const CLAN_TABS = [
  { id: 'members', icon: 'users', label: 'clan.tab.members' },
  { id: 'profile', icon: 'shield', label: 'clan.tab.profile' },
  { id: 'compare', icon: 'scale', label: 'clan.tab.compare' },
  { id: 'stash', icon: 'chest', label: 'clan.tab.stash' },
  { id: 'loans', icon: 'handshake', label: 'clan.tab.loans' },
  { id: 'inspect', icon: 'key', label: 'clan.tab.inspect' },
] as const;
export type ClanTabId = (typeof CLAN_TABS)[number]['id'];

/** Where the user re-enables hidden items. */
export const NAV_SETTINGS_PATH = '/configuracoes?s=navigation';

function ids(list: unknown, known: readonly string[]): string[] {
  return Array.isArray(list)
    ? [...new Set(list.filter((x): x is string => typeof x === 'string' && known.includes(x)))]
    : [];
}

/**
 * Visual visibility of menus. Only hides entries: no data, process, HUD or hotkey is touched.
 * Stored as lists of HIDDEN ids, so old profiles (no `nav`) and new tabs are visible by default.
 */
@Injectable({ providedIn: 'root' })
export class NavVisibilityService {
  private cfg = inject(ConfigService);

  readonly hiddenTabs = computed(() =>
    ids(
      this.cfg.config().nav?.hiddenTabs,
      NAV_TABS.map((t) => t.id),
    ),
  );
  readonly hiddenTools = computed(() =>
    ids(
      this.cfg.config().nav?.hiddenTools,
      TOOL_TABS.map((t) => t.id),
    ),
  );

  readonly hiddenClan = computed(() =>
    ids(
      this.cfg.config().nav?.hiddenClanTabs,
      CLAN_TABS.map((t) => t.id),
    ),
  );

  readonly visibleTabs = computed(() => NAV_TABS.filter((t) => !this.hiddenTabs().includes(t.id)));
  readonly visibleTools = computed(() =>
    TOOL_TABS.filter((t) => !this.hiddenTools().includes(t.id)),
  );
  readonly isCustomized = computed(
    () => this.hiddenTabs().length > 0 || this.hiddenTools().length > 0 || this.hiddenClan().length > 0,
  );

  tabVisible(id: string): boolean {
    return !this.hiddenTabs().includes(id as NavTabId);
  }

  toolVisible(id: string): boolean {
    return !this.hiddenTools().includes(id as ToolTabId);
  }

  clanVisible(id: string): boolean {
    return !this.hiddenClan().includes(id as ClanTabId);
  }

  setClan(id: ClanTabId, visible: boolean): void {
    this.cfg.update((c) => ({
      ...c,
      nav: {
        hiddenTabs: this.hiddenTabs(),
        hiddenTools: this.hiddenTools(),
        hiddenClanTabs: this.toggle(this.hiddenClan(), id, visible),
      },
    }));
  }

  setTab(id: NavTabId, visible: boolean): void {
    this.cfg.update((c) => ({
      ...c,
      nav: {
        hiddenTabs: this.toggle(this.hiddenTabs(), id, visible),
        hiddenTools: this.hiddenTools(),
        hiddenClanTabs: this.hiddenClan(),
      },
    }));
  }

  setTool(id: ToolTabId, visible: boolean): void {
    this.cfg.update((c) => ({
      ...c,
      nav: {
        hiddenTabs: this.hiddenTabs(),
        hiddenTools: this.toggle(this.hiddenTools(), id, visible),
        hiddenClanTabs: this.hiddenClan(),
      },
    }));
  }

  /** Back to everything visible; other preferences stay as they are. */
  restore(): void {
    this.cfg.update((c) => ({ ...c, nav: { hiddenTabs: [], hiddenTools: [], hiddenClanTabs: [] } }));
  }

  /**
   * Route to use instead of `url` when its top-level tab is hidden: the next visible tab
   * (wrapping around), or Settings. Returns null when `url` can stay.
   */
  redirectFor(url: string): string | null {
    const path = '/' + (url.split(/[?#]/)[0].split('/')[1] ?? '');
    const idx = NAV_TABS.findIndex((t) => t.path === path);
    if (idx < 0 || this.tabVisible(NAV_TABS[idx].id)) return null;
    const ordered = [...NAV_TABS.slice(idx + 1), ...NAV_TABS.slice(0, idx)];
    return ordered.find((t) => this.tabVisible(t.id))?.path ?? '/configuracoes';
  }

  private toggle(list: string[], id: string, visible: boolean): string[] {
    const rest = list.filter((x) => x !== id);
    return visible ? rest : [...rest, id];
  }
}
