'use strict';
/**
 * Loot filter text <-> blocks, without losing a byte.
 *
 * The text is split into chunks: free text (comments, blank lines) and blocks (Show/Hide/Minimal plus their lines).
 * Every line keeps its own text and line ending, so a filter that is read and written back without edits is identical,
 * even with mixed CRLF/LF. Edits replace whole lines of one block (see filter-intents.cjs); the rest is untouched.
 *
 * Generated filters (NeverSink, FilterBlade) tag each block in the header comment: `Show # $type->currency $tier->t1`.
 * FilterBlade also writes switched-off blocks with every line commented out: `#Show  # $type->… $tier->…` / `#\tWidth >= 2`.
 *
 * Pure module: no Electron, no file access.
 */

/** Lines that change how an item looks or sounds; everything else in a block is a condition (plus Continue). */
const ACTION_KEYS = new Set([
  'SetTextColor',
  'SetBorderColor',
  'SetBackgroundColor',
  'SetFontSize',
  'PlayAlertSound',
  'PlayAlertSoundPositional',
  'CustomAlertSound',
  'CustomAlertSoundOptional',
  'PlayEffect',
  'MinimapIcon',
  'DisableDropSound',
  'EnableDropSound',
  'DisableDropSoundIfAlertSound',
  'EnableDropSoundIfAlertSound',
]);

/** Keywords known to be valid inside a block: a switched-off block is only switched on when all its lines use them. */
const KNOWN_KEYS = new Set([
  ...ACTION_KEYS,
  'Continue',
  'AlwaysShow',
  'AreaLevel',
  'ItemLevel',
  'DropLevel',
  'Quality',
  'Rarity',
  'Class',
  'BaseType',
  'Sockets',
  'SocketGroup',
  'Height',
  'Width',
  'StackSize',
  'GemLevel',
  'Identified',
  'Corrupted',
  'Mirrored',
  'Fractured',
  'Synthesised',
  'AnyEnchantment',
  'HasEnchantment',
  'HasExplicitMod',
  'HasImplicitMod',
  'BaseArmour',
  'BaseEvasion',
  'BaseEnergyShield',
  'BaseWard',
  'WaystoneTier',
  'MapTier',
  'UnidentifiedItemTier',
  'TwiceCorrupted',
  'IsVaalUnique',
  'HasVaalUniqueMod',
  'CorruptedMods',
  'EnchantmentPassiveNum',
]);

const OPERATOR_RE = /^(==|!=|<=|>=|<|>|=|!)(?=\s|$)/;
/** Block header: optional leading spaces, then Show/Hide/Minimal (a switched-off block has `#` right before it). */
const HEADER_RE = /^([ \t]*)(#?)(Show|Hide|Minimal)(?=\s|#|$)/;
/** Start of a block line up to its keyword: optional `#` of a switched-off block and the indentation. */
const LINE_PREFIX_RE = /^(#?[ \t]*)/;

function splitLines(text) {
  const lines = [];
  let start = 0;
  while (start < text.length) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) {
      lines.push(Object.freeze({ text: text.slice(start), eol: '' }));
      break;
    }
    const cr = nl > start && text[nl - 1] === '\r';
    lines.push(Object.freeze({ text: text.slice(start, cr ? nl - 1 : nl), eol: cr ? '\r\n' : '\n' }));
    start = nl + 1;
  }
  return lines;
}

function headerOf(text) {
  const m = HEADER_RE.exec(text);
  if (!m) return null;
  return { enabled: m[2] === '', visibility: m[3], rest: text.slice(m[0].length) };
}

function isBodyLine(text, enabled) {
  if (!text.trim() || headerOf(text)) return false;
  // Switched-off block lines are `#` followed by indentation; free comments start with `# ` too, but generated
  // filters always leave a blank line after a block, so the block ends there.
  if (!enabled) return /^#[ \t]/.test(text);
  return !text.startsWith('#');
}

