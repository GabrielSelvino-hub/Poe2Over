// Loot Filter tab: friendly names for the filter's categories, descriptions of the player's changes and the tier look.
import type { LootfilterIntent, LootfilterStyle, LootfilterTier, LootfilterView } from '../background/bridge';

/** Group shown in the side menu: several `$type` categories of the generated filter can share one. */
export interface FilterGroup {
  id: string;
  /** i18n key of the label (unknown categories use their own name in `text`). */
  label: string;
  text?: string;
  icon: string;
  tiers: LootfilterTier[];
}

/** Which group each known category of the generated filters goes to, with its icon. */
const GROUPS: Record<string, { group: string; icon: string }> = {
  currency: { group: 'currency', icon: 'coins' },
  gold: { group: 'gold', icon: 'bag' },
  uniques: { group: 'uniques', icon: 'star' },
  gems: { group: 'gems', icon: 'gem' },
  waystones: { group: 'waystones', icon: 'map' },
  waystone: { group: 'waystones', icon: 'map' },
  fragments: { group: 'fragments', icon: 'layers' },
  maplike: { group: 'mapitems', icon: 'compass' },
  miscmapitemsextra: { group: 'mapitems', icon: 'compass' },
  sockets: { group: 'sockets', icon: 'spark' },
  jewels: { group: 'jewels', icon: 'diamond' },
  relics: { group: 'relics', icon: 'library' },
  leveling: { group: 'leveling', icon: 'steps' },
  anyremaining: { group: 'leveling', icon: 'steps' },
  rr: { group: 'rares', icon: 'target' },
  rare: { group: 'rares', icon: 'target' },
  ut: { group: 'unid', icon: 'help' },
  exotic: { group: 'exotic', icon: 'gift' },
  chancing: { group: 'exotic', icon: 'gift' },
  exoticbases: { group: 'exoticbases', icon: 'helmet' },
  questlikeexception: { group: 'exoticbases', icon: 'helmet' },
  artifact: { group: 'exoticbases', icon: 'helmet' },
  exoticmods: { group: 'exoticmods', icon: 'flame' },
  decorators: { group: 'decorators', icon: 'edit' },
  endgame: { group: 'hiding', icon: 'minus' },
  special: { group: 'hiding', icon: 'minus' },
  lowstrictnessshowlayer: { group: 'hiding', icon: 'minus' },
  hidelayer: { group: 'hiding', icon: 'minus' },
  conditionalhide: { group: 'hiding', icon: 'minus' },
  xenotiering: { group: 'newleague', icon: 'bolt' },
  legacytemp: { group: 'newleague', icon: 'bolt' },
  verisium: { group: 'newleague', icon: 'bolt' },
};

/** Groups in a sensible order for a player (most used first); unknown ones go to the end, in file order. */
const ORDER = ['currency', 'gold', 'uniques', 'waystones', 'fragments', 'mapitems', 'gems', 'sockets', 'jewels', 'relics', 'leveling', 'rares', 'unid', 'exotic', 'exoticbases', 'exoticmods', 'decorators', 'hiding', 'newleague'];

const groupOf = (category: string) => GROUPS[category]?.group ?? category;

/** The side menu groups, built from the categories of the filter. */
export function buildGroups(view: LootfilterView): FilterGroup[] {
  const map = new Map<string, FilterGroup>();
  for (const cat of view.categories) {
    const known = GROUPS[cat.id];
    const id = groupOf(cat.id);
    const group = map.get(id) ?? (known ? { id, label: `lf.cat.${id}`, icon: known.icon, tiers: [] } : { id, label: '', text: cat.id, icon: 'list', tiers: [] });
    map.set(id, { ...group, tiers: [...group.tiers, ...cat.tiers] });
  }
  const rank = (id: string) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return [...map.values()].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Label key and name of the group a tier belongs to (first part of its `$type`). */
export function groupLabel(type: string): { key: string; text?: string } {
  const category = type.split('->')[0];
  return GROUPS[category] ? { key: `lf.cat.${groupOf(category)}` } : { key: '', text: category };
}

/** Same tier, as a stable string (track by, selection). */
export const tierId = (t: { type: string; tier: string }) => `${t.type}|${t.tier}`;

/** Readable name of a tier: the part of its `$type` after the category, then the tier itself. */
export function tierName(type: string, tier: string): string {
  const sub = type.split('->').slice(1).join(' › ');
  return sub ? `${sub} › ${tier}` : tier;
}

/** i18n key and parameters that describe a change of the player (the tier names are filled in by the caller). */
export function describeIntent(i: LootfilterIntent): { key: string; params: Record<string, string> } {
  switch (i.type) {
    case 'set-visibility':
      return { key: i.visibility === 'Hide' ? 'lf.chg.hide' : 'lf.chg.show', params: {} };
    case 'set-enabled':
      return { key: i.enabled ? 'lf.chg.on' : 'lf.chg.off', params: {} };
    case 'move-base':
      return { key: 'lf.chg.move', params: { base: i.base, from: i.from } };
    case 'remove-base':
      return { key: 'lf.chg.remove', params: { base: i.base } };
    case 'add-base':
      return { key: 'lf.chg.add', params: { base: i.base } };
    case 'set-threshold':
      return { key: 'lf.chg.threshold', params: { cond: i.condition, op: i.operator, value: String(i.value) } };
    case 'set-action':
      return { key: 'lf.chg.look', params: {} };
  }
}

const rgba = (c: number[] | undefined, fallback: string) =>
  c && c.length >= 3 ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c.length > 3 ? (c[3] / 255).toFixed(2) : 1})` : fallback;

/** Colors of the tier label as the game draws it (text, background, border). */
export function lookOf(style: LootfilterStyle): Record<string, string> {
  return {
    color: rgba(style.text, '#c8c8c8'),
    background: rgba(style.background, 'rgba(0, 0, 0, 0.7)'),
    'border-color': rgba(style.border, 'transparent'),
  };
}

/** Text size class for the game font size (the game goes from 18 to 45); the app only uses its own text sizes. */
export function sizeClass(style: LootfilterStyle): string {
  const s = style.fontSize ?? 32;
  if (s <= 24) return 'fs-xs';
  if (s <= 32) return 'fs-sm';
  if (s <= 38) return 'fs-md';
  if (s <= 42) return 'fs-lg';
  return 'fs-xl';
}

/** Colors the game uses for minimap icons and light beams. */
export const GAME_COLORS: Record<string, string> = {
  Red: '#ff4a3d',
  Green: '#55d66b',
  Blue: '#4f8dff',
  Brown: '#a8743f',
  White: '#f2f2f2',
  Yellow: '#ffd84a',
  Cyan: '#45e0e6',
  Grey: '#9a9a9a',
  Orange: '#ff9a3c',
  Pink: '#ff6fb5',
  Purple: '#b26bff',
};

/** Glyph for each minimap icon shape. */
export const MINIMAP_SHAPES: Record<string, string> = {
  Circle: '●',
  Diamond: '◆',
  Hexagon: '⬢',
  Square: '■',
  Star: '★',
  Triangle: '▲',
  Cross: '✚',
  Moon: '☾',
  Raindrop: '⬮',
  Kite: '⬥',
  Pentagon: '⬟',
  UpsideDownHouse: '⯆',
};
