// Which game log is followed: Client.txt (full history) wins over LatestClient.txt (current session only).
// Run: npm run test:log-paths
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { findClientLogs, rankClientLogs } = require('../main/src/host-files/poe-paths.cjs');

let checked = 0;
let errors = 0;
const test = (name, fn) => {
  checked++;
  try {
    fn();
  } catch (err) {
    errors++;
    console.error(`FALHOU: ${name}\n  ${err.message}`);
  }
};

const A = path.join('C:\\', 'Games', 'Path of Exile 2', 'logs');
const B = path.join('D:\\', 'SteamLibrary', 'steamapps', 'common', 'Path of Exile 2', 'logs');
const entry = (dir, name, mtime) => ({ file: path.join(dir, name), mtime, size: 1 });
const names = (list) => list.map((f) => f.file);

test('same folder, same time: Client.txt comes first', () => {
  const out = rankClientLogs([entry(A, 'LatestClient.txt', 1000), entry(A, 'Client.txt', 1000)]);
  assert.deepEqual(names(out), [path.join(A, 'Client.txt'), path.join(A, 'LatestClient.txt')]);
});

test('same folder: Client.txt wins even when LatestClient.txt is a bit newer', () => {
  const out = rankClientLogs([entry(A, 'LatestClient.txt', 2000), entry(A, 'Client.txt', 1990)]);
  assert.equal(out[0].file, path.join(A, 'Client.txt'));
});

const DAY = 24 * 60 * 60 * 1000;

test('same folder: a Client.txt left over for more than a day loses to the live LatestClient.txt', () => {
  const out = rankClientLogs([entry(A, 'Client.txt', 0), entry(A, 'LatestClient.txt', DAY + 1)]);
  assert.equal(out[0].file, path.join(A, 'LatestClient.txt'));
});

test('same folder: exactly one day older still keeps Client.txt first', () => {
  const out = rankClientLogs([entry(A, 'Client.txt', 0), entry(A, 'LatestClient.txt', DAY)]);
  assert.equal(out[0].file, path.join(A, 'Client.txt'));
});

test('only LatestClient.txt: it is still used as a fallback', () => {
  const out = rankClientLogs([entry(A, 'LatestClient.txt', 1000)]);
  assert.equal(out[0].file, path.join(A, 'LatestClient.txt'));
});

test('two installs: the folder with the newest activity wins, then Client.txt inside it', () => {
  const out = rankClientLogs([
    entry(A, 'Client.txt', 500),
    entry(B, 'LatestClient.txt', 3000),
    entry(B, 'Client.txt', 3000),
  ]);
  assert.deepEqual(names(out), [path.join(B, 'Client.txt'), path.join(B, 'LatestClient.txt'), path.join(A, 'Client.txt')]);
});

test('an install with only LatestClient.txt still wins when it is the most recent', () => {
  const out = rankClientLogs([entry(A, 'Client.txt', 500), entry(B, 'LatestClient.txt', 3000)]);
  assert.equal(out[0].file, path.join(B, 'LatestClient.txt'));
});

test('ranking does not change the list it receives', () => {
  const list = [entry(A, 'LatestClient.txt', 1000), entry(A, 'Client.txt', 1000)];
  const before = names(list);
  rankClientLogs(list);
  assert.deepEqual(names(list), before);
});

test('real files on disk: Client.txt is picked over LatestClient.txt in the same logs folder', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gde-logs-'));
  try {
    const logs = path.join(root, 'logs');
    fs.mkdirSync(logs);
    const latest = path.join(logs, 'LatestClient.txt');
    const client = path.join(logs, 'Client.txt');
    fs.writeFileSync(client, 'old session\n');
    fs.writeFileSync(latest, 'new session\n');
    const when = new Date();
    fs.utimesSync(client, when, when);
    fs.utimesSync(latest, when, when);
    const found = findClientLogs([root]);
    assert.equal(found.length, 2);
    assert.equal(found[0].file, client);
    fs.rmSync(client);
    assert.equal(findClientLogs([root])[0].file, latest);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

console.log(errors ? `\n${errors} de ${checked} testes falharam.` : `log do jogo: ${checked} testes OK`);
process.exit(errors ? 1 : 0);
