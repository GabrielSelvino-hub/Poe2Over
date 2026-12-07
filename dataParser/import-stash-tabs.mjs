// Converts Exile-UI's stash tab slot table (data/global/[stash-ninja] tabs 2.json, MIT) into
// renderer/public/data/stash-tabs.json, used by the stash prices overlay (#/stash-prices).
// The positions stay in Exile-UI's 1440p reference units: x/y null means "continue the row" (Exile-UI writes 0), exactly
// as its Init_stash() reads them; the overlay scales them to the game window at run time (stash-layout.ts).
// Box size and gap per tab are Exile-UI's PoE2 defaults (modules/stash-ninja.ahk, Init_stash, vars.stash.tabs).
// Usage: node dataParser/import-stash-tabs.mjs "<Exile-UI folder>"
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const src = process.argv[2];
if (!src) {
  console.error('Uso: node dataParser/import-stash-tabs.mjs "<pasta do Exile-UI>"');
  process.exit(1);
}
const file = path.join(src, 'data', 'global', '[stash-ninja] tabs 2.json');
const out = path.join(root, 'renderer', 'public', 'data', 'stash-tabs.json');

/** Exile-UI PoE2 defaults: box = floor(h / box), gap = round(h * gap[0] / gap[1]). */
const TAB_SIZES = {
  abyss: { box: 20, gap: [1, 90] },
  breach: { box: 20, gap: [1, 80] },
  currency1: { box: 20, gap: [1, 160] },
  delirium: { box: 20, gap: [7, 480] },
  essences: { box: 24, gap: [1, 120] },
  fragments: { box: 20, gap: [1, 80] },
  idols: { box: 20, gap: [1, 80] },
  ritual: { box: 20, gap: [1, 160] },
  runes1: { box: 20, gap: [1, 180] },
  runes2: { box: 20, gap: [1, 80] },
  expedition: { box: 20, gap: [1, 80] },
  soulcores: { box: 20, gap: [1, 80] },
};

/**
 * poe.ninja exchange types read per tab (Exile-UI's Stash_PriceFetch list), limited to the types the app already caches
 * (NINJA_TYPES in main/src/trade/trade.cjs). Exile-UI's "Catalysts" is the app's "Breach"; "Verisium" is not cached.
 */
const NINJA_TYPES = new Set(['Currency', 'Fragments', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Essences', 'SoulCores', 'Idols', 'Runes', 'Ritual', 'Expedition', 'Delirium', 'Breach']);
const TAB_TYPES = {
  abyss: ['Abyss', 'Fragments', 'Ritual'],
  breach: ['Breach', 'Fragments'],
  currency1: ['Currency'],
  delirium: ['Delirium', 'Fragments', 'Ritual'],
  essences: ['Essences'],
  expedition: ['Expedition'],
  fragments: ['Fragments', 'Breach', 'Ritual'],
  idols: ['Idols'],
  ritual: ['Ritual'],
  runes1: ['Runes'],
  runes2: ['Runes'],
  soulcores: ['SoulCores'],
};

/** Exile-UI's tab order in its settings menu: kept so the selector follows the stash. */
const ORDER = ['currency1', 'fragments', 'essences', 'runes1', 'runes2', 'soulcores', 'idols', 'delirium', 'ritual', 'breach', 'expedition', 'abyss'];

const REF = 1440;
const FOLDER = 47;
const round2 = (n) => Math.round(n * 100) / 100;
/** Exile-UI writes 0 for "same as the slot before" (null here, so a real 0 can never be mistaken for it). */
const coord = (v) => (Number.isFinite(v) && v !== 0 ? v : null);

const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const tabs = {};
const problems = [];
for (const id of [...ORDER, ...Object.keys(raw).filter((k) => !ORDER.includes(k))]) {
  const list = raw[id];
  if (!Array.isArray(list)) continue;
  const size = TAB_SIZES[id];
  if (!size) {
    problems.push(`aba sem tamanho conhecido: ${id}`);
    continue;
  }
  const w = round2(REF / size.box);
  const slots = [];
  const buttons = [];
  for (const entry of list) {
    const [x, y, name, ninjaId] = entry;
    // "tab_runes1": the game's own sub-tab button (rune tab), not an item.
    if (typeof name === 'string' && name.startsWith('tab_')) {
      buttons.push({ x: coord(x), y: coord(y), tab: name.slice(4) });
      continue;
    }
    if (typeof ninjaId !== 'string' || !ninjaId) problems.push(`${id}: slot sem id do poe.ninja (${name})`);
    // Exile-UI widens the step after "prime" names (PoE1 only); none in PoE2, checked so a new one is noticed.
    if (/prime/i.test(String(name))) problems.push(`${id}: nome com "prime" (passo diferente no Exile-UI): ${name}`);
    slots.push({ x: coord(x), y: coord(y), w, h: w, name: String(name), ninjaId: String(ninjaId || '') });
  }
  if (slots[0] && (slots[0].x === null || slots[0].y === null)) problems.push(`${id}: o primeiro slot precisa de x e y`);
  const types = (TAB_TYPES[id] || []).filter((t) => NINJA_TYPES.has(t));
  tabs[id] = { box: size.box, gap: size.gap, types, slots, buttons };
}

const data = { ref: REF, folder: FOLDER, buttonBox: 20, tabs };
// One slot per line: small file, readable diffs when a patch moves a slot.
const lines = (arr) => arr.map((s) => '    ' + JSON.stringify(s)).join(',\n');
const tabText = Object.entries(tabs).map(
  ([id, t]) =>
    `  ${JSON.stringify(id)}: {"box": ${t.box}, "gap": ${JSON.stringify(t.gap)}, "types": ${JSON.stringify(t.types)},\n   "buttons": [${t.buttons.length ? '\n' + lines(t.buttons) + '\n   ' : ''}],\n   "slots": [\n${lines(t.slots)}\n   ]}`,
);
const text = `{"ref": ${data.ref}, "folder": ${data.folder}, "buttonBox": ${data.buttonBox}, "tabs": {\n${tabText.join(',\n')}\n}}\n`;
JSON.parse(text); // the hand-made layout must still be valid JSON
fs.writeFileSync(out, text);
const count = Object.values(tabs).reduce((n, t) => n + t.slots.length, 0);
console.log(`stash-tabs.json: ${Object.keys(tabs).length} abas, ${count} slots`);
for (const p of problems) console.log('aviso: ' + p);
