// Loot Filter tab: descriptions of the player's changes, tier names, the look of a tier in the game and item class icons.
import type { LootfilterIntent, LootfilterStyle } from '../background/bridge';

/** App icon for an item without a picture, from the item class of its tier. */
const CLASS_ICONS: [RegExp, string][] = [
  [/body armour/i, 'armour'],
  [/helmet/i, 'helmet'],
  [/glove/i, 'glove'],
  [/boot/i, 'boot'],
  [/buckler|shield/i, 'buckler'],
  [/foci|focus/i, 'focus'],
  [/quiver/i, 'quiver'],
  [/wand/i, 'wand'],
  [/sceptre/i, 'sceptre'],
  [/axe/i, 'axe'],
  [/mace/i, 'mace'],
  [/spear/i, 'spear'],
  [/claw/i, 'claw'],
  [/dagger/i, 'dagger'],
  [/flail/i, 'flail'],
  [/crossbow/i, 'crossbow'],
  [/bow/i, 'bow'],
  [/quarterstaff|quarterstaves/i, 'qstaff'],
  [/staff|staves/i, 'staff'],
  [/talisman/i, 'talisman'],
  [/trap/i, 'trap'],
  [/belt/i, 'belt'],
  [/jewel/i, 'diamond'],
  [/ring|amulet/i, 'gem'],
  [/gem/i, 'gem'],
  [/currency/i, 'coins'],
  [/waystone|map/i, 'map'],
  [/relic/i, 'library'],
  [/socket|rune/i, 'spark'],
  [/flask|charm/i, 'drop'],
];

export function classIcon(classes: readonly string[]): string {
  for (const c of classes) for (const [re, icon] of CLASS_ICONS) if (re.test(c)) return icon;
  return 'bag';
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
