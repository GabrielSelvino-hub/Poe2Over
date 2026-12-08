import { Injectable, signal } from '@angular/core';
import { bridge } from './bridge';
import type { AppConfig, SavedString } from './models';
import { osLang, seedName, translateDefaults, vendorCategory } from './default-names';

const SEED_STRINGS: SavedString[] = [
  { id: 'seed-ms', name: 'Botas com velocidade de movimento', category: 'Vendedor', variants: ['"movement speed"'] },
  { id: 'seed-res', name: 'Resistências elementais', category: 'Vendedor', variants: ['"to (fire|cold|lightning) res"', '"all elemental res"'] },
  { id: 'seed-life', name: 'Vida máxima', category: 'Vendedor', variants: ['"to maximum life"'] },
  { id: 'seed-lvl', name: '+ nível de gemas', category: 'Vendedor', variants: ['"level of all"'] },
];

/** Config format version; goes up when a default changes and needs migration. */
const CONFIG_VERSION = 18;

/** Default "App text size" (Settings › Appearance). */
export const APP_SCALE_DEFAULT = 1;

export const DEFAULT_CONFIG: AppConfig = {
  version: CONFIG_VERSION,
  log: { file: null, character: '' },
  guide: { showOptionals: true, autoAdvance: true },
  timer: { enabled: true, autoStart: true },
  hud: { enabled: true, locked: true, onlyWithGame: true, opacity: 0.94, showTimers: true, hideOutsideCampaign: true, scale: 1, sizes: { hud: 1, alarm: 1, note: 1, price: 1, compare: 1, layouts: 1, gems: 1, tree: 1, stash: 1, runes: 1 }, layout: 'panel' },
  hotkeys: { prev: '', next: '', pause: '', toggleHud: '', omnikey: 'Capslock', hideout: 'F5', macroMenu: 'F3', regexMenu: 'F6', priceCheck: 'Ctrl+D', priceLocked: 'Ctrl+Alt+D', pobCompare: 'Ctrl+Shift+C', zoneLayouts: 'Alt+L', passiveTree: 'Alt+T', stashPrices: 'F7', runeshape: 'Alt+R', gemSetPrev: 'Q', gemSetNext: 'E', treePrev: 'Q', treeNext: 'E', treeZoomIn: '=', treeZoomOut: '-', treeUp: 'Up', treeDown: 'Down', treeLeft: 'Left', treeRight: 'Right' },
  layouts: { enabled: true, pos: null, pinned: false },
  // New sections and keys need no migration: merge() fills them in on old configs.
  // --- slot: anoints ---
  anoints: { stock: {}, reforge: false, sortDesc: false },

  // --- slot: gems ---
  gems: { enabled: true, pos: null, pinned: false },

  // --- slot: tree ---
  tree: { enabled: true, pos: null, scale: 1, opacity: 0.8, follow: true, pinned: false },

  // --- slot: stash ---
  stash: { enabled: true, tab: 'currency1', min: 1, offsetX: 0, offsetY: 0, folders: {} },

  // --- slot: runes ---
  runes: { enabled: true, pos: null, pinned: false },

  price: { enabled: true, league: '', statRange: 10, exact: true, listing: 'securable', coreCurrency: 'exalted', showSeller: false, accountName: '', defaultAll: true },
  // Optional: off until the player adds a Path of Building build.
  pob: { enabled: false, pobPath: '', activeProfileId: '', profiles: [], overlayPosition: 'cursor' },
  macros: {
    items: [
      { id: 'm-hideout', label: 'Hideout', command: '/hideout' },
      { id: 'm-exit', label: 'Sair para a seleção', command: '/exit' },
      { id: 'm-dnd', label: 'Não perturbe', command: '/dnd' },
      { id: 'm-afk', label: 'AFK', command: '/afk' },
      { id: 'm-played', label: 'Tempo jogado', command: '/played' },
      { id: 'm-deaths', label: 'Mortes', command: '/deaths' },
    ],
  },
  itemInfo: { enabled: false, omnikey: true },
  updates: { autoCheck: true },
  ui: { lang: 'pt-BR', gameNames: 'en', appScale: APP_SCALE_DEFAULT },
  window: { escMenu: true, startMinimized: false, disableGpu: false },
  obs: { enabled: false, port: 47631, key: '' },
  mapInfo: { enabled: true, ranks: {}, hidden: {}, profile: 'Padrão', profiles: {}, interest: { 'p-quantity': 3, 'p-rarity': 2, 'p-monsterRarity': 2 }, mins: {}, farmProfile: 'Currency', farmProfiles: {} },
  regex: { saved: [], seeded: false, quick: { onlyFavorites: true, closeAfter: true, remember: true } },
  // --- Olho O Poe Aee! ---
  // Hidden menus (Settings › Navigation). Only hides entries: no data, process, HUD or hotkey is touched.
  nav: { hiddenTabs: ['guides', 'builds', 'ranking'], hiddenTools: ['craft', 'profit'], hiddenClanTabs: ['compare', 'stash', 'loans', 'inspect'] },
  social: { apiUrl: 'https://poe2over-backend.vercel.app', autoSync: true, activeClanId: '', displayName: '' },
};

