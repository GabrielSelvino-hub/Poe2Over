'use strict';
/**
 * Read-only access to the game data that comes with the player's own Path of Building 2 install (nothing of PoB2 ships
 * with the app): the passive tree (TreeData/<version>/tree.json), the anoint recipes (the `recipe` of each notable in
 * tree.json) and the gems (Data/Gems.lua). Files are never written. No Electron here: the caller passes the PoB2 folder.
 * Without PoB2 every function returns { ok: false, code: 'POB2_MISSING' } and the feature shows a friendly message.
 */
const fs = require('node:fs');
const path = require('node:path');
const { validatePobPath, detectCommonPobInstallation } = require('./pob-discovery.cjs');

const TREE_VERSION_RE = /^\d+_\d+$/;
const MAX_TREE_BYTES = 64 * 1024 * 1024;
const MAX_GEMS_BYTES = 32 * 1024 * 1024;

/** Folder found by the discovery when the config has none (looked up once per session). */
let discoveredPath = null;
/** Parsed data by `<program folder>|<what>`: the PoB2 files only change when PoB2 updates (the app restarts the cache then). */
const cache = new Map();

function fail(code, error) {
  return { ok: false, code, error };
}

/** Program folder of the PoB2 install (where Data/ and TreeData/ live), or null. */
function programFolder(pobPath) {
  let root = String(pobPath || '').trim();
  if (!root) {
    if (discoveredPath === null) {
      try {
        discoveredPath = detectCommonPobInstallation('') || '';
      } catch {
        discoveredPath = '';
      }
    }
    root = discoveredPath;
  }
  if (!root) return null;
  const val = validatePobPath(root);
  return val.valid ? val.programPath : null;
}

function versionKey(v) {
  return v.split('_').map((n) => Number(n));
}

function newerFirst(a, b) {
  const [a1, a2] = versionKey(a);
  const [b1, b2] = versionKey(b);
  return b1 - a1 || b2 - a2;
}

/** Tree versions the install has (folders with a tree.json), newest first. */
function treeVersions(program) {
  const dir = path.join(program, 'TreeData');
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names.filter((n) => TREE_VERSION_RE.test(n) && fs.existsSync(path.join(dir, n, 'tree.json'))).sort(newerFirst);
}

