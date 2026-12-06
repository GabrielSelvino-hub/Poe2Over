// Pure logic of the runeshape rewards panel (#/runes): reward rows with their poe.ninja price, the search, the quick
// "3x Name" input and the comparison of the rewards the player picked. No Angular here: tested by `npm run test:runes`.
import { plainText } from '../background/plain-text';

/** A reward a runeshape combination can give (renderer/public/data/runeshape-rewards.json). */
export interface RewardDef {
  name: string;
  /** poe.ninja exchange category: Runes, Currency, UncutGems, Expedition. */
  cat: string;
  /** Stack sizes seen in the combinations ("3x ..."). */
  qty: number[];
}

/** One priced line of poe.ninja (value in Divine). */
export interface PriceLine {
  name: string;
  cat: string;
  div: number;
  image: string;
}

export interface RewardRow {
  name: string;
  cat: string;
  qty: number[];
  /** Unit price in Divine, or null when poe.ninja has no price for it in this league. */
  div: number | null;
  image: string;
  /** In the runeshape reward list (false = another item of the same poe.ninja categories, shown only in searches). */
  known: boolean;
}

export interface Pick {
  name: string;
  qty: number;
}

export interface PickTotal extends Pick {
  row: RewardRow | null;
  /** Unit and total prices in Divine (null without a price). */
  unit: number | null;
  total: number | null;
}

export const MAX_QTY = 999;
/** The in-game window lists a handful of rewards; more than this is never needed. */
export const MAX_PICKS = 8;

/** Whole quantity between 1 and MAX_QTY (anything else becomes 1). */
export function clampQty(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 1 ? Math.min(v, MAX_QTY) : 1;
}

/**
 * Quick input typed by the player, as the game writes it: "3x Greater Orb of Augmentation", "3 x aug", "x3 aug",
 * "aug x3" or just "aug" (quantity 1). Returns the quantity and the text to search.
 */
export function parseQuick(input: string): { qty: number; text: string } {
  const s = String(input ?? '').trim().replace(/\s+/g, ' ');
  const lead = /^(\d{1,3})\s*[x×*]?\s+(.*)$/i.exec(s) ?? /^(\d{1,3})[x×*](.*)$/i.exec(s) ?? /^[x×*]\s*(\d{1,3})\s+(.*)$/i.exec(s);
  if (lead) return { qty: clampQty(lead[1]), text: lead[2].trim() };
  const tail = /^(.*?)\s+[x×*]\s*(\d{1,3})$/i.exec(s);
  if (tail) return { qty: clampQty(tail[2]), text: tail[1].trim() };
  return { qty: 1, text: s };
}

const key = (cat: string, name: string): string => `${cat}\n${name.toLowerCase()}`;

/**
 * Rows of the panel: every known reward (with its price when poe.ninja has one) and, after them, the other priced
 * items of the same categories (known: false), so a reward missing from the list can still be found by the search.
 */
export function buildRows(defs: readonly RewardDef[], lines: readonly PriceLine[]): RewardRow[] {
  const priced = new Map<string, PriceLine>();
  for (const l of lines) if (Number.isFinite(l.div) && l.div > 0) priced.set(key(l.cat, l.name), l);
  const seen = new Set<string>();
  const rows: RewardRow[] = [];
  for (const d of defs) {
    const k = key(d.cat, d.name);
    if (seen.has(k)) continue;
    seen.add(k);
    const p = priced.get(k);
    rows.push({ name: d.name, cat: d.cat, qty: [...d.qty], div: p ? p.div : null, image: p?.image ?? '', known: true });
  }
  const cats = new Set(defs.map((d) => d.cat));
  for (const [k, p] of priced) {
    if (seen.has(k) || !cats.has(p.cat)) continue;
    seen.add(k);
    rows.push({ name: p.name, cat: p.cat, qty: [1], div: p.div, image: p.image, known: false });
  }
  return rows;
}

/** Every word of the search is in the English name or in the name in the game language (no case, no accents). */
export function matches(row: RewardRow, query: string, gameName: (en: string) => string = (en) => en): boolean {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = plainText(row.name + '\n' + gameName(row.name));
  return words.every((w) => hay.includes(w));
}

