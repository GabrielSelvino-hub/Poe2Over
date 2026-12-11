import { Injectable, computed, inject } from '@angular/core';
import { SocialApiService } from '../clan/social-api.service';
import { ConfigService, DEFAULT_CONFIG } from './config.service';

/** Stable ids of the optional top-bar tabs (Settings and Help are never optional). Order = bar order. */
export const NAV_TABS = [
  { id: 'campaign', path: '/campanha', icon: 'map', label: 'nav.campaign' },
  { id: 'regex', path: '/regex', icon: 'search', label: 'nav.regex' },
  { id: 'lootfilter', path: '/filtro', icon: 'layers', label: 'nav.lootfilter' },
  { id: 'myBuild', path: '/minha-build', icon: 'route', label: 'nav.myBuild' },
  { id: 'upgrader', path: '/upgrader', icon: 'swords', label: 'nav.upgrader' },
  { id: 'economy', path: '/economia', icon: 'coins', label: 'nav.economy' },
  { id: 'guides', path: '/guias', icon: 'book', label: 'nav.guides' },
  { id: 'builds', path: '/builds', icon: 'swords', label: 'nav.builds' },
  { id: 'tools', path: '/ferramentas', icon: 'sliders', label: 'nav.tools' },
  { id: 'clan', path: '/cla', icon: 'users', label: 'nav.clan' },
  { id: 'ranking', path: '/ranking', icon: 'trophy', label: 'nav.ranking' },
] as const;
export type NavTabId = (typeof NAV_TABS)[number]['id'];

/** Stable ids of the Tools sub-tabs (same ids as `?tab=` in /ferramentas). Order = side menu order. */
export const TOOL_TABS = [
  { id: 'macros', icon: 'chat', label: 'tools.tab.macros' },
  { id: 'craft', icon: 'hammer', label: 'tools.tab.craft' },
  { id: 'anoints', icon: 'drop', label: 'anoints.title' },
  { id: 'profit', icon: 'spark', label: 'tools.tab.profit' },
  { id: 'alarm', icon: 'timer', label: 'tools.tab.alarm' },
  { id: 'notes', icon: 'book', label: 'tools.tab.notes' },
  { id: 'trades', icon: 'swap', label: 'tools.tab.trades' },
] as const;
export type ToolTabId = (typeof TOOL_TABS)[number]['id'];

export const CLAN_TABS = [
  { id: 'members', icon: 'users', label: 'clan.tab.members' },
  { id: 'profile', icon: 'shield', label: 'clan.tab.profile' },
  { id: 'compare', icon: 'scale', label: 'clan.tab.compare' },
  { id: 'stash', icon: 'chest', label: 'clan.tab.stash' },
  { id: 'loans', icon: 'handshake', label: 'clan.tab.loans' },
  { id: 'inspect', icon: 'key', label: 'clan.tab.inspect' },
] as const;
export type ClanTabId = (typeof CLAN_TABS)[number]['id'];

const DEFAULT_NAV = DEFAULT_CONFIG.nav!;

/** Where the user re-enables hidden items. */
export const NAV_SETTINGS_PATH = '/configuracoes?s=navigation';

function ids(list: unknown, known: readonly string[]): string[] {
  return Array.isArray(list)
    ? [...new Set(list.filter((x): x is string => typeof x === 'string' && known.includes(x)))]
    : [];
}

/**
 * Visual visibility of menus. Only hides entries: no data, process, HUD or hotkey is touched.
 * Stores lists of hidden ids and applies the fixed Clan layout for regular accounts.
 */
@Injectable({ providedIn: 'root' })
export class NavVisibilityService {
  private cfg = inject(ConfigService);
  private social = inject(SocialApiService);

  readonly canEditClan = computed(() => this.social.user()?.dev === true);

  readonly hiddenTabs = computed(() =>
    ids(
      this.cfg.config().nav?.hiddenTabs ?? DEFAULT_NAV.hiddenTabs,
      NAV_TABS.map((t) => t.id),
    ).filter((id) => id !== 'clan' || this.canEditClan()),
  );
  readonly hiddenTools = computed(() =>
    ids(
      this.cfg.config().nav?.hiddenTools ?? DEFAULT_NAV.hiddenTools,
      TOOL_TABS.map((t) => t.id),
    ),
  );

  readonly hiddenClan = computed(() =>
    ids(
      (this.canEditClan() ? this.cfg.config().nav?.hiddenClanTabs : undefined) ?? DEFAULT_NAV.hiddenClanTabs,
      CLAN_TABS.map((t) => t.id),
    ),
  );

  readonly visibleClan = computed(() => CLAN_TABS.filter((t) => this.clanVisible(t.id)));
  readonly visibleTabs = computed(() => NAV_TABS.filter((t) => !this.hiddenTabs().includes(t.id)));
  readonly visibleTools = computed(() =>
    TOOL_TABS.filter((t) => !this.hiddenTools().includes(t.id)),
  );
  readonly isCustomized = computed(
    () =>
      this.differs(this.hiddenTabs(), DEFAULT_NAV.hiddenTabs) ||
      this.differs(this.hiddenTools(), DEFAULT_NAV.hiddenTools) ||
      this.differs(this.hiddenClan(), DEFAULT_NAV.hiddenClanTabs ?? []),
  );

  tabVisible(id: string): boolean {
    return !this.hiddenTabs().includes(id as NavTabId);
  }

  toolVisible(id: string): boolean {
    return !this.hiddenTools().includes(id as ToolTabId);
  }

  clanVisible(id: ClanTabId): boolean {
    return !this.hiddenClan().includes(id);
  }

  setTab(id: NavTabId, visible: boolean): void {
    if (id === 'clan' && !this.canEditClan()) return;
    this.setVisibility('hiddenTabs', id, visible);
  }

  setTool(id: ToolTabId, visible: boolean): void {
    this.setVisibility('hiddenTools', id, visible);
  }

  setClan(id: ClanTabId, visible: boolean): void {
    if (!this.canEditClan()) return;
    this.setVisibility('hiddenClanTabs', id, visible);
  }

  restore(): void {
    this.cfg.update((c) => {
      const nav = structuredClone(DEFAULT_NAV);
      if (!this.canEditClan()) {
        if (c.nav?.hiddenTabs.includes('clan')) nav.hiddenTabs.push('clan');
        nav.hiddenClanTabs = c.nav?.hiddenClanTabs ?? nav.hiddenClanTabs;
      }
      return { ...c, nav };
    });
  }

  private setVisibility(key: keyof typeof DEFAULT_NAV, id: string, visible: boolean): void {
    this.cfg.update((c) => {
      const nav = c.nav ?? DEFAULT_NAV;
      return { ...c, nav: { ...nav, [key]: this.toggle(nav[key] ?? [], id, visible) } };
    });
  }

  private differs(current: string[], defaults: string[]): boolean {
    return current.length !== defaults.length || current.some((id) => !defaults.includes(id));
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
