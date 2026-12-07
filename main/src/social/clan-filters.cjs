'use strict';
/**
 * Local side of the clan loot filters: list the .filter files of the Path of Exile 2 folder, read one, and install a
 * downloaded revision as a NEW file. Pure Node (no electron import) so it can be tested with temporary folders.
 *
 * What it does NOT do: it never overwrites an existing file, never changes the game configuration, never activates a
 * filter, never executes or interprets the text, and never accepts a path from the renderer or from the network.
 * File names are generated here from sanitized title/version; the renderer only ever sees names and results.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** Same limit as the server (backend/lib/loot-filter-policy.ts). */
const MAX_FILTER_BYTES = 1024 * 1024;
const MAX_LISTED = 500;
const GAME_FOLDER_NAME = 'Path of Exile 2';

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Documents\My Games\Path of Exile 2, where Documents is the REAL known folder (OneDrive redirection included). */
function defaultFilterFolder(documentsPath) {
  if (typeof documentsPath !== 'string' || !documentsPath) return null;
  return path.join(documentsPath, 'My Games', GAME_FOLDER_NAME);
}

/** A folder the user picked is only accepted if it is the game's own folder name. */
function isRecognizedFolder(dir) {
  return typeof dir === 'string' && path.basename(path.resolve(dir)).toLowerCase() === GAME_FOLDER_NAME.toLowerCase();
}

