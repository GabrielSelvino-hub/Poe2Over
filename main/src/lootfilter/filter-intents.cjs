'use strict';
/**
 * The player's changes to a filter, kept as intents ("hide tier X", "move base Y to tier Z") tied to the `$type/$tier`
 * tags of generated filters instead of line numbers. That way they can be replayed on a newer version of the online
 * filter; what no longer fits (a tier that was removed, a condition that is gone) is reported, never guessed.
 *
 * Pure module: the filter is never changed in place, every edit returns a new filter.
 */
const {
  KNOWN_KEYS,
  LINE_PREFIX_RE,
  findTier,
  makeBlock,
  replaceChunk,
  parseBodyLine,
  formatLine,
} = require('./filter-parser.cjs');

const NAME_RE = /^[A-Za-z0-9_.\-<>]{1,80}$/;
const BASE_MAX = 80;
const VISIBILITIES = new Set(['Show', 'Hide']);
const THRESHOLD_KEYS = new Set([
  'StackSize',
  'Quality',
  'AreaLevel',
  'ItemLevel',
  'DropLevel',
  'WaystoneTier',
  'UnidentifiedItemTier',
  'GemLevel',
  'Sockets',
  'Height',
  'Width',
  'BaseArmour',
  'BaseEvasion',
  'BaseEnergyShield',
]);
const THRESHOLD_OPS = new Set(['>=', '<=', '>', '<', '==', '=']);
const THRESHOLD_MAX = 100000;
const WORD_RE = /^[A-Za-z]{1,20}$/;
const byte = (v) => /^\d{1,3}$/.test(v) && Number(v) <= 255;
const intIn = (min, max) => (v) => /^\d{1,6}$/.test(v) && Number(v) >= min && Number(v) <= max;

/** Style lines the editor may write, with a check of their values (empty values = remove the line). */
const ACTION_RULES = {
  SetTextColor: (v) => (v.length === 3 || v.length === 4) && v.every(byte),
  SetBorderColor: (v) => (v.length === 3 || v.length === 4) && v.every(byte),
  SetBackgroundColor: (v) => (v.length === 3 || v.length === 4) && v.every(byte),
  SetFontSize: (v) => v.length === 1 && intIn(1, 100)(v[0]),
  PlayAlertSound: (v) => (v.length === 1 || v.length === 2) && intIn(1, 16)(v[0]) && (v.length === 1 || intIn(0, 300)(v[1])),
  PlayEffect: (v) => (v.length === 1 || (v.length === 2 && v[1] === 'Temp')) && WORD_RE.test(v[0]),
  MinimapIcon: (v) => v.length === 3 && intIn(0, 2)(v[0]) && WORD_RE.test(v[1]) && WORD_RE.test(v[2]),
};

const isName = (v) => typeof v === 'string' && NAME_RE.test(v);
const cleanTarget = (t) => (t && typeof t === 'object' && isName(t.type) && isName(t.tier) ? { type: t.type, tier: t.tier } : null);
const cleanBase = (b) =>
  typeof b === 'string' && b.trim() && b.length <= BASE_MAX && !/["\u0000-\u001f\u007f]/.test(b) ? b.trim() : null;

/** Checks an intent coming from the interface and returns a clean copy (only known fields), or null. */
function validateIntent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const target = cleanTarget(raw.target);
  if (!target) return null;
  switch (raw.type) {
    case 'set-visibility':
      return VISIBILITIES.has(raw.visibility) ? { type: raw.type, target, visibility: raw.visibility } : null;
    case 'set-enabled':
      return typeof raw.enabled === 'boolean' ? { type: raw.type, target, enabled: raw.enabled } : null;
    case 'add-base':
    case 'remove-base': {
      const base = cleanBase(raw.base);
      return base ? { type: raw.type, target, base } : null;
    }
    case 'move-base': {
      const base = cleanBase(raw.base);
      return base && isName(raw.from) ? { type: raw.type, target, from: raw.from, base } : null;
    }
    case 'set-threshold': {
      const ok =
        THRESHOLD_KEYS.has(raw.condition) &&
        THRESHOLD_OPS.has(raw.operator) &&
        Number.isInteger(raw.value) &&
        raw.value >= 0 &&
        raw.value <= THRESHOLD_MAX;
      return ok ? { type: raw.type, target, condition: raw.condition, operator: raw.operator, value: raw.value } : null;
    }
    case 'set-action': {
      // Own keys only: inherited names like "constructor" must not pass as an action.
      const rule = typeof raw.action === 'string' && Object.hasOwn(ACTION_RULES, raw.action) ? ACTION_RULES[raw.action] : null;
      const values = Array.isArray(raw.values) ? raw.values.map(String) : null;
      if (!rule || !values || (values.length && !rule(values))) return null;
      return { type: raw.type, target, action: raw.action, values };
    }
    default:
      return null;
  }
}

