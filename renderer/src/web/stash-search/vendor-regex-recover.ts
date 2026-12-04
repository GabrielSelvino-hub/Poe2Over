// Reads a vendor search back into Create choices, for saved searches that never stored them (older versions, imports,
// text typed by hand). The result is only used when rebuilding it gives back exactly the same text, so a search is
// never "customized" into something different from what was saved.
import type { SavedVendorSel } from '../background/models';
import { type RegexLang, VENDOR_CLASSES, VENDOR_GROUPS, atLeast, atMost, buildVendorRegex, optPattern } from './vendor-regex';

/** Longer texts are not vendor searches made by Create (the game limit is 250). */
const MAX_TEXT = 400;
const LANGS: RegexLang[] = ['en', 'pt'];
const NUMBERS = Array.from({ length: 99 }, (_, i) => i + 1);

/** Splits '"a" "b|c"' into ['a', 'b|c']; null when there is anything outside the quotes. */
function quotedTerms(text: string): string[] | null {
  const terms = [...text.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  return terms.length && text.replace(/"[^"]*"/g, '').trim() === '' ? terms : null;
}

/** Splits a term on the "|" that are not inside parentheses: 'a|(b|c)' → ['a', '(b|c)']. */
function pieces(term: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < term.length; i++) {
    const c = term[i];
    if (c === '\\') i++;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '|' && depth === 0) {
      out.push(term.slice(start, i));
      start = i + 1;
    }
  }
  out.push(term.slice(start));
  return out;
}

/** The number n whose generated regex (atLeast/atMost) is exactly `rx`, or 0. */
const numberOf = (rx: string, gen: (n: number) => string): number => NUMBERS.find((n) => gen(n) === rx) ?? 0;

/** Pattern → what it means, in one client language. */
function patternTable(lang: RegexLang): Map<string, { cls?: string; opt?: string }> {
  const table = new Map<string, { cls?: string; opt?: string }>();
  for (const c of VENDOR_CLASSES.flatMap((g) => g.options)) table.set(optPattern(c, lang), { cls: c.id });
  for (const g of VENDOR_GROUPS) for (const x of g.options) if (!table.has(optPattern(x, lang))) table.set(optPattern(x, lang), { opt: `${g.id}:${x.id}` });
  return table;
}
const TABLES = new Map(LANGS.map((l) => [l, patternTable(l)]));

/** Reads the terms in one language; null at the first piece it does not know. */
function readTerms(terms: string[], lang: RegexLang): Omit<SavedVendorSel, 'modMode'> | null {
  const pt = lang === 'pt';
  const table = TABLES.get(lang)!;
  const sel = { classes: [] as string[], options: [] as string[], moveSpeed: 0, minItemLevel: 0, maxReqLevel: 0 };
  for (const term of terms) {
    const ilvl = term.match(pt ? /^do item: (.+)$/ : /^m level: (.+)$/);
    const req = term.match(pt ? /^r: n\.vel (.+)\\b$/ : /^s: level (.+)\\b$/);
    if (ilvl) sel.minItemLevel = numberOf(ilvl[1], atLeast);
    else if (req) sel.maxReqLevel = numberOf(req[1], atMost);
    else
      for (const p of pieces(term)) {
        const ms = p.match(pt ? /^movimento aumentada em (.+)%$/ : /^(.+)% i\.\*mov$/);
        const known = table.get(p);
        if (ms) sel.moveSpeed = numberOf(ms[1], atLeast);
        else if (known?.cls) sel.classes.push(known.cls);
        else if (known?.opt) sel.options.push(known.opt);
        else return null;
      }
  }
  return sel;
}

/** Create choices that rebuild exactly this vendor search, or null when the text was not made by Create. */
export function recoverVendorSel(text: string): SavedVendorSel | null {
  const clean = text.trim();
  const terms = clean.length <= MAX_TEXT ? quotedTerms(clean) : null;
  if (!terms) return null;
  for (const lang of LANGS) {
    const read = readTerms(terms, lang);
    if (!read) continue;
    for (const modMode of ['any', 'all'] as const) {
      const sel: SavedVendorSel = { ...read, modMode };
      const rebuilt = buildVendorRegex({ ...sel, classes: new Set(sel.classes), options: new Set(sel.options), lang }).text;
      if (rebuilt === clean) return sel;
    }
  }
  return null;
}