function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object' || Array.isArray(base)) return (over as T) ?? base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) ? merge(b, v) : v;
  }
  return out as T;
}

/** General overlay size allowed in Settings (1 = default for the screen resolution). */
export const OVERLAY_SCALE_MIN = 0.6;
export const OVERLAY_SCALE_MAX = 2;

/** One overlay's own size allowed in Settings › Overlays (same limits as main/src/windowing/zoom.cjs). */
export const OVERLAY_SIZE_MIN = 0.6;
export const OVERLAY_SIZE_MAX = 2;

function clampOverlaySize(v: number): number {
  return Math.max(OVERLAY_SIZE_MIN, Math.min(OVERLAY_SIZE_MAX, v));
}

export function clampOverlayScale(v: number): number {
  return Math.max(OVERLAY_SCALE_MIN, Math.min(OVERLAY_SCALE_MAX, Number.isFinite(v) && v > 0 ? v : 1));
}

/**
 * Defaults completed with what was saved. The farm stars are the player's own list: the saved one replaces the default,
 * otherwise a star the profile does not have would come back from the default.
 */
function withDefaults(stored: unknown): AppConfig {
  let cfg = merge(structuredClone(DEFAULT_CONFIG), stored ?? {});
  const interest = (stored as Partial<AppConfig> | null | undefined)?.mapInfo?.interest;
  if (interest) cfg = { ...cfg, mapInfo: { ...cfg.mapInfo, interest: { ...interest } } };
  // Olho O Poe Aee!: profiles saved before 0.7.1 used `nav.hiddenClan` for the Clan sub-tabs.
  const nav = (stored as Partial<AppConfig> | null | undefined)?.nav as (AppConfig['nav'] & { hiddenClan?: string[] }) | undefined;
  if (nav && Array.isArray(nav.hiddenClan) && cfg.nav) {
    const { hiddenClan, ...rest } = cfg.nav as NonNullable<AppConfig['nav']> & { hiddenClan?: string[] };
    cfg = { ...cfg, nav: { ...rest, hiddenClanTabs: nav.hiddenClanTabs ?? hiddenClan } };
  }
  return cfg;
}

/**
 * Olho O Poe Aee! 0.7.x saved its own config versions 9 and 10 on top of the Guia do Exilado version 8 (they only set
 * the Clan defaults). Those numbers now belong to the Guia do Exilado migrations, so such a config goes back to 8 and
 * gets every migration it never had. A fork config is recognized by its `social` section.
 */
function forkBaseVersion(stored: unknown, cfg: AppConfig): AppConfig {
  const s = stored as Partial<AppConfig> | null | undefined;
  const v = s?.version ?? 1;
  return s?.social && (v === 9 || v === 10) ? { ...cfg, version: 8 } : cfg;
}

@Injectable({ providedIn: 'root' })
export class ConfigService {
  readonly config = signal<AppConfig>(structuredClone(DEFAULT_CONFIG));
  readonly loaded = signal(false);