/** Values of a filter line: quoted strings or bare words, until an unquoted `#` (a trailing comment). */
function tokenize(rest) {
  const values = [];
  let i = 0;
  while (i < rest.length) {
    const ch = rest[i];
    if (ch === ' ' || ch === '\t') {
      i++;
    } else if (ch === '#') {
      return { values, trail: rest.slice(i) };
    } else if (ch === '"') {
      const end = rest.indexOf('"', i + 1);
      values.push(end === -1 ? rest.slice(i + 1) : rest.slice(i + 1, end));
      i = end === -1 ? rest.length : end + 1;
    } else {
      let end = i;
      while (end < rest.length && !/[\s#"]/.test(rest[end])) end++;
      values.push(rest.slice(i, end));
      i = end;
    }
  }
  return { values, trail: '' };
}

/** One block line (header excluded) → { key, op, values, trail } or null when it is not a filter line. */
function parseBodyLine(text, enabled) {
  const body = (enabled ? text : text.replace(/^#/, '')).trim();
  const keyMatch = /^([A-Za-z]+)(?=\s|$)/.exec(body);
  if (!keyMatch) return null;
  let rest = body.slice(keyMatch[0].length).trim();
  const opMatch = OPERATOR_RE.exec(rest);
  const op = opMatch ? opMatch[1] : '';
  if (opMatch) rest = rest.slice(opMatch[0].length);
  const { values, trail } = tokenize(rest);
  return { key: keyMatch[1], op, values, trail };
}

function parseTag(comment) {
  const type = /\$type->(\S+)/.exec(comment);
  const tier = /\$tier->(\S+)/.exec(comment);
  return type && tier ? Object.freeze({ type: type[1], tier: tier[1] }) : null;
}

/**
 * Builds the block chunk (with what it means) from its lines; used again after every edit.
 * `fragile` marks a block that is never edited: filter lines were found after its end (a comment or blank line in the
 * middle of it), or its tag is used by another block too. Editing it could leave lines behind or change only half of it.
 */
function makeBlock(lines, fragile = false) {
  const head = headerOf(lines[0].text);
  const conditions = [];
  const actions = [];
  let hasContinue = false;
  for (let i = 1; i < lines.length; i++) {
    const parsed = parseBodyLine(lines[i].text, head.enabled);
    if (!parsed) continue;
    if (parsed.key === 'Continue') hasContinue = true;
    else if (ACTION_KEYS.has(parsed.key)) actions.push({ key: parsed.key, values: parsed.values, line: i });
    else conditions.push({ key: parsed.key, op: parsed.op, values: parsed.values, line: i });
  }
  return Object.freeze({
    kind: 'block',
    lines: Object.freeze(lines.slice()),
    enabled: head.enabled,
    visibility: head.visibility,
    tag: parseTag(head.rest),
    conditions: Object.freeze(conditions),
    actions: Object.freeze(actions),
    hasContinue,
    fragile,
  });
}

/** A filter line left outside its block (after a comment or blank line in the middle of the block). */
function isStrayFilterLine(text, blockEnabled) {
  if (!text.trim()) return false;
  if (blockEnabled && text.startsWith('#')) return false;
  if (!blockEnabled && !/^#[ \t]/.test(text)) return false;
  const parsed = parseBodyLine(text, blockEnabled);
  return !!parsed && KNOWN_KEYS.has(parsed.key);
}

/** Marks the blocks that must not be edited (see makeBlock). */
function markFragile(chunks) {
  const tagCount = new Map();
  for (const c of chunks) {
    if (c.kind === 'block' && c.tag) {
      const key = c.tag.type + '|' + c.tag.tier;
      tagCount.set(key, (tagCount.get(key) || 0) + 1);
    }
  }
  return chunks.map((c, i) => {
    if (c.kind !== 'block') return c;
    const next = chunks[i + 1];
    const stray = !!next && next.kind === 'text' && next.lines.some((l) => isStrayFilterLine(l.text, c.enabled));
    const shared = !!c.tag && tagCount.get(c.tag.type + '|' + c.tag.tier) > 1;
    return stray || shared ? makeBlock(c.lines, true) : c;
  });
}

function makeText(lines) {
  return Object.freeze({ kind: 'text', lines: Object.freeze(lines.slice()) });
}

/** Filter from its chunks; `blocks` lists the block chunks in file order. */
function makeFilter(chunks) {
  const frozen = Object.freeze(chunks.slice());
  return Object.freeze({ chunks: frozen, blocks: Object.freeze(frozen.filter((c) => c.kind === 'block')) });
}

function parseFilter(text) {
  const lines = splitLines(String(text || ''));
  const chunks = [];
  let pending = [];
  const flushText = () => {
    if (pending.length) chunks.push(makeText(pending));
    pending = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const head = headerOf(lines[i].text);
    if (!head) {
      pending.push(lines[i]);
      continue;
    }
    flushText();
    const blockLines = [lines[i]];
    while (i + 1 < lines.length && isBodyLine(lines[i + 1].text, head.enabled)) blockLines.push(lines[++i]);
    chunks.push(makeBlock(blockLines));
  }
  flushText();
  return makeFilter(markFragile(chunks));
}

function serializeFilter(filter) {
  let out = '';
  for (const chunk of filter.chunks) for (const line of chunk.lines) out += line.text + line.eol;
  return out;
}

/** Index (in `chunks`) of the block tagged with this type and tier, or -1. */
function findTier(filter, type, tier) {
  return filter.chunks.findIndex((c) => c.kind === 'block' && c.tag && c.tag.type === type && c.tag.tier === tier);
}

/** Copy of the filter with one chunk replaced. */
function replaceChunk(filter, index, chunk) {
  const chunks = filter.chunks.slice();
  chunks[index] = chunk;
  return makeFilter(chunks);
}

/** Lines of the header the game writes on downloaded filters: `#Online Item Filter`, `#name:`, `#hash:`... */
const ONLINE_HEADER_RE = /^﻿?#(Online Item Filter|[A-Za-z]+:)/;

/**
 * The local copy without the online filter header. With it, `/itemfilter` refuses the local file ("Failed to load
 * Item Filter"), although the game's options menu loads it (confirmed in the game on 05/12/2026). A byte order mark stays.
 */
function stripOnlineHeader(filter) {
  const first = filter.chunks[0];
  if (!first || first.kind !== 'text') return filter;
  let count = 0;
  while (count < first.lines.length && ONLINE_HEADER_RE.test(first.lines[count].text)) count++;
  if (!count) return filter;
  const bom = first.lines[0].text.startsWith('﻿') ? '﻿' : '';
  const rest = first.lines.slice(count);
  if (!rest.length) return makeFilter(filter.chunks.slice(1));
  const lines = bom ? [Object.freeze({ text: bom + rest[0].text, eol: rest[0].eol }), ...rest.slice(1)] : rest;
  return replaceChunk(filter, 0, makeText(lines));
}

/** Text of a value inside a filter line: quoted when it has spaces or when the keyword holds names. */
function formatValue(value, quote) {
  return quote || /\s/.test(value) ? `"${value}"` : value;
}

/** Rewritten block line that keeps the original `#`/indentation and trailing comment. */
function formatLine(prefix, key, op, values, quote, trail = '') {
  const parts = [key];
  if (op) parts.push(op);
  for (const v of values) parts.push(formatValue(v, quote));
  return prefix + parts.join(' ') + (trail ? ' ' + trail.trimStart() : '');
}

Object.assign(exports, {
  ACTION_KEYS,
  KNOWN_KEYS,
  LINE_PREFIX_RE,
  parseFilter,
  serializeFilter,
  parseBodyLine,
  findTier,
  makeBlock,
  replaceChunk,
  stripOnlineHeader,
  formatLine,
});