/* ---------- line helpers ---------- */

const prefixOf = (text) => LINE_PREFIX_RE.exec(text)[1];
const blockEol = (block) => (block.lines.find((l) => l.eol) || { eol: '\n' }).eol;
/** Indentation for a new line: the one of the block's first line, or a tab (with `#` in a switched-off block). */
const newLinePrefix = (block) => (block.lines[1] ? prefixOf(block.lines[1].text) : block.enabled ? '\t' : '#\t');

function rewriteLine(block, index, key, op, values, quote) {
  const old = block.lines[index];
  const parsed = parseBodyLine(old.text, block.enabled);
  const text = formatLine(prefixOf(old.text), key, op, values, quote, parsed ? parsed.trail : '');
  const lines = block.lines.slice();
  lines[index] = { text, eol: old.eol };
  return makeBlock(lines);
}

function insertLine(block, index, text) {
  const lines = block.lines.slice();
  if (index >= lines.length && lines[lines.length - 1].eol === '') {
    // Inserting after the very last line of the file: the old last line now needs a line break.
    lines[lines.length - 1] = { text: lines[lines.length - 1].text, eol: blockEol(block) };
    lines.push({ text, eol: '' });
  } else {
    lines.splice(index, 0, { text, eol: blockEol(block) });
  }
  return makeBlock(lines);
}

function removeLine(block, index) {
  const lines = block.lines.slice();
  const [removed] = lines.splice(index, 1);
  if (index === lines.length) lines[lines.length - 1] = { text: lines[lines.length - 1].text, eol: removed.eol };
  return makeBlock(lines);
}

/**
 * Switches a block off (every line commented) or back on. Only blocks made of known filter lines are switched on, and
 * never with an empty base list (it would catch every item).
 */