  async load(): Promise<void> {
    const stored = await bridge.config.get();
    let cfg = forkBaseVersion(stored, withDefaults(stored));
    // Olho O Poe Aee! 0.7.x at version 10 already got "all mods checked" once (the player's later choice stays).
    const forkHadDefaultAll = !!(stored as Partial<AppConfig> | null)?.social && stored?.version === 10;
    if (!stored?.ui?.lang) {
      // 1st launch (or old config without a language): follows the Windows language; whoever already used the app in Portuguese stays in Portuguese.
      const first = !stored || Object.keys(stored).length === 0;
      cfg = { ...cfg, ui: { ...cfg.ui, lang: first ? osLang() : 'pt-BR' } };
      cfg = translateDefaults(cfg, cfg.ui.lang);
    }
    if ((cfg.version ?? 1) < 2) {
      // v2: omnikey is now on by default, on CapsLock (Exile-UI default).
      cfg = { ...cfg, version: 2, hotkeys: { ...cfg.hotkeys, omnikey: cfg.hotkeys.omnikey || 'Capslock' }, itemInfo: { ...cfg.itemInfo, omnikey: true } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 3) {
      // v3: the "English + Portuguese" option was removed; it becomes English only (as in the game client).
      const gn = (cfg.ui?.gameNames as string) === 'pt' ? 'pt' : 'en';
      cfg = { ...cfg, version: 3, ui: { ...cfg.ui, gameNames: gn } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 4) {
      // v4: default hotkeys F5 (hideout) and F3 (macro menu), without erasing what the player already chose.
      cfg = { ...cfg, version: 4, hotkeys: { ...cfg.hotkeys, hideout: cfg.hotkeys.hideout || 'F5', macroMenu: cfg.hotkeys.macroMenu || 'F3' } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 5) {
      // v5: farm interest per mod; starts with the "Currency" template (quantity, rarity, pack size).
      cfg = { ...cfg, version: 5, mapInfo: { ...cfg.mapInfo, interest: { '001': 2, '002': 2, '005': 2 }, farmProfile: 'Currency' } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 6) {
      // v6: rarity, quantity, pack size and waystones are waystone properties (current game version),
      // not mods. Stars on the old mods move to the properties; a minimum without a star gets 1.
      const move: Record<string, string> = { '002': 'p-rarity', '001': 'p-quantity', '005': 'p-pack', '202': 'p-waystones' };
      const fix = (interest: Record<string, number> = {}, mins: Record<string, number> = {}) => {
        const out = { ...interest };
        for (const [from, to] of Object.entries(move)) if (out[from] && !out[to]) out[to] = out[from];
        for (const [k, v] of Object.entries(mins)) if (v > 0 && !out['p-' + k]) out['p-' + k] = 1;
        return out;
      };
      const mi = cfg.mapInfo;
      const farmProfiles = Object.fromEntries(Object.entries(mi.farmProfiles ?? {}).map(([n, p]) => [n, { ...p, interest: fix(p.interest, p.mins) }]));
      cfg = { ...cfg, version: 6, mapInfo: { ...mi, interest: fix(mi.interest, mi.mins), farmProfiles } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 7) {
      // v7: interest now has 3 stars (before: 1 = nice to have, 2 = priority) → 2 and 3 stars.
      const up = (r: Record<string, number> = {}) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v > 0 ? Math.min(3, v + 1) : v]));
      const mi = cfg.mapInfo;
      const farmProfiles = Object.fromEntries(Object.entries(mi.farmProfiles ?? {}).map(([n, p]) => [n, { ...p, interest: up(p.interest) }]));
      cfg = { ...cfg, version: 7, mapInfo: { ...mi, interest: up(mi.interest), farmProfiles } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 8) {
      // v8: overlay size 100% is now what used to be 80% (the current look stays the same: old scale ÷ 0.8).
      const old = cfg.hud?.scale ?? 1;
      const scale = Math.max(0.6, Math.min(1.6, Math.round((old / 0.8) * 20) / 20));
      cfg = { ...cfg, version: 8, hud: { ...cfg.hud, scale } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 9) {
      // v9: 100% is again what used to be 80%. Untouched sizes (100%) take the new, smaller default;
      // sizes the player adjusted keep the same look (old scale ÷ 0.8).
      const old = cfg.hud?.scale ?? 1;
      const scale = old === 1 ? 1 : clampOverlayScale(Math.round((old / 0.8) * 20) / 20);
      cfg = { ...cfg, version: 9, hud: { ...cfg.hud, scale } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 10) {
      // v10: the app is more compact and the default text size is 100% (was 110%). Untouched sizes take the new default.
      const appScale = cfg.ui.appScale === undefined || cfg.ui.appScale === 1.1 ? APP_SCALE_DEFAULT : cfg.ui.appScale;
      cfg = { ...cfg, version: 10, ui: { ...cfg.ui, appScale } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 11) {
      // v11: PoB2 comparison hotkey, without taking a key the player already uses for something else.
      // Never Shift+letter alone: it would swallow that capital letter while typing in the game chat.
      const used = new Set(
        Object.entries(cfg.hotkeys)
          .filter(([k]) => k !== 'pobCompare')
          .map(([, v]) => String(v || '').trim().toLowerCase())
          .filter(Boolean),
      );
      const pobCompare = ['Ctrl+Shift+C', 'Ctrl+Alt+C'].find((k) => !used.has(k.toLowerCase())) ?? '';
      cfg = { ...cfg, version: 11, hotkeys: { ...cfg.hotkeys, pobCompare } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 12) {
      // v12: overlay size 100% is now what used to be 90%. Untouched sizes (100%) take the new, smaller default;
      // sizes the player adjusted keep the same look (old scale ÷ 0.9).
      const old = cfg.hud?.scale ?? 1;
      const scale = old === 1 ? 1 : clampOverlayScale(Math.round((old / 0.9) * 20) / 20);
      cfg = { ...cfg, version: 12, hud: { ...cfg.hud, scale } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 13) {
      // v13: stash prices key is F7 (was Alt+S: PoE2 reads keys through raw input, so the held S walked the character).
      // Only the old default changes; any other key the player chose stays. F7 already taken by another key: F8.
      const used = new Set(
        Object.entries(cfg.hotkeys)
          .filter(([k]) => k !== 'stashPrices')
          .map(([, v]) => String(v || '').trim().toLowerCase()),
      );
      const free = ['F7', 'F8'].find((k) => !used.has(k.toLowerCase())) ?? 'Alt+S';
      const stashPrices = cfg.hotkeys.stashPrices === 'Alt+S' ? free : cfg.hotkeys.stashPrices;
      cfg = { ...cfg, version: 13, hotkeys: { ...cfg.hotkeys, stashPrices } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 14) {
      // v14: stash prices are fixed over the slots again (test builds let the strip drag the tags up to 120 px and pin
      // them). The tags go back to their place (fine offset 0/0) and the old pin flag is dropped.
      const stash: Record<string, unknown> = { ...cfg.stash, offsetX: 0, offsetY: 0 };
      delete stash['pinned'];
      cfg = { ...cfg, version: 14, stash: stash as AppConfig['stash'] };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 15) {
      // v15: zone layouts, gems and runes lost the 0.9 card zoom (their text now matches the price window). Untouched
      // sizes (100%) take the new, larger default; sizes the player adjusted keep the same look (old size × 0.9).
      const sizes: Record<string, number> = { ...(cfg.hud?.sizes ?? {}) };
      for (const k of ['layouts', 'gems', 'runes']) {
        const old = Number(sizes[k]);
        if (Number.isFinite(old) && old > 0 && old !== 1) sizes[k] = clampOverlaySize(Math.round(old * 0.9 * 20) / 20);
      }
      cfg = { ...cfg, version: 15, hud: { ...cfg.hud, sizes: sizes as AppConfig['hud']['sizes'] } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 16) {
      // v16: every overlay's 100% is now the old 110% (main/src/windowing/zoom.cjs BASE_SCALE). Untouched sizes take the
      // new, larger default; a size the player adjusted keeps its look (÷ 1.1): the general size if it was changed,
      // otherwise each overlay's own size that was changed (never both, or the look would shrink twice).
      const rescale = (v: number) => Math.round((v / 1.1) * 20) / 20;
      const oldScale = Number(cfg.hud?.scale ?? 1);
      const sizes: Record<string, number> = { ...(cfg.hud?.sizes ?? {}) };
      let scale = Number.isFinite(oldScale) && oldScale > 0 ? oldScale : 1;
      if (scale !== 1) scale = clampOverlayScale(rescale(scale));
      else {
        for (const [k, old] of Object.entries(sizes)) {
          const n = Number(old);
          if (Number.isFinite(n) && n > 0 && n !== 1) sizes[k] = clampOverlaySize(rescale(n));
        }
      }
      cfg = { ...cfg, version: 16, hud: { ...cfg.hud, scale, sizes: sizes as AppConfig['hud']['sizes'] } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 17) {
      // v17: Olho O Poe Aee! defaults, applied once: no update check against the Guia do Exilado releases (they would
      // replace this version) and the price check starts with every mod checked. Later choices are kept.
      const price = forkHadDefaultAll ? cfg.price : { ...cfg.price, defaultAll: true };
      cfg = { ...cfg, version: 17, price, updates: { ...cfg.updates, autoCheck: false } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 18) {
      // v18: updates now come from the Olho O Poe Aee! releases (main/src/app/updater.cjs), so the check is on again.
      cfg = { ...cfg, version: 18, updates: { ...cfg.updates, autoCheck: true } };
      await bridge.config.set(cfg);
    }
    if (!cfg.regex.seeded) {
      const lg = cfg.ui.lang;
      const seeds = SEED_STRINGS.map((x) => ({ ...x, name: seedName(x.id, lg, x.name), category: vendorCategory(lg) }));
      cfg = { ...cfg, regex: { ...cfg.regex, saved: [...seeds, ...cfg.regex.saved], seeded: true } };
      await bridge.config.set(cfg);
    }
    // Saves the new defaults (e.g. macros) so the main process sees them too.
    if (JSON.stringify(stored ?? {}) !== JSON.stringify(cfg)) await bridge.config.set(cfg);
    this.config.set(cfg);
    this.loaded.set(true);
    // Changes made by the main process (e.g. show/hide HUD hotkey).
    bridge.config.onChanged((c) => this.config.set(withDefaults(c)));
  }

  update(fn: (c: AppConfig) => AppConfig): void {
    const prev = this.config();
    let next = fn(structuredClone(prev));
    if (next.ui?.lang && next.ui.lang !== prev.ui?.lang) next = translateDefaults(next, next.ui.lang);
    this.config.set(next);
    void bridge.config.set(next);
  }

  patch<K extends Exclude<keyof AppConfig, 'version'>>(section: K, values: Partial<AppConfig[K]>): void {
    this.update((c) => ({ ...c, [section]: { ...c[section], ...values } }));
  }
}
