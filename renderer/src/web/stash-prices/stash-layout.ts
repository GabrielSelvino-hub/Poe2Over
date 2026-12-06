// Pure logic of the stash prices overlay (#/stash-prices): where each slot of a special stash tab sits on the game
// window and how its price is written. No Angular, no DOM: checked by scripts/test-stash-layout.mjs (npm run test:stash).
//
// Port of Exile-UI's Init_stash() (modules/stash-ninja.ahk, MIT): slots are written in a 1440p reference and scaled by
// the game window's inside height, rounding down like Exile-UI; a slot with no x/y continues the row (previous x plus
// one box plus the gap, or the previous y). A tab inside a stash folder sits 47 reference pixels lower.

/** One slot as in renderer/public/data/stash-tabs.json (1440p units; x/y null = continue the row). */
export interface StashSlotDef {
  x: number | null;
  y: number | null;
  w: number;
  h: number;
  /** English game name (Exile-UI spelling, lowercase). */
  name: string;
  /** poe.ninja exchange id. */
  ninjaId: string;
}

/** The game's own sub-tab button (rune tab: runes1, runes2, soulcores, idols). */
export interface StashButtonDef {
  x: number | null;
  y: number | null;
  tab: string;
}

export interface StashTabDef {
  /** Box size = floor(client height / box). */
  box: number;
  /** Gap between boxes = round(client height * gap[0] / gap[1]). */
  gap: [number, number];
  /** poe.ninja types the tab's items are priced from. */
  types: string[];
  buttons: StashButtonDef[];
  slots: StashSlotDef[];
}

export interface StashTabsData {
  ref: number;
  folder: number;
  /** Sub-tab button size = round(client height / buttonBox). */
  buttonBox: number;
  tabs: Record<string, StashTabDef>;
}

/** Slot placed on the game window, in physical pixels from the window's inside top left corner. */
export interface PlacedSlot {
  name: string;
  ninjaId: string;
  x: number;
  y: number;
  size: number;
}

export interface PlacedButton {
  tab: string;
  x: number;
  y: number;
  size: number;
}

export interface LayoutOptions {
  /** The tab sits inside a stash folder (the game moves it down). */
  inFolder?: boolean;
  /** Fine adjustment chosen by the player, in physical pixels. */
  offsetX?: number;
  offsetY?: number;
}

const REF = 1440;
const FOLDER = 47;

/** Box size in physical pixels for a client height (AHK `h // n`). */
export function boxSize(clientH: number, tab: Pick<StashTabDef, 'box'>): number {
  return Math.floor(clientH / tab.box);
}

/** Gap between boxes in physical pixels (AHK `Round(h * a / b)`). */
export function gapSize(clientH: number, tab: Pick<StashTabDef, 'gap'>): number {
  const [a, b] = tab.gap;
  return Math.round((clientH * a) / b);
}

/** x of a reference coordinate: Exile-UI formats the ratio to 10 decimals before multiplying. */
export function scaleX(x: number, clientH: number, ref = REF): number {
  return Math.floor(Number((x / ref).toFixed(10)) * clientH);
}

/** y of a reference coordinate (with the folder offset already added by the caller). */
export function scaleY(y: number, clientH: number, ref = REF): number {
  return Math.floor((y / ref) * clientH);
}

interface Cursor {
  x: number;
  y: number;
}

/** One step of Exile-UI's row walk: absolute coordinate when given, otherwise continue from the previous one. */
function step(def: { x: number | null; y: number | null }, prev: Cursor, clientH: number, advance: number, folder: number): Cursor {
  const x = def.x ? scaleX(def.x, clientH) : prev.x + advance;
  const y = def.y ? scaleY(def.y + folder, clientH) : prev.y;
  return { x, y };
}

/**
 * Every slot of a tab on a game window of height `clientH` (physical pixels). When the same name shows up twice,
 * the last one wins (Exile-UI keeps them in a table by name).
 */