function readJson(file, maxBytes) {
  const st = fs.statSync(file);
  if (st.size > maxBytes) throw new Error(`file too large: ${path.basename(file)}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Raw tree.json of one version (cached). */
function rawTree(program, version) {
  const key = `${program}|raw-tree|${version}`;
  if (!cache.has(key)) cache.set(key, readJson(path.join(program, 'TreeData', version, 'tree.json'), MAX_TREE_BYTES));
  return cache.get(key);
}

/** Only what drawing the tree needs. Node `group` is the 1-based index used by tree.json (key of `groups`). */
function trimTree(tree, version) {
  const nodes = {};
  for (const n of Object.values(tree.nodes || {})) {
    const id = Number(n.skill);
    if (!Number.isInteger(id)) continue;
    const out = {
      id,
      group: n.group ?? null,
      orbit: n.orbit ?? 0,
      orbitIndex: n.orbitIndex ?? 0,
      connections: (n.connections || []).map((c) => ({ id: Number(c.id), orbit: Number(c.orbit) || 0 })),
      name: n.name || '',
    };
    if (n.isNotable) out.notable = true;
    if (n.isKeystone) out.keystone = true;
    if (n.isJewelSocket) out.jewel = true;
    if (n.isAttribute) out.attribute = true;
    if (n.isOnlyImage) out.onlyImage = true;
    if (n.ascendancyName) out.ascendancy = n.ascendancyName;
    if (n.isAscendancyStart) out.ascendancyStart = true;
    if (Array.isArray(n.classesStart)) out.classesStart = n.classesStart;
    nodes[id] = out;
  }
  const groups = {};
  (tree.groups || []).forEach((g, i) => {
    if (g) groups[i + 1] = { x: g.x, y: g.y };
  });
  const startNodes = {};
  for (const n of Object.values(nodes)) for (const cls of n.classesStart || []) startNodes[cls] = n.id;
  const classes = (tree.classes || []).map((c) => ({
    id: c.integerId,
    name: c.name,
    startNode: startNodes[c.name] ?? null,
    ascendancies: (c.ascendancies || []).map((a) => ({ id: a.id, name: a.name })),
  }));
  const k = tree.constants || {};
  return {
    version,
    bounds: { minX: tree.min_x, minY: tree.min_y, maxX: tree.max_x, maxY: tree.max_y },
    constants: { orbitRadii: k.orbitRadii || [], skillsPerOrbit: k.skillsPerOrbit || [] },
    classes,
    groups,
    nodes,
  };
}

const MISSING = () => fail('POB2_MISSING', 'Path of Building 2 not found.');

/**
 * Passive tree for drawing.
 * @param {string} pobPath PoB2 folder (config `pob.pobPath`; empty = discovery)
 * @param {string} [version] e.g. '0_5'; missing or unknown = newest
 */
function treeJson(pobPath, version) {
  const program = programFolder(pobPath);
  if (!program) return MISSING();
  const versions = treeVersions(program);
  if (!versions.length) return fail('POB2_NO_TREE', 'No passive tree data in Path of Building 2.');
  const v = versions.includes(String(version || '')) ? String(version) : versions[0];
  const key = `${program}|tree|${v}`;
  try {
    if (!cache.has(key)) cache.set(key, trimTree(rawTree(program, v), v));
    return { ok: true, data: { ...cache.get(key), versions } };
  } catch (err) {
    return fail('POB2_READ_FAILED', String(err?.message || err));
  }
}

/**
 * Anoint recipes of the newest tree: notables with three emotions (`recipe`, English base names, as in the game).
 * @returns {{ ok: true, data: { version: string, recipes: { id: number, name: string, stats: string[], recipe: string[] }[] } } | { ok: false, code: string, error: string }}
 */
function anointRecipes(pobPath) {
  const program = programFolder(pobPath);
  if (!program) return MISSING();
  const versions = treeVersions(program);
  if (!versions.length) return fail('POB2_NO_TREE', 'No passive tree data in Path of Building 2.');
  const v = versions[0];
  const key = `${program}|anoints|${v}`;
  try {
    if (!cache.has(key)) {
      const recipes = Object.values(rawTree(program, v).nodes || {})
        .filter((n) => Array.isArray(n.recipe) && n.recipe.length === 3)
        .map((n) => ({ id: Number(n.skill), name: n.name || '', stats: Array.isArray(n.stats) ? n.stats.map(String) : [], recipe: n.recipe.map(String) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      cache.set(key, { version: v, recipes });
    }
    return { ok: true, data: cache.get(key) };
  } catch (err) {
    return fail('POB2_READ_FAILED', String(err?.message || err));
  }
}

const ATTRIBUTE_COLOR = { str: 'red', dex: 'green', int: 'blue', none: 'white' };

/** Main attribute of a gem: the biggest requirement (ties and no requirement: from the tags). */
function attributeOf(entry) {
  const req = [
    ['str', entry.reqStr],
    ['dex', entry.reqDex],
    ['int', entry.reqInt],
  ];
  const best = req.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (best[1] > 0) return best[0];
  if (entry.tags.includes('strength')) return 'str';
  if (entry.tags.includes('dexterity')) return 'dex';
  if (entry.tags.includes('intelligence')) return 'int';
  return 'none';
}

/**
 * Parses the generated Data/Gems.lua (one `["Metadata/..."] = { name = "...", tags = { x = true, }, ... },` per gem).
 * Only the plain fields are read; the file is data, never run.
 */
function parseGemsLua(text) {
  const out = {};
  const entries = String(text || '').split(/\n\t\["/).slice(1);
  for (const raw of entries) {
    const str = (k) => {
      const m = new RegExp(`\\n\\t\\t${k} = "((?:[^"\\\\]|\\\\.)*)"`).exec(raw);
      return m ? m[1].replace(/\\(.)/g, '$1') : '';
    };
    const num = (k) => {
      const m = new RegExp(`\\n\\t\\t${k} = (-?\\d+(?:\\.\\d+)?)`).exec(raw);
      return m ? Number(m[1]) : 0;
    };
    const name = str('name');
    if (!name) continue;
    const tagBlock = /\n\t\ttags = \{([\s\S]*?)\n\t\t\}/.exec(raw);
    const tags = tagBlock ? [...tagBlock[1].matchAll(/\n\t\t\t(\w+) = true/g)].map((m) => m[1]) : [];
    const entry = { name, tags, gemType: str('gemType'), reqStr: num('reqStr'), reqDex: num('reqDex'), reqInt: num('reqInt') };
    const support = tags.includes('support') || entry.gemType === 'Support';
    const attribute = attributeOf(entry);
    const info = {
      support,
      attribute,
      color: ATTRIBUTE_COLOR[attribute],
      gemType: entry.gemType,
      tags: tags.filter((t) => !['strength', 'dexterity', 'intelligence', 'grants_active_skill'].includes(t)),
      tier: num('Tier'),
      maxLevel: num('naturalMaxLevel'),
      family: str('gemFamily'),
      gameId: str('gameId'),
    };
    // A few names appear twice (old and new versions of a gem): the first one, as PoB2 lists them, wins.
    if (!out[name]) out[name] = info;
  }
  return out;
}

/**
 * Gems by English name: support, attribute and color, type, tags, tier, natural max level, support family.
 * @returns {{ ok: true, data: Record<string, object> } | { ok: false, code: string, error: string }}
 */
function gemsInfo(pobPath) {
  const program = programFolder(pobPath);
  if (!program) return MISSING();
  const key = `${program}|gems`;
  try {
    if (!cache.has(key)) {
      const file = path.join(program, 'Data', 'Gems.lua');
      if (fs.statSync(file).size > MAX_GEMS_BYTES) throw new Error('Gems.lua too large');
      cache.set(key, parseGemsLua(fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')));
    }
    return { ok: true, data: cache.get(key) };
  } catch (err) {
    return fail('POB2_READ_FAILED', String(err?.message || err));
  }
}

/** Forgets the cached data (the player picked another PoB2 folder). */
function clearPob2Cache() {
  cache.clear();
  discoveredPath = null;
}

Object.assign(exports, { treeJson, anointRecipes, gemsInfo, parseGemsLua, treeVersions, clearPob2Cache });