function setEnabled(block, enabled) {
  if (block.enabled === enabled) return block;
  if (enabled) {
    const safe = block.lines.slice(1).every((l) => {
      const parsed = parseBodyLine(l.text, false);
      return parsed && KNOWN_KEYS.has(parsed.key) && (parsed.key !== 'BaseType' || parsed.values.length > 0);
    });
    if (!safe) return null;
    return makeBlock(block.lines.map((l, i) => ({ text: i ? l.text.replace(/^#/, '') : l.text.replace(/^([ \t]*)#/, '$1'), eol: l.eol })));
  }
  // The header's `#` goes after its indentation, right before Show/Hide (where the parser looks for it).
  return makeBlock(block.lines.map((l, i) => ({ text: i ? '#' + l.text : l.text.replace(/^([ \t]*)/, '$1#'), eol: l.eol })));
}

/* ---------- bases ---------- */

/** Base list that includes items (`BaseType "A"` / `BaseType == "A"`); lists that exclude (`!=`) are left alone. */
const baseLineOf = (block, base) =>
  block.conditions.find(
    (c) => c.key === 'BaseType' && (c.op === '' || c.op === '==' || c.op === '=') && (base === undefined || c.values.includes(base)),
  );

function withoutBase(block, base) {
  const cond = baseLineOf(block, base);
  if (!cond) return block;
  const values = cond.values.filter((v) => v !== base);
  const next = rewriteLine(block, cond.line, 'BaseType', cond.op, values, true);
  // An active empty BaseType line would catch every item: the emptied block is switched off.
  return values.length ? next : setEnabled(next, false);
}

function withBase(block, base) {
  const cond = baseLineOf(block);
  if (!cond) return null;
  if (cond.values.includes(base)) return block;
  const next = rewriteLine(block, cond.line, 'BaseType', cond.op, [...cond.values, base], true);
  // A tier that was switched off because its last base left gets switched on again when a base comes back.
  if (!block.enabled && cond.values.length === 0) return setEnabled(next, true) || next;
  return next;
}

/** Everything a block asks of an item except its base list (two tiers with the same rules catch the same items). */
const rulesOf = (block) =>
  block.conditions
    .filter((c) => c.key !== 'BaseType')
    .map((c) => `${c.key}${c.op}${c.values.join('|')}`)
    .sort()
    .join(';');

/**
 * Where a moved base is now: the tier it was moved from or, when a newer online version moved it, the only active tier
 * of the same type that lists it. Generated filters also repeat items in a hiding tier further down ("exhide") with the
 * same rules: then the first one in the file is the one the game uses. Tiers with different rules (area level, stack
 * size...) catch different drops, so that case is reported instead of guessed.
 */
function sourceOfBase(filter, intent, targetIndex) {
  const holds = (c) => c.kind === 'block' && c.enabled && !!baseLineOf(c, intent.base);
  const from = findTier(filter, intent.target.type, intent.from);
  if (from >= 0 && from !== targetIndex && holds(filter.chunks[from])) return { index: from };
  // Already in the target tier (moved back to where the online filter has it): nothing to take from anywhere else,
  // or the copy in a hiding tier further down ("exhide") would go.
  if (holds(filter.chunks[targetIndex])) return { index: -1 };
  const found = [];
  filter.chunks.forEach((c, i) => {
    if (i !== targetIndex && c.kind === 'block' && c.tag && c.tag.type === intent.target.type && holds(c)) found.push(i);
  });
  if (found.length > 1 && new Set(found.map((i) => rulesOf(filter.chunks[i]))).size > 1) return { ambiguous: true };
  return { index: found.length ? found[0] : -1 };
}

/* ---------- applying ---------- */

/** One intent → { filter } or { reason } (the filter is unchanged when there is a reason). */
function applyOne(filter, intent) {
  const index = findTier(filter, intent.target.type, intent.target.tier);
  if (index < 0) return { reason: 'tier-missing' };
  const block = filter.chunks[index];
  if (block.fragile) return { reason: 'unsafe-block' };
  const put =(next) => (next ? { filter: next === block ? filter : replaceChunk(filter, index, next) } : null);

  switch (intent.type) {
    case 'set-visibility': {
      const head = block.lines[0];
      const text = head.text.replace(/^([ \t]*#?)(Show|Hide|Minimal)/, `$1${intent.visibility}`);
      const lines = block.lines.slice();
      lines[0] = { text, eol: head.eol };
      return put(makeBlock(lines));
    }
    case 'set-enabled':
      return put(setEnabled(block, intent.enabled)) || { reason: 'unsafe-block' };
    case 'add-base':
      return put(withBase(block, intent.base)) || { reason: 'no-base-list' };
    case 'remove-base':
      return baseLineOf(block, intent.base) ? put(withoutBase(block, intent.base)) : { reason: 'base-missing' };
    case 'move-base': {
      const added = withBase(block, intent.base);
      if (!added) return { reason: 'no-base-list' };
      const source = sourceOfBase(filter, intent, index);
      if (source.ambiguous) return { reason: 'ambiguous' };
      if (source.index >= 0 && filter.chunks[source.index].fragile) return { reason: 'unsafe-block' };
      let next = replaceChunk(filter, index, added);
      if (source.index >= 0) next = replaceChunk(next, source.index, withoutBase(next.chunks[source.index], intent.base));
      return { filter: next };
    }
    case 'set-threshold': {
      const cond = block.conditions.find((c) => c.key === intent.condition);
      if (!cond) return { reason: 'no-condition' };
      return put(rewriteLine(block, cond.line, intent.condition, intent.operator, [String(intent.value)], false));
    }
    case 'set-action': {
      const action = block.actions.find((a) => a.key === intent.action);
      if (!intent.values.length) return put(action ? removeLine(block, action.line) : block);
      if (action) return put(rewriteLine(block, action.line, intent.action, '', intent.values, false));
      const continueAt = block.lines.findIndex((l, i) => i > 0 && (parseBodyLine(l.text, block.enabled) || {}).key === 'Continue');
      const at = continueAt > 0 ? continueAt : block.lines.length;
      return put(insertLine(block, at, formatLine(newLinePrefix(block), intent.action, '', intent.values, false)));
    }
    default:
      return { reason: 'unknown' };
  }
}

/**
 * Applies the intents in order on a copy of the filter.
 * @returns {{ filter: object, unresolved: { index: number, intent: object, reason: string }[] }}
 */
function applyIntents(filter, intents) {
  let current = filter;
  const unresolved = [];
  (intents || []).forEach((intent, index) => {
    const result = applyOne(current, intent);
    if (result.filter) current = result.filter;
    else unresolved.push({ index, intent, reason: result.reason });
  });
  return { filter: current, unresolved };
}

Object.assign(exports, { validateIntent, applyIntents, ACTION_RULES, THRESHOLD_KEYS });
