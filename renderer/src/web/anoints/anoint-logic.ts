/*
 * Anoint finder logic (Tools › Anoints), pure and framework free so scripts/test-anoints.mjs can run it in Node.
 * Port of the Exile-UI Enchant Finder (modules/anoints.ahk, PoE2 paths): cost, what the stock pays for, reforging
 * three of an emotion into one of the next, and the keyword filters built from the stat words.
 */
import { plainText } from '../background/plain-text';

/** The 13 emotions used by anoints, cheapest to rarest (same order as Exile-UI and the PoB2 recipes). */
export const EMOTIONS: readonly string[] = ['Ire', 'Guilt', 'Greed', 'Paranoia', 'Envy', 'Disgust', 'Despair', 'Fear', 'Suffering', 'Isolation', 'Melancholy', 'Ferocity', 'Contempt'];

/** Full English item name of each emotion (game names and icons are looked up by it). */
export const EMOTION_ITEMS: Readonly<Record<string, string>> = {
  Ire: 'Diluted Liquid Ire',
  Guilt: 'Diluted Liquid Guilt',
  Greed: 'Diluted Liquid Greed',
  Paranoia: 'Liquid Paranoia',
  Envy: 'Liquid Envy',
  Disgust: 'Liquid Disgust',
  Despair: 'Liquid Despair',
  Fear: 'Concentrated Liquid Fear',
  Suffering: 'Concentrated Liquid Suffering',
  Isolation: 'Concentrated Liquid Isolation',
  Melancholy: 'Potent Liquid Melancholy',
  Ferocity: 'Potent Liquid Ferocity',
  Contempt: 'Potent Liquid Contempt',
};

/**
 * Reforging makes one emotion from three of the one before it. Exile-UI (PoE2) only does it for targets below
 * Melancholy (0-based index < 10), so the three Potent emotions are never made, and Ire, having nothing before it, neither.
 */
export const REFORGE_BELOW = 10;
/** Emotions needed to make one of the next. */
export const REFORGE_COST = 3;
/** Highest count accepted for one emotion (typed or read from a stack). */
export const MAX_COUNT = 99_999;
/** The game's search field takes at most this many characters. */
export const SEARCH_MAX = 250;

export interface AnointData {
  id: number;
  name: string;
  stats: string[];
  /** Three English emotion base names ('Ire', 'Despair'...). */
  recipe: string[];
}

export type Stock = Readonly<Record<string, number>>;

export interface Affordable {
  ok: boolean;
  /** How many reforges (3 → 1) the recipe needs from the current stock. */
  reforges: number;
}

export interface AnointResult {
  anoint: AnointData;
  cost: number;
  reforges: number;
}

export interface KeywordFilter {
  /** Every one of these must be in the stats. */
  must: readonly string[];
  /** At least one of these must be in the stats (ignored when empty). */
  any: readonly string[];
  /** None of these may be in the stats. */
  exclude: readonly string[];
}

export const EMPTY_FILTER: KeywordFilter = { must: [], any: [], exclude: [] };

export function emotionIndex(name: string): number {
  return EMOTIONS.indexOf(name);
}

/** Whole number between 0 and MAX_COUNT (anything else becomes 0). */
export function clampCount(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_COUNT, n)) : 0;
}

/** Stock with every emotion present and valid (missing or invalid = 0). */
export function normalizeStock(stock: Record<string, unknown> | null | undefined): Record<string, number> {
  return Object.fromEntries(EMOTIONS.map((e) => [e, clampCount(stock?.[e])]));
}

export function stockTotal(stock: Stock): number {
  return EMOTIONS.reduce((sum, e) => sum + clampCount(stock[e]), 0);
}

/** Exile-UI cost: each emotion weighs 3^(its place), so one rarer emotion always outweighs any cheaper recipe part. */
export function recipeCost(recipe: readonly string[]): number {
  return recipe.reduce((sum, e) => {
    const i = emotionIndex(e);
    return i < 0 ? Number.POSITIVE_INFINITY : sum + 3 ** i;
  }, 0);
}

/**
 * Whether the stock pays for the recipe, using each emotion once per use (Exile-UI Anoints_Check). With reforging on,
 * a missing emotion is made from three of the one before; when that one is short too, it is made from the one two
 * places before (never deeper), exactly as Exile-UI does.
 */
export function affordable(recipe: readonly string[], stock: Stock, reforge: boolean): Affordable {
  const left = EMOTIONS.map((e) => clampCount(stock[e]));
  const at = (i: number) => (i >= 0 ? left[i] : 0);
  let reforges = 0;
  for (const name of recipe) {
    const c = emotionIndex(name);
    if (c < 0) return { ok: false, reforges: 0 };
    if (reforge && !left[c] && c < REFORGE_BELOW) {
      let possible = true;
      while (at(c - 1) < REFORGE_COST) {
        if (at(c - 2) < REFORGE_COST) {
          possible = false;
          break;
        }
        left[c - 1] += 1;
        left[c - 2] -= REFORGE_COST;
        reforges++;
      }
      if (possible) {
        left[c] += 1;
        left[c - 1] -= REFORGE_COST;
        reforges++;
      }
    }
    if (!left[c]) return { ok: false, reforges: 0 };
    left[c] -= 1;
  }
  return { ok: true, reforges };
}

