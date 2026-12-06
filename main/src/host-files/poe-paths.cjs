'use strict';
/**
 * Finds the Path of Exile 2 Client.txt by looking at the disk only
 * (default GGG, Steam and Epic folders). Does not query the game process.
 */
const fs = require('node:fs');
const path = require('node:path');

const LOG_NAMES = ['LatestClient.txt', 'Client.txt', 'KakaoClient.txt'];

function drives() {
  const list = [];
  for (let c = 67; c <= 90; c++) {
    const d = String.fromCharCode(c) + ':\\';
    try {
      if (fs.existsSync(d)) list.push(d);
    } catch {
      /* ignore */
    }
  }
  return list;
}

function steamLibraries() {
  const roots = [];
  const candidates = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    ...drives().map((d) => path.join(d, 'Steam')),
    ...drives().map((d) => path.join(d, 'SteamLibrary')),
  ];
  for (const root of candidates) {
    const vdf = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(path.join(root, 'steamapps'))) roots.push(root);
    if (fs.existsSync(vdf)) {
      try {
        const text = fs.readFileSync(vdf, 'utf8');
        for (const m of text.matchAll(/"path"\s+"([^"]+)"/g)) roots.push(m[1].replace(/\\\\/g, '\\'));
      } catch {
        /* ignore */
      }
    }
  }
  return [...new Set(roots)];
}

/**
 * The folder list is computed once and kept for 10 minutes: building it looks at every drive letter, and a
 * disconnected network drive can freeze the app for several seconds on each call (automatic mode calls every 15 s).
 */
let foldersCache = { at: 0, list: [] };

function gameFolders() {
  if (foldersCache.list.length && Date.now() - foldersCache.at < 10 * 60 * 1000) return foldersCache.list;
  const folders = [];
  for (const lib of steamLibraries()) folders.push(path.join(lib, 'steamapps', 'common', 'Path of Exile 2'));
  for (const d of drives()) {
    folders.push(path.join(d, 'Program Files (x86)', 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Program Files', 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Program Files', 'Epic Games', 'PathOfExile2'));
    folders.push(path.join(d, 'Epic Games', 'PathOfExile2'));
  }
  foldersCache = { at: Date.now(), list: [...new Set(folders)] };
  return foldersCache.list;
}

/** A log this much older than the newest one in its folder is treated as abandoned. */
const STALE_MS = 24 * 60 * 60 * 1000;

/**
 * Preference inside one logs folder (lower = better). The game writes Client.txt (full history) and
 * LatestClient.txt (current session only) side by side; only Client.txt has the level lines of earlier
 * sessions, so it wins. LatestClient.txt is kept as a fallback for installs that have no Client.txt.
 */
const NAME_RANK = { 'client.txt': 0, 'kakaoclient.txt': 1, 'latestclient.txt': 2 };

function nameRank(file) {
  const r = NAME_RANK[path.basename(file).toLowerCase()];
  return r == null ? 9 : r;
}

/**
 * Orders candidates: the folder with the most recent activity first; inside the same folder,
 * Client.txt before LatestClient.txt (whatever their modification times are).
 */
function rankClientLogs(found) {
  const folderMtime = new Map();
  for (const f of found) {
    const dir = path.dirname(f.file).toLowerCase();
    folderMtime.set(dir, Math.max(folderMtime.get(dir) ?? 0, f.mtime));
  }
  return [...found].sort((a, b) => {
    const da = path.dirname(a.file).toLowerCase();
    const db = path.dirname(b.file).toLowerCase();
    if (da !== db) return folderMtime.get(db) - folderMtime.get(da) || (da < db ? -1 : 1);
    // A leftover file the game no longer writes (much older than its sibling) goes last.
    const stale = (f, dir) => (folderMtime.get(dir) - f.mtime > STALE_MS ? 1 : 0);
    return stale(a, da) - stale(b, db) || nameRank(a.file) - nameRank(b.file) || b.mtime - a.mtime;
  });
}

/** Returns the candidates found, best first (see rankClientLogs). `folders` is only overridden by tests. */
function findClientLogs(folders = gameFolders()) {
  const found = [];
  for (const folder of folders) {
    for (const name of LOG_NAMES) {
      const file = path.join(folder, 'logs', name);
      try {
        const st = fs.statSync(file);
        if (st.isFile()) found.push({ file, mtime: st.mtimeMs, size: st.size });
      } catch {
        /* does not exist */
      }
    }
  }
  return rankClientLogs(found);
}

module.exports = { findClientLogs, rankClientLogs };