/**
 * What the list shows: without a search, only the known rewards; with one, every row that matches (known ones first).
 * Sorted by unit price, most expensive first; rows without a price go last, by name.
 */
export function visibleRows(rows: readonly RewardRow[], query: string, gameName?: (en: string) => string): RewardRow[] {
  const text = parseQuick(query).text;
  const list = text ? rows.filter((r) => matches(r, text, gameName)) : rows.filter((r) => r.known);
  return sortByUnit(list);
}

/**
 * Row that Enter adds from the quick input: the only match, the one whose whole name was typed, or the only known
 * reward among the matches. Anything else is ambiguous ("aug" = Orb, Greater or Perfect): null, the player clicks.
 */
export function quickMatch(rows: readonly RewardRow[], query: string, gameName: (en: string) => string = (en) => en): RewardRow | null {
  const text = parseQuick(query).text;
  if (!text) return null;
  const list = visibleRows(rows, query, gameName);
  if (list.length === 1) return list[0];
  const typed = plainText(text);
  const exact = list.find((r) => plainText(r.name) === typed || plainText(gameName(r.name)) === typed);
  if (exact) return exact;
  const known = list.filter((r) => r.known);
  return known.length === 1 ? known[0] : null;
}

export function sortByUnit(rows: readonly RewardRow[]): RewardRow[] {
  return [...rows].sort((a, b) => {
    if (a.div !== null && b.div !== null) return b.div - a.div || a.name.localeCompare(b.name);
    if (a.div !== null) return -1;
    if (b.div !== null) return 1;
    if (a.known !== b.known) return a.known ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/** Adds a reward to the comparison (already there: only its quantity changes). Oldest picks drop past MAX_PICKS. */
export function addPick(picks: readonly Pick[], name: string, qty: number): Pick[] {
  const q = clampQty(qty);
  if (picks.some((p) => p.name === name)) return picks.map((p) => (p.name === name ? { name, qty: q } : p));
  return [...picks, { name, qty: q }].slice(-MAX_PICKS);
}

export function setPickQty(picks: readonly Pick[], name: string, qty: number): Pick[] {
  return picks.map((p) => (p.name === name ? { name, qty: clampQty(qty) } : p));
}

export function removePick(picks: readonly Pick[], name: string): Pick[] {
  return picks.filter((p) => p.name !== name);
}

/** Unit and total price of each picked reward (known rows win over other items with the same name). */
export function pickTotals(picks: readonly Pick[], rows: readonly RewardRow[]): PickTotal[] {
  const byName = new Map<string, RewardRow>();
  for (const r of rows) if (!byName.has(r.name) || (r.known && !byName.get(r.name)!.known)) byName.set(r.name, r);
  return picks.map((p) => {
    const row = byName.get(p.name) ?? null;
    const unit = row?.div ?? null;
    return { ...p, row, unit, total: unit === null ? null : unit * p.qty };
  });
}

/** Name of the most valuable pick (by total), or null when none has a price. */
export function bestPick(totals: readonly PickTotal[]): string | null {
  let best: PickTotal | null = null;
  for (const t of totals) if (t.total !== null && (best === null || t.total > best.total!)) best = t;
  return best ? best.name : null;
}

/**
 * Divine → the player's core currency. `rates` are poe.ninja's (units of each currency per Divine).
 * Unknown rate: null (the panel then shows the price in Divine).
 */
export function toCore(div: number | null, rates: Readonly<Record<string, number>>, core: string): number | null {
  if (div === null || !Number.isFinite(div)) return null;
  if (core === 'divine') return div;
  const rate = rates[core];
  return Number.isFinite(rate) && rate > 0 ? div * rate : null;
}

/** Short price text: two significant digits under 0.01, one decimal under 100, whole numbers above. */
export function formatAmount(n: number, locale: string): string {
  if (n > 0 && n < 0.01) return n.toLocaleString(locale, { maximumSignificantDigits: 2 });
  const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
  return r.toLocaleString(locale);
}
