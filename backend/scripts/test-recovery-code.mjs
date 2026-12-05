import assert from 'node:assert/strict';
import http from 'node:http';
import { LocalSocialStore } from '../lib/local-store.ts';
import { handleApiRequest } from '../lib/router.ts';

// Synthetic fixtures only (fake names, in-memory store, nothing persisted, no real accounts).
const store = new LocalSocialStore(null);
const server = http.createServer((req, res) => void handleApiRequest(req, res, store));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function api(method, pathname, { token, body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* html or empty */
  }
  return { status: res.status, data, text };
}

const register = async (name) => {
  const r = await api('POST', '/api/auth/register', {
    body: { displayName: name, poeAccount: '' },
  });
  assert.equal(r.status, 201);
  return { id: r.data.user.id, token: r.data.token, recovery: r.data.recoveryCode };
};
const recover = (code) => api('POST', '/api/auth/recover', { body: { recoveryCode: code } });
const RC = /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/;

try {
  const owner = await register('FakeOwner');
  const other = await register('FakeOther');
  const clan = await api('POST', '/api/clans', {
    token: owner.token,
    body: { name: 'Fake Clan', tag: 'FAKE' },
  });
  assert.equal(clan.status, 201);
  const clanId = clan.data.clan.id;

  // 1. No session / bad session: refused, nothing changes.
  assert.equal((await api('POST', '/api/auth/recovery-code')).status, 401);
  assert.equal((await api('POST', '/api/auth/recovery-code', { token: 'poe2_fake' })).status, 401);
  assert.equal((await recover(owner.recovery)).status, 200, 'old code still valid after refusals');

  // recover() above rotates the session token; take the fresh one.
  const loginBefore = await recover(owner.recovery);
  const session = loginBefore.data.token;

  // 2. Account comes from the session only: a body id is ignored.
  const forged = await api('POST', '/api/auth/recovery-code', {
    token: session,
    body: { userId: other.id },
  });
  assert.equal(forged.status, 200);
  assert.match(forged.data.recoveryCode, RC);
  assert.equal((await recover(other.recovery)).status, 200, 'other account untouched');
  const fresh = forged.data.recoveryCode;

  // 3. Old code stops authenticating, the new one logs into the same account.
  assert.equal((await recover(owner.recovery)).status, 404, 'old code is dead');
  assert.notEqual(fresh, owner.recovery);

  // 4. The session that generated it is still valid.
  const prof = await api('GET', '/api/profile', { token: session });
  assert.equal(prof.status, 200, 'current session survives');
  assert.equal(prof.data.user.id, owner.id);

  // 5. New code -> same account, same clan and role.
  const again = await recover(fresh);
  assert.equal(again.status, 200);
  assert.equal(again.data.user.id, owner.id);
  const prof2 = await api('GET', '/api/profile', { token: again.data.token });
  const mine = prof2.data.clans.find((c) => c.id === clanId);
  assert.ok(mine, 'clan link preserved');
  assert.equal(mine.role, 'owner');

  // 6. The plain code is never stored.
  const dump = JSON.stringify(store.db);
  assert.ok(!dump.includes(fresh), 'new code not stored in plain text');
  assert.ok(!dump.includes(owner.recovery), 'old code not stored in plain text');

  // 7. Write failure: old hash stays valid, new code never works, account intact.
  const realPersist = store.persist;
  store.persist = () => {
    throw new Error('disk full: /secret/path');
  };
  const session2 = again.data.token;
  const failed = await api('POST', '/api/auth/recovery-code', { token: session2 });
  store.persist = realPersist;
  assert.equal(failed.status, 500);
  assert.ok(!failed.text.includes('/secret/path'), 'internal error not leaked');
  assert.equal((await recover(fresh)).status, 200, 'previous code still valid after failure');
  const prof3 = await api('GET', '/api/profile', { token: (await recover(fresh)).data.token });
  assert.ok(prof3.data.clans.some((c) => c.id === clanId && c.role === 'owner'));

  // 8. Per-user rate limit (5/hour): the 6th attempt is refused.
  const t = (await recover(fresh)).data.token;
  let last;
  for (let i = 0; i < 6; i++) last = await api('POST', '/api/auth/recovery-code', { token: t });
  assert.equal(last.status, 429);

  console.log('test-recovery-code: OK');
} finally {
  server.close();
}