/** Plain file name (no separators, no reserved characters) that ends in .filter. */
function isSafeListedName(name) {
  return (
    typeof name === 'string' &&
    name.length > 7 &&
    name.length <= 200 &&
    name.toLowerCase().endsWith('.filter') &&
    !/[\\/:*?"<>|\u0000-\u001F]/.test(name) &&
    !name.includes('..') &&
    path.basename(name) === name
  );
}

function mapFsError(err) {
  const c = err && err.code;
  if (c === 'ENOENT' || c === 'ENOTDIR') return 'folder-missing';
  if (c === 'EACCES' || c === 'EPERM' || c === 'EROFS') return 'no-permission';
  return 'io';
}

/** Checks the text of a filter. `declaredSha256` (optional) must match: integrity of what came from the server. */
function checkContent(content, declaredSha256) {
  if (typeof content !== 'string' || !content.trim()) return { ok: false, code: 'invalid-content' };
  const buf = Buffer.from(content, 'utf8');
  if (buf.length > MAX_FILTER_BYTES) return { ok: false, code: 'too-large' };
  if (content.includes('�') || LONE_SURROGATE.test(content)) return { ok: false, code: 'invalid-encoding' };
  if (CONTROL_CHARS.test(content)) return { ok: false, code: 'invalid-content' };
  const sha = sha256Hex(buf);
  if (declaredSha256 !== undefined && declaredSha256 !== null && declaredSha256 !== sha) {
    return { ok: false, code: 'integrity' };
  }
  return { ok: true, buf, sha256: sha };
}

function decodeFile(buf) {
  if (buf.length > MAX_FILTER_BYTES) return { ok: false, code: 'too-large' };
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return { ok: false, code: 'invalid-encoding' };
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // editors often save a BOM
  if (CONTROL_CHARS.test(text)) return { ok: false, code: 'invalid-content' };
  return { ok: true, content: text };
}

/** Lists .filter files (regular files only, no links). Returns names and sizes, never full paths. */
function listFilterFiles(dir) {
  if (!dir) return { ok: false, code: 'folder-missing' };
  let entries;
  try {
    if (!fs.statSync(dir).isDirectory()) return { ok: false, code: 'folder-missing' };
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return { ok: false, code: mapFsError(err) };
  }
  const files = [];
  for (const e of entries) {
    if (files.length >= MAX_LISTED) break;
    if (!e.isFile() || !isSafeListedName(e.name)) continue;
    try {
      const st = fs.lstatSync(path.join(dir, e.name));
      if (!st.isFile()) continue;
      files.push({ name: e.name, size: st.size, mtimeMs: st.mtimeMs });
    } catch {
      /* vanished or unreadable: skip */
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return { ok: true, files };
}

/** Reads a file that was listed (by NAME, resolved inside `dir`). */
function readFilterFile(dir, name) {
  if (!dir) return { ok: false, code: 'folder-missing' };
  if (!isSafeListedName(name)) return { ok: false, code: 'invalid-name' };
  const file = path.join(dir, name);
  if (path.dirname(file) !== path.resolve(dir)) return { ok: false, code: 'invalid-name' };
  return readAbsoluteFile(file, true);
}

/** Reads one file picked by the user in a system dialog (main process only: the path never reaches the renderer). */
function readAbsoluteFile(file, rejectLinks) {
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.filter')) return { ok: false, code: 'invalid-name' };
  try {
    const st = rejectLinks ? fs.lstatSync(file) : fs.statSync(file);
    if (!st.isFile()) return { ok: false, code: 'invalid-name' };
    if (st.size > MAX_FILTER_BYTES) return { ok: false, code: 'too-large' };
    const dec = decodeFile(fs.readFileSync(file));
    if (!dec.ok) return dec;
    return { ok: true, name: path.basename(file), content: dec.content, sizeBytes: Buffer.byteLength(dec.content, 'utf8') };
  } catch (err) {
    return { ok: false, code: err && err.code === 'ENOENT' ? 'not-found' : mapFsError(err) };
  }
}

function slug(value, max) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');
}

/** Predictable, safe base name: Poe2Over-<title>-<version> (letters, digits and hyphens only). */
function baseFileName(title, version) {
  return `Poe2Over-${slug(title, 40) || 'filter'}-${slug(version, 16) || 'v'}`;
}

/** Writes `buf` to a hidden temp file (not listed by the game: no .filter extension) and links it to the final name. */
function writeNewFile(dir, finalName, buf) {
  const tmp = path.join(dir, `.poe2over-${crypto.randomBytes(6).toString('hex')}.part`);
  const final = path.join(dir, finalName);
  try {
    fs.writeFileSync(tmp, buf, { flag: 'wx' });
    try {
      fs.linkSync(tmp, final); // fails with EEXIST instead of replacing: never overwrites
    } catch (err) {
      if (err && err.code === 'EEXIST') return { exists: true };
      // File systems without hard links: copy with the same never-overwrite guarantee.
      fs.copyFileSync(tmp, final, fs.constants.COPYFILE_EXCL);
    }
    return { exists: false };
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* already gone */
    }
  }
}

/**
 * Installs a downloaded revision as a new file in `dir`.
 * Same content already there -> status 'already' (nothing written). Same name with other content -> another copy with
 * a hash suffix. Never replaces anything.
 */
function installFilter({ dir, title, version, content, sha256 }) {
  const chk = checkContent(content, sha256);
  if (!chk.ok) return chk;
  if (!dir) return { ok: false, code: 'folder-missing' };
  try {
    if (!fs.statSync(dir).isDirectory()) return { ok: false, code: 'folder-missing' };
  } catch (err) {
    return { ok: false, code: mapFsError(err) };
  }
  const base = baseFileName(title, version);
  const short = chk.sha256.slice(0, 8);
  const names = [`${base}.filter`, `${base}-${short}.filter`];
  for (let n = 2; n <= 9; n++) names.push(`${base}-${short}-${n}.filter`);

  for (const name of names) {
    if (!/^Poe2Over-[A-Za-z0-9-]+\.filter$/.test(name)) return { ok: false, code: 'invalid-name' };
    const file = path.join(dir, name);
    let st = null;
    try {
      st = fs.lstatSync(file);
    } catch (err) {
      if (err.code !== 'ENOENT') return { ok: false, code: mapFsError(err) };
    }
    if (st) {
      if (st.isFile() && st.size === chk.buf.length) {
        try {
          if (sha256Hex(fs.readFileSync(file)) === chk.sha256) return { ok: true, status: 'already', fileName: name };
        } catch {
          /* unreadable: treat as a different file */
        }
      }
      continue; // taken by something else: try the next name
    }
    try {
      const w = writeNewFile(dir, name, chk.buf);
      if (w.exists) continue; // appeared between the check and the write
      if (sha256Hex(fs.readFileSync(file)) !== chk.sha256) {
        try {
          fs.unlinkSync(file);
        } catch {
          /* best effort */
        }
        return { ok: false, code: 'io' };
      }
      return { ok: true, status: 'installed', fileName: name };
    } catch (err) {
      if (err && err.code === 'EEXIST') continue;
      return { ok: false, code: mapFsError(err) };
    }
  }
  return { ok: false, code: 'io' };
}

/** "Save as..." fallback: the user chose this exact file in a system dialog, which already asked about replacing it. */
function writeChosenFile(file, { content, sha256 }) {
  const chk = checkContent(content, sha256);
  if (!chk.ok) return chk;
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.filter')) return { ok: false, code: 'invalid-name' };
  const tmp = path.join(path.dirname(file), `.poe2over-${crypto.randomBytes(6).toString('hex')}.part`);
  try {
    fs.writeFileSync(tmp, chk.buf, { flag: 'wx' });
    fs.renameSync(tmp, file);
    return { ok: true, status: 'saved', fileName: path.basename(file) };
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* nothing to clean */
    }
    return { ok: false, code: mapFsError(err) };
  }
}

module.exports = {
  MAX_FILTER_BYTES,
  defaultFilterFolder,
  isRecognizedFolder,
  isSafeListedName,
  checkContent,
  listFilterFiles,
  readFilterFile,
  readAbsoluteFile,
  baseFileName,
  installFilter,
  writeChosenFile,
};