/** Notables the stock pays for, by cost (ties by name, like Exile-UI). */
export function affordableAnoints(anoints: readonly AnointData[], stock: Stock, reforge: boolean, descending: boolean): AnointResult[] {
  const out: AnointResult[] = [];
  for (const anoint of anoints) {
    const check = affordable(anoint.recipe, stock, reforge);
    if (check.ok) out.push({ anoint, cost: recipeCost(anoint.recipe), reforges: check.reforges });
  }
  return out.sort((a, b) => (descending ? b.cost - a.cost : a.cost - b.cost) || a.anoint.name.localeCompare(b.anoint.name));
}

/* ---------- Keywords (capitalized stat words, as Exile-UI's dictionary) ---------- */

/** Capitalized words of a stat line, without the punctuation around them. */
export function statWords(stat: string): string[] {
  return stat
    .split(/\s+/)
    .map((w) => w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''))
    .filter((w) => /^[A-Z]/.test(w));
}

const startsWithCi = (word: string, prefix: string) => word.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase();

function countIn(text: string, needle: string): number {
  let n = 0;
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) n++;
  return n;
}

/**
 * Keyword dictionary of all recipes: capitalized stat words, where a word that starts with another one is folded into
 * the shorter ("Minions" → "Minion", "Attacks" → "Attack"; words with a hyphen are kept), counted by how often they
 * appear in all stats (case sensitive). Exile-UI Anoints_Dictionary.
 */
export function buildDictionary(anoints: readonly AnointData[]): Map<string, number> {
  const words = new Set<string>();
  for (const a of anoints) for (const s of a.stats) for (const w of statWords(s)) words.add(w);
  const keys = new Set(words);
  for (const longer of words) {
    if (longer.includes('-')) continue;
    for (const shorter of words) if (shorter !== longer && startsWithCi(longer, shorter)) keys.delete(longer);
  }
  const dict = new Map<string, number>();
  for (const key of keys) {
    let count = 0;
    for (const a of anoints) for (const s of a.stats) count += countIn(s, key);
    dict.set(key, count);
  }
  return dict;
}

/** Dictionary key of a stat word (itself, or the shorter word it was folded into), or '' when it has none. */
export function keywordOf(word: string, dict: ReadonlyMap<string, number>): string {
  if (dict.has(word)) return word;
  for (const key of dict.keys()) if (startsWithCi(word, key)) return key;
  return '';
}

const hasWord = (stats: readonly string[], word: string) => stats.some((s) => s.includes(word));

/** Must / any / exclude keywords against the stats (case sensitive substring, as Exile-UI). */
export function matchesKeywords(stats: readonly string[], filter: KeywordFilter): boolean {
  if (!filter.must.every((w) => hasWord(stats, w))) return false;
  if (filter.any.length && !filter.any.some((w) => hasWord(stats, w))) return false;
  return !filter.exclude.some((w) => hasWord(stats, w));
}

/** Free text search over name and stats: every word typed must appear (case and accents ignored). */
export function matchesText(name: string, stats: readonly string[], query: string): boolean {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = plainText([name, ...stats].join('\n'));
  return words.every((w) => hay.includes(w));
}

export interface KeywordChip {
  word: string;
  count: number;
}

/**
 * Keyword chips for the notables on screen, most frequent first. Rare words (in 2 stats or fewer overall) only show once
 * some keyword is chosen. With a chosen "must" keyword, two-word groups next to it show too ("Critical" → "Critical Hit").
 * Words already chosen, or part of a chosen one, are left out.
 */
export function keywordChips(stats: readonly (readonly string[])[], dict: ReadonlyMap<string, number>, filter: KeywordFilter): KeywordChip[] {
  const chosen = [...filter.must, ...filter.any, ...filter.exclude];
  const anyChosen = chosen.length > 0;
  const counts = new Map<string, number>();
  const add = (w: string) => counts.set(w, (counts.get(w) ?? 0) + 1);
  for (const lines of stats) {
    for (const line of lines) {
      const words = statWords(line);
      for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const next = words[i + 1];
        const joined = next && line.includes(`${word} ${next}`);
        if (joined && (filter.must.includes(word) || filter.must.includes(next))) {
          add(`${word} ${next}`);
          i++;
          continue;
        }
        const key = keywordOf(word, dict);
        if (key && (anyChosen || (dict.get(key) ?? 0) > 2)) add(key);
      }
    }
  }
  return [...counts.entries()]
    .filter(([w]) => !chosen.some((c) => c.includes(w)))
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

/* ---------- Game search ---------- */

/**
 * Search pasted into the game for one notable: ^(Name)$ with regex characters escaped and spaces as '.', as Exile-UI
 * does (the game splits the search at spaces). Empty when it does not fit the game's field.
 */
export function anointSearch(name: string): string {
  const body = name
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '.');
  const text = body ? `^(${body})$` : '';
  return text.length <= SEARCH_MAX ? text : '';
}
