/**
 * Pure logic of the gems overlay (gem setup and gemcutting, Exile-UI Leveltracker_PobGemLinks / PobGemCutting model):
 * finding the copied gem in the build's skill sets, the uncut gem type filter and the in-game search builder with the
 * game's 250-character limit. No Angular, no bridge: tested by scripts/test-gems.mjs.
 */

/** One gem of a socket group (PoB2 nameSpec is the English name). */
export interface GemLike {
  name: string;
  support: boolean;
  enabled: boolean;
  level: number | null;
}

export interface GroupLike {
  label: string;
  enabled: boolean;
  slot: string;
  /** Set for skills granted by an item or a passive (not socketed by the player). */
  source: string;
  gems: GemLike[];
}

export interface SetLike {
  id: number;
  title: string;
  active: boolean;
  groups: GroupLike[];
}

/** What the overlay needs from PoB2's Data/Gems.lua (pob2-data.cjs gemsInfo). */
export interface GemInfoLike {
  support: boolean;
  color: 'red' | 'green' | 'blue' | 'white';
  tags: string[];
}

export type GemType = 'skill' | 'support' | 'spirit';

/** Longest search the game's search field takes. */
export const SEARCH_LIMIT = 250;

const TIER = /\s+(?:I|II|III|IV|V)$/;

/** Name compared without case, accents of quotes or doubled spaces. */
export function normName(s: string): string {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** "Rapid Attacks II" -> "Rapid Attacks" (support tiers); other names stay as they are. */
export function stripTier(s: string): string {
  return String(s || '').replace(TIER, '');
}

/**
 * How well a build gem matches the copied gem (English names): 3 = same name, 2 = same gem in another tier
 * ("Nova Projectiles I" in the build, "Nova Projectiles" copied), 1 = the copied name is "X of Y" and the build has X
 * (Exile-UI rule), 0 = another gem.
 */
export function matchRank(buildName: string, copied: string): number {
  const a = normName(buildName);
  const b = normName(copied);
  if (!a || !b) return 0;
  if (a === b) return 3;
  if (normName(stripTier(buildName)) === normName(stripTier(copied))) return 2;
  const of = b.indexOf(' of ');
  if (of > 0 && b.slice(0, of) === a) return 1;
  return 0;
}

/** Official Portuguese name -> English names (two English gems can share one Portuguese name). */
export function reverseNames(ptByEn: Record<string, string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [en, pt] of Object.entries(ptByEn || {})) {
    const k = normName(pt);
    if (!k) continue;
    const list = out.get(k) ?? [];
    list.push(en);
    out.set(k, list);
  }
  return out;
}

/**
 * English names the copied gem may have. A Portuguese client copies the Portuguese name: it is looked up in the
 * official names (tier kept: "Ataques Rápidos II" -> "Rapid Attacks II"); unknown names are tried as they are.
 */
export function copiedToEnglish(name: string, lang: string, reverse: Map<string, string[]>): string[] {
  const clean = String(name || '').trim();
  if (!clean) return [];
  if (lang !== 'pt') return [clean];
  const exact = reverse.get(normName(clean));
  if (exact?.length) return exact;
  const tier = TIER.exec(clean)?.[0] ?? '';
  const base = tier ? reverse.get(normName(stripTier(clean))) : undefined;
  if (base?.length) return base.map((en) => en + tier);
  return [clean];
}

export interface GemHit {
  set: number;
  group: number;
  gem: number;
}

/** Every place of the copied gem in the build, only the best kind of match (exact beats another tier). */
export function findGem(sets: SetLike[], candidates: string[]): { rank: number; hits: GemHit[] } {
  let rank = 0;
  let hits: GemHit[] = [];
  sets.forEach((s, si) =>
    s.groups.forEach((g, gi) =>
      g.gems.forEach((gem, ii) => {
        const r = Math.max(0, ...candidates.map((c) => matchRank(gem.name, c)));
        if (!r || r < rank) return;
        if (r > rank) {
          rank = r;
          hits = [];
        }
        hits.push({ set: si, group: gi, gem: ii });
      }),
    ),
  );
  return { rank, hits };
}