export function layoutTab(tab: StashTabDef, clientH: number, opts: LayoutOptions = {}): { slots: PlacedSlot[]; buttons: PlacedButton[] } {
  const h = Math.max(1, Math.round(clientH));
  const box = boxSize(h, tab);
  const gap = gapSize(h, tab);
  const folder = opts.inFolder ? FOLDER : 0;
  const ox = Math.round(opts.offsetX ?? 0);
  const oy = Math.round(opts.offsetY ?? 0);
  const buttonSize = Math.round(h / 20);
  // Exile-UI walks the buttons and the items in one list: the cursor is shared.
  let cur: Cursor = { x: 0, y: 0 };
  const buttons: PlacedButton[] = [];
  for (const b of tab.buttons ?? []) {
    cur = step(b, cur, h, box + gap, folder);
    buttons.push({ tab: b.tab, x: cur.x + ox, y: cur.y + oy, size: buttonSize });
  }
  const byName = new Map<string, PlacedSlot>();
  for (const s of tab.slots ?? []) {
    cur = step(s, cur, h, box + gap, folder);
    byName.delete(s.name);
    byName.set(s.name, { name: s.name, ninjaId: s.ninjaId, x: cur.x + ox, y: cur.y + oy, size: box });
  }
  return { slots: [...byName.values()], buttons };
}

/* ---------- prices ---------- */

export type CoreCurrency = 'exalted' | 'chaos';

/** Value in the core currency (exalted or chaos) of a price in Divine; null when the rate is unknown. */
export function inCore(div: number, rates: Record<string, number>, core: CoreCurrency): number | null {
  const per = rates[core];
  return per && Number.isFinite(per) ? div * per : null;
}

/** Same rule as the price check: from 0.8 Divine up in Divine, below that in the core currency. */
export const DIVINE_FROM = 0.8;

export interface PriceText {
  n: string;
  unit: 'div' | 'ex' | 'c';
}

/** Rounds like the price check: whole from 100, one decimal from 10, two below. */
export function roundPrice(n: number): number {
  return n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
}

/** Below this the two decimals would round to 0: the price shows significant digits instead. */
const SMALL_PRICE = 0.01;

export function formatPrice(div: number, rates: Record<string, number>, core: CoreCurrency, locale: string): PriceText {
  const c = inCore(div, rates, core);
  const useDiv = div >= DIVINE_FROM || c === null;
  const v = useDiv ? div : c;
  // Large numbers short ("1,2k"): the tag is as wide as one stash box. Below the two decimals, significant digits
  // (like runes-logic formatAmount): a cheap item never reads "0".
  const n =
    v >= 10000
      ? `${roundPrice(v / 1000).toLocaleString(locale)}k`
      : v > 0 && v < SMALL_PRICE
        ? v.toLocaleString(locale, { maximumSignificantDigits: 2 })
        : roundPrice(v).toLocaleString(locale);
  return { n, unit: useDiv ? 'div' : core === 'exalted' ? 'ex' : 'c' };
}

/** Under the player's minimum (in the core currency) the tag is hidden. No known rate: compares in Divine. */
export function passesMin(div: number, rates: Record<string, number>, core: CoreCurrency, min: number): boolean {
  if (!(min > 0)) return div > 0;
  const c = inCore(div, rates, core);
  return (c ?? div) >= min;
}

/** How many of the most valuable tags are highlighted. */
export const BEST_COUNT = 3;

/** ninja ids of the most valuable slots (ties keep the stash order). */
export function bestIds(values: { id: string; div: number }[], count = BEST_COUNT): Set<string> {
  const sorted = values
    .map((v, i) => ({ ...v, i }))
    .filter((v) => v.div > 0)
    .sort((a, b) => b.div - a.div || a.i - b.i);
  return new Set(sorted.slice(0, count).map((v) => v.id));
}

/** Tabs the app knows, in the stash order (the data file's order). */
export function tabIds(data: StashTabsData | null): string[] {
  return data ? Object.keys(data.tabs) : [];
}

/** A saved tab that no longer exists (patch) falls back to the first one. */
export function validTab(data: StashTabsData | null, tab: string): string {
  const ids = tabIds(data);
  return ids.includes(tab) ? tab : (ids[0] ?? '');
}
