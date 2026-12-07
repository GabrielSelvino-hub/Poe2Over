import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const lf = require('../main/src/social/clan-filters.cjs');

// Synthetic fixtures only. Every file is created inside a throwaway folder under the OS temp dir and removed at the
// end: the real Documents folder, the game folder and any real filter are never touched.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2over-filters-test-'));
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const names = (dir) => fs.readdirSync(dir).sort();
let counter = 0;
const freshDir = () => {
  const d = path.join(root, `case-${++counter}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const A = 'Show\n  BaseType "Fake A"\n';
const B = 'Hide\n  BaseType "Fake B"\n';
const C = 'Show\n  # Olá ação ✓\n';
const install = (dir, over = {}) =>
  lf.installFilter({ dir, title: 'Fake Strict', version: '1.0', content: A, sha256: sha(A), ...over });

const realMethods = { writeFileSync: fs.writeFileSync, linkSync: fs.linkSync };
try {
  // ===================== Folder resolution =====================
  assert.equal(
    lf.defaultFilterFolder(path.join('X:', 'OneDrive', 'Documentos')),
    path.join('X:', 'OneDrive', 'Documentos', 'My Games', 'Path of Exile 2'),
    'follows the real (redirected) Documents folder',
  );
  assert.equal(lf.defaultFilterFolder(''), null);
  assert.equal(lf.defaultFilterFolder(undefined), null);
  assert.equal(lf.isRecognizedFolder(path.join(root, 'My Games', 'Path of Exile 2')), true);
  assert.equal(lf.isRecognizedFolder(path.join(root, 'My Games', 'path of exile 2')), true);
  assert.equal(lf.isRecognizedFolder(path.join(root, 'Path of Exile')), false, 'PoE 1 folder is not accepted');
  assert.equal(lf.isRecognizedFolder(path.join(root, 'Downloads')), false);
  assert.equal(lf.isRecognizedFolder(123), false);

  // ===================== Listing =====================
  const empty = freshDir();
  assert.deepEqual(lf.listFilterFiles(empty), { ok: true, files: [] });
  assert.equal(lf.listFilterFiles(path.join(root, 'missing')).code, 'folder-missing');
  assert.equal(lf.listFilterFiles(null).code, 'folder-missing');
  const listDir = freshDir();
  fs.writeFileSync(path.join(listDir, 'mine.filter'), A);
  fs.writeFileSync(path.join(listDir, 'Other Name.FILTER'), B);
  fs.writeFileSync(path.join(listDir, 'notes.txt'), 'nope');
  fs.writeFileSync(path.join(listDir, 'a.filter.bak'), 'nope');
  fs.mkdirSync(path.join(listDir, 'folder.filter')); // a directory that looks like a filter
  fs.writeFileSync(path.join(listDir, '.poe2over-abc.part'), 'leftover');
  let linked = false;
  try {
    fs.symlinkSync(path.join(listDir, 'mine.filter'), path.join(listDir, 'link.filter'));
    linked = true;
  } catch {
    /* symlinks need privileges on Windows: skip that case */
  }
  const listed = lf.listFilterFiles(listDir);
  assert.deepEqual(listed.files.map((f) => f.name).sort(), ['Other Name.FILTER', 'mine.filter']);
  assert.ok(listed.files.every((f) => !('path' in f) && typeof f.size === 'number'), 'names and sizes only');
  if (linked) assert.ok(!listed.files.some((f) => f.name === 'link.filter'), 'links are not listed');

  // ===================== Reading =====================
  assert.deepEqual(
    (({ ok, name, content }) => ({ ok, name, content }))(lf.readFilterFile(listDir, 'mine.filter')),
    { ok: true, name: 'mine.filter', content: A },
  );
  for (const bad of ['../mine.filter', '..\\mine.filter', 'sub/mine.filter', 'C:\\x.filter', 'mine.txt', '', 'a..b.filter', null, 42]) {
    assert.equal(lf.readFilterFile(listDir, bad).code, 'invalid-name', `rejects ${JSON.stringify(bad)}`);
  }
  assert.equal(lf.readFilterFile(listDir, 'missing.filter').code, 'not-found');
  assert.equal(lf.readFilterFile(listDir, 'folder.filter').code, 'invalid-name', 'directory is not a file');
  if (linked) assert.equal(lf.readFilterFile(listDir, 'link.filter').code, 'invalid-name', 'link refused');
  fs.writeFileSync(path.join(listDir, 'bom.filter'), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(C)]));
  assert.equal(lf.readFilterFile(listDir, 'bom.filter').content, C, 'BOM stripped, UTF-8 kept');
  fs.writeFileSync(path.join(listDir, 'latin1.filter'), Buffer.from([0x53, 0x68, 0x6f, 0x77, 0x20, 0xe7, 0xe3]));
  assert.equal(lf.readFilterFile(listDir, 'latin1.filter').code, 'invalid-encoding');
  fs.writeFileSync(path.join(listDir, 'bin.filter'), Buffer.from('PK\u0003\u0004 Show', 'binary'));
  assert.equal(lf.readFilterFile(listDir, 'bin.filter').code, 'invalid-content');
  fs.writeFileSync(path.join(listDir, 'big.filter'), 'Show\n#' + 'a'.repeat(lf.MAX_FILTER_BYTES));
  assert.equal(lf.readFilterFile(listDir, 'big.filter').code, 'too-large');
  // A path from the file dialog (main process only): needs the extension, must be a file.
  assert.equal(lf.readAbsoluteFile(path.join(listDir, 'mine.filter'), false).content, A);
  assert.equal(lf.readAbsoluteFile(path.join(listDir, 'notes.txt'), false).code, 'invalid-name');

  // ===================== Install: basics =====================
  const dir = freshDir();
  const r1 = install(dir);
  assert.deepEqual(r1, { ok: true, status: 'installed', fileName: 'Poe2Over-Fake-Strict-1-0.filter' });
  assert.equal(fs.readFileSync(path.join(dir, r1.fileName), 'utf8'), A);
  assert.deepEqual(names(dir), [r1.fileName], 'no temp leftovers');
  // Installing the same revision again is recognised by hash: nothing new.
  const again = install(dir);
  assert.equal(again.status, 'already');
  assert.equal(again.fileName, r1.fileName);
  assert.deepEqual(names(dir), [r1.fileName]);

  // ===================== Collisions: never overwrite =====================
  const r2 = install(dir, { content: B, sha256: sha(B) });
  assert.equal(r2.status, 'installed');
  assert.notEqual(r2.fileName, r1.fileName, 'same name, other content: another copy');
  assert.ok(r2.fileName.includes(sha(B).slice(0, 8)));
  assert.equal(fs.readFileSync(path.join(dir, r1.fileName), 'utf8'), A, 'first file untouched');
  assert.equal(install(dir, { content: B, sha256: sha(B) }).fileName, r2.fileName, 'repeat of the copy is "already"');
  const r3 = install(dir, { content: C, sha256: sha(C) });
  assert.equal(r3.status, 'installed');
  assert.equal(new Set([r1.fileName, r2.fileName, r3.fileName]).size, 3);
  assert.equal(names(dir).length, 3);

  // A file the USER already has with that exact name and other content is never replaced.
  const userDir = freshDir();
  fs.writeFileSync(path.join(userDir, 'Poe2Over-Fake-Strict-1-0.filter'), 'Show\n# my own edits\n');
  const ru = install(userDir);
  assert.equal(ru.status, 'installed');
  assert.notEqual(ru.fileName, 'Poe2Over-Fake-Strict-1-0.filter');
  assert.equal(
    fs.readFileSync(path.join(userDir, 'Poe2Over-Fake-Strict-1-0.filter'), 'utf8'),
    'Show\n# my own edits\n',
    "the user's file is intact",
  );
  // The hash-suffixed name is also taken by something else: the next free one is used.
  const sufDir = freshDir();
  fs.writeFileSync(path.join(sufDir, 'Poe2Over-Fake-Strict-1-0.filter'), 'x');
  fs.writeFileSync(path.join(sufDir, `Poe2Over-Fake-Strict-1-0-${sha(A).slice(0, 8)}.filter`), 'y');
  const rs = install(sufDir);
  assert.equal(rs.fileName, `Poe2Over-Fake-Strict-1-0-${sha(A).slice(0, 8)}-2.filter`);
  assert.equal(fs.readFileSync(path.join(sufDir, 'Poe2Over-Fake-Strict-1-0.filter'), 'utf8'), 'x');
  // A directory squatting the name does not break or get replaced.
  const sqDir = freshDir();
  fs.mkdirSync(path.join(sqDir, 'Poe2Over-Fake-Strict-1-0.filter'));
  assert.equal(install(sqDir).status, 'installed');
  assert.ok(fs.statSync(path.join(sqDir, 'Poe2Over-Fake-Strict-1-0.filter')).isDirectory());
  // Everything taken: a clean failure, no partial file.
  const fullDir = freshDir();
  const base = 'Poe2Over-Fake-Strict-1-0';
  const sh8 = sha(A).slice(0, 8);
  fs.writeFileSync(path.join(fullDir, `${base}.filter`), 'x');
  fs.writeFileSync(path.join(fullDir, `${base}-${sh8}.filter`), 'x');
  for (let n = 2; n <= 9; n++) fs.writeFileSync(path.join(fullDir, `${base}-${sh8}-${n}.filter`), 'x');
  assert.equal(install(fullDir).code, 'io');
  assert.equal(names(fullDir).length, 10);

  // ===================== Names are generated here and always safe =====================
  const evil = freshDir();
  for (const title of ['../../evil', 'C:\\Windows\\x', 'CON', 'NUL.txt', 'a/b\\c:d*e?f"g<h>i|j', '   ', 'Ção Épica ÀÉÎ', 'x'.repeat(500), '\u0000\u0007bad']) {
    const rr = install(evil, { title, version: '../../v 1:0' });
    assert.equal(rr.ok, true, `installs with title ${JSON.stringify(title).slice(0, 20)}`);
    assert.match(rr.fileName, /^Poe2Over-[A-Za-z0-9-]+\.filter$/);
    assert.ok(rr.fileName.length <= 80);
  }
  assert.ok(names(evil).every((n) => /^Poe2Over-[A-Za-z0-9-]+\.filter$/.test(n)), 'only safe names exist');
  assert.equal(fs.existsSync(path.join(root, 'evil')), false);
  assert.equal(lf.baseFileName('Ção Épica', '1.2'), 'Poe2Over-Cao-Epica-1-2');
  assert.equal(lf.baseFileName('', ''), 'Poe2Over-filter-v');

  // ===================== Integrity, content and folder problems =====================
  const bad = freshDir();
  assert.equal(install(bad, { sha256: sha('something else') }).code, 'integrity');
  assert.equal(install(bad, { content: '', sha256: undefined }).code, 'invalid-content');
  assert.equal(install(bad, { content: 'Show\u0000', sha256: undefined }).code, 'invalid-content');
  assert.equal(install(bad, { content: 'Show \uFFFD', sha256: undefined }).code, 'invalid-encoding');
  assert.equal(install(bad, { content: 'Show\n#' + 'a'.repeat(lf.MAX_FILTER_BYTES), sha256: undefined }).code, 'too-large');
  assert.equal(install(bad, { content: 42, sha256: undefined }).code, 'invalid-content');
  assert.deepEqual(names(bad), [], 'rejected content writes nothing');
  const missing = path.join(root, 'does', 'not', 'exist');
  assert.equal(install(missing).code, 'folder-missing');
  assert.equal(fs.existsSync(path.join(root, 'does')), false, 'the missing folder is NOT created');
  assert.equal(install(null).code, 'folder-missing');
  assert.equal(install(path.join(listDir, 'mine.filter')).code, 'folder-missing', 'a file is not a folder');

  // Permission problems: simulated, so no real folder permission is changed.
  const perm = freshDir();
  fs.writeFileSync = () => {
    throw Object.assign(new Error('denied'), { code: 'EACCES' });
  };
  assert.equal(install(perm).code, 'no-permission');
  fs.writeFileSync = () => {
    throw Object.assign(new Error('readonly'), { code: 'EROFS' });
  };
  assert.equal(install(perm).code, 'no-permission');
  fs.writeFileSync = realMethods.writeFileSync;
  assert.deepEqual(names(perm), [], 'nothing left behind after a failure');

  // File systems without hard links: falls back to an exclusive copy.
  const noLink = freshDir();
  fs.linkSync = () => {
    throw Object.assign(new Error('no links'), { code: 'EPERM' });
  };
  assert.equal(install(noLink).status, 'installed');
  fs.linkSync = realMethods.linkSync;
  assert.deepEqual(names(noLink), ['Poe2Over-Fake-Strict-1-0.filter'], 'no .part file left');
  assert.equal(fs.readFileSync(path.join(noLink, names(noLink)[0]), 'utf8'), A);

  // A file that appears between the check and the write is not replaced either.
  const race = freshDir();
  let first = true;
  fs.linkSync = (a, b) => {
    if (first) {
      first = false;
      realMethods.writeFileSync(b, 'someone else');
    }
    return realMethods.linkSync(a, b);
  };
  const rr = install(race);
  fs.linkSync = realMethods.linkSync;
  assert.equal(rr.status, 'installed');
  assert.notEqual(rr.fileName, 'Poe2Over-Fake-Strict-1-0.filter');
  assert.equal(fs.readFileSync(path.join(race, 'Poe2Over-Fake-Strict-1-0.filter'), 'utf8'), 'someone else');
  assert.ok(!names(race).some((n) => n.endsWith('.part')));

  // ===================== "Save as..." fallback =====================
  const saveDir = freshDir();
  const target = path.join(saveDir, 'chosen.filter');
  assert.deepEqual(lf.writeChosenFile(target, { content: A, sha256: sha(A) }), { ok: true, status: 'saved', fileName: 'chosen.filter' });
  assert.equal(fs.readFileSync(target, 'utf8'), A);
  // The system dialog already confirmed replacing, so a chosen existing file is replaced atomically.
  assert.equal(lf.writeChosenFile(target, { content: B, sha256: sha(B) }).ok, true);
  assert.equal(fs.readFileSync(target, 'utf8'), B);
  assert.equal(lf.writeChosenFile(path.join(saveDir, 'x.txt'), { content: A }).code, 'invalid-name');
  assert.equal(lf.writeChosenFile(target, { content: A, sha256: sha(B) }).code, 'integrity');
  assert.equal(fs.readFileSync(target, 'utf8'), B, 'a failed save keeps the previous file');
  assert.equal(lf.writeChosenFile(path.join(root, 'nope', 'x.filter'), { content: A }).code, 'folder-missing');
  assert.deepEqual(names(saveDir), ['chosen.filter']);

  console.log('LOOT FILTER INSTALL TESTS PASSED!');
} finally {
  fs.writeFileSync = realMethods.writeFileSync;
  fs.linkSync = realMethods.linkSync;
  fs.rmSync(root, { recursive: true, force: true });
}