/** Skill set shown first: the active one when it has the gem, else the first one that has it, else the active one. */
export function initialSet(sets: SetLike[], hits: GemHit[]): number {
  const active = Math.max(0, sets.findIndex((s) => s.active));
  if (!hits.length || hits.some((h) => h.set === active)) return active;
  return hits[0].set;
}

/** Next skill set (Q = -1, E = +1), going round. */
export function stepSet(count: number, current: number, step: number): number {
  if (count <= 0) return 0;
  return (((current + step) % count) + count) % count;
}

/**
 * Kind of uncut gem that makes this gem: support; spirit = persistent skills (PoB2 tag "persistent": heralds, auras,
 * minions, meta gems); every other active gem is a skill gem.
 */
export function gemTypeOf(gem: Pick<GemLike, 'name' | 'support'>, info?: GemInfoLike | null): GemType {
  if (gem.support || info?.support) return 'support';
  if (info?.tags?.includes('persistent')) return 'spirit';
  return 'skill';
}

type InfoOf = (name: string) => GemInfoLike | null | undefined;

/** Gem setups the player socketed (skills granted by items or passives cannot be cut). */
function socketed(g: GroupLike): boolean {
  return !g.source && g.gems.length > 0;
}

/** Groups of one skill set with at least one gem of the uncut gem's type. */
export function cutGroups(set: SetLike | undefined, type: GemType, infoOf: InfoOf): { index: number; group: GroupLike }[] {
  if (!set) return [];
  return set.groups
    .map((group, index) => ({ index, group }))
    .filter(({ group }) => socketed(group) && group.gems.some((gem) => gemTypeOf(gem, infoOf(gem.name)) === type));
}

/** English names of the gems of one type in these groups, in order, without repeats. */
export function gemsOfType(groups: GroupLike[], type: GemType, infoOf: InfoOf): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const g of groups)
    for (const gem of g.gems) {
      const k = normName(gem.name);
      if (!k || seen.has(k) || gemTypeOf(gem, infoOf(gem.name)) !== type) continue;
      seen.add(k);
      out.push(gem.name);
    }
  return out;
}

/** Every gem name of a group, in order, without repeats. */
export function groupGemNames(group: GroupLike): string[] {
  const seen = new Set<string>();
  return group.gems.map((g) => g.name).filter((n) => n && !seen.has(normName(n)) && !!seen.add(normName(n)));
}

/**
 * Gem name in the game language: the official Portuguese name when the game is in Portuguese (a tiered support
 * missing from the list takes its base name plus the tier), else the English one.
 */
export function gameGemName(en: string, mode: 'en' | 'pt', ptByEn: Record<string, string>): string {
  if (mode !== 'pt' || !en) return en;
  const exact = ptByEn[en];
  if (exact) return exact;
  const tier = TIER.exec(en)?.[0] ?? '';
  const base = tier ? ptByEn[stripTier(en)] : undefined;
  return base ? base + tier : en;
}

/** One name as a search term: lower case, regex characters escaped and spaces as "." (the game splits words on spaces). */
export function searchTerm(name: string): string {
  return normName(name)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/ /g, '.');
}

function wrap(terms: string[]): string {
  return terms.length === 1 ? `^${terms[0]}$` : `^(${terms.join('|')})$`;
}

/**
 * Searches for these names (`^(a|b|c)$`). Over the game's limit the names are split into as few searches as needed,
 * each within the limit; `split` tells the player there is more than one. A name that alone does not fit is left out
 * and `tooLong` tells the page to warn (the game would cut it).
 */
export function buildSearches(names: string[], limit = SEARCH_LIMIT): { searches: string[]; split: boolean; tooLong: boolean } {
  const seen = new Set<string>();
  const terms = names.map(searchTerm).filter((t) => t && !seen.has(t) && !!seen.add(t));
  const searches: string[] = [];
  let cur: string[] = [];
  let tooLong = false;
  for (const t of terms) {
    if (wrap([t]).length > limit) {
      tooLong = true;
      continue;
    }
    if (cur.length && wrap([...cur, t]).length > limit) {
      searches.push(wrap(cur));
      cur = [];
    }
    cur.push(t);
  }
  if (cur.length) searches.push(wrap(cur));
  return { searches, split: searches.length > 1, tooLong };
}
