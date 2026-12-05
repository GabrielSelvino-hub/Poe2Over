import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
  return { id: r.data.user.id, token: r.data.token, shareCode: r.data.user.shareCode };
};
const codesOf = (r) => (r.data.invites ?? []).map((i) => i.code).sort();

try {
  const owner = await register('FakeOwner');
  const officer = await register('FakeOfficer');
  const member = await register('FakeMember');
  const outsider = await register('FakeOutsider');

  const c1 = await api('POST', '/api/clans', {
    token: owner.token,
    body: { name: 'Fake Clan', tag: 'FAKE' },
  });
  assert.equal(c1.status, 201);
  const clanId = c1.data.clan.id;
  const code1 = c1.data.invite.code;
  assert.equal(c1.data.clan.inviteVisibleToMembers, false, 'new clans hide the code by default');

  // The outsider owns another clan: isolation checks use it.
  const c2 = await api('POST', '/api/clans', {
    token: outsider.token,
    body: { name: 'Other Clan', tag: 'OTHR' },
  });
  const otherClanId = c2.data.clan.id;

  // Legitimately received invite: join works.
  assert.equal(
    (await api('POST', '/api/clans/join', { token: member.token, body: { code: code1 } })).status,
    200,
  );
  assert.equal(
    (await api('POST', '/api/clans/join', { token: officer.token, body: { code: code1 } })).status,
    200,
  );

  // --- Default: plain member never sees the code anywhere ---
  const everywhere = async (token) => {
    const paths = [
      `/api/clans/${clanId}`,
      `/api/clans/${clanId}/invites`,
      `/api/clans/${clanId}/compare`,
      `/api/clans/${clanId}/ranking?metric=composite`,
      '/api/profile',
      '/api/clans',
    ];
    const out = [];
    for (const p of paths) out.push(await api('GET', p, { token }));
    return out;
  };
  for (const r of await everywhere(member.token)) {
    assert.ok(
      !r.text.includes(code1),
      `plain member response leaked the invite code (${r.status})`,
    );
  }
  assert.equal(
    (await api('GET', `/api/clans/${clanId}`, { token: member.token })).data.invites.length,
    0,
  );
  assert.equal(
    (await api('GET', `/api/clans/${clanId}/invites`, { token: member.token })).status,
    403,
  );
  assert.equal(
    (await api('POST', `/api/clans/${clanId}/invites`, { token: member.token, body: {} })).status,
    403,
  );
  assert.equal(
    (await api('DELETE', `/api/clans/${clanId}/invites/${code1}`, { token: member.token })).status,
    403,
  );

  // Existing clan created before the option existed (field absent) stays hidden.
  delete store.db.clans.find((c) => c.id === clanId).inviteVisibleToMembers;
  assert.equal(
    (await api('GET', `/api/clans/${clanId}`, { token: member.token })).data.invites.length,
    0,
  );

  // --- Officer designation: only the owner, ownership never moves ---
  assert.equal(
    (await api('POST', `/api/clans/${clanId}/invites`, { token: officer.token, body: {} })).status,
    403,
    'not an officer yet',
  );
  const roleUrl = (uid) => `/api/clans/${clanId}/members/${uid}`;
  assert.equal(
    (await api('PATCH', roleUrl(officer.id), { token: member.token, body: { role: 'officer' } }))
      .status,
    403,
  );
  assert.equal(
    (await api('PATCH', roleUrl(officer.id), { token: officer.token, body: { role: 'officer' } }))
      .status,
    403,
    'cannot self-promote',
  );
  assert.equal(
    (await api('PATCH', roleUrl(owner.id), { token: owner.token, body: { role: 'member' } }))
      .status,
    404,
    'owner row untouched',
  );
  assert.equal(
    (await api('PATCH', roleUrl(officer.id), { token: owner.token, body: { role: 'owner' } }))
      .status,
    400,
    'no ownership transfer',
  );
  assert.equal(
    (await api('PATCH', roleUrl(officer.id), { token: owner.token, body: { role: 'officer' } }))
      .status,
    200,
  );
  assert.equal(store.db.clans.find((c) => c.id === clanId).ownerId, owner.id);

  // --- Officer: sees, creates (does NOT revoke the existing one), cannot revoke/rotate/toggle ---
  assert.deepEqual(
    codesOf(await api('GET', `/api/clans/${clanId}/invites`, { token: officer.token })),
    [code1],
  );
  const made = await api('POST', `/api/clans/${clanId}/invites`, {
    token: officer.token,
    body: {},
  });
  assert.equal(made.status, 201);
  const code2 = made.data.invite.code;
  assert.deepEqual(
    codesOf(await api('GET', `/api/clans/${clanId}`, { token: officer.token })),
    [code1, code2].sort(),
  );
  assert.equal(
    (await api('DELETE', `/api/clans/${clanId}/invites/${code1}`, { token: officer.token })).status,
    403,
  );
  assert.equal(
    (await api('POST', `/api/clans/${clanId}/invites/${code1}/rotate`, { token: officer.token }))
      .status,
    403,
  );
  const vis = (token, v) =>
    api('PUT', `/api/clans/${clanId}/invite-visibility`, { token, body: { visibleToMembers: v } });
  assert.equal((await vis(officer.token, true)).status, 403);
  assert.equal((await vis(member.token, true)).status, 403);
  // The personal share code is a different thing and is not hidden by this policy.
  const det = await api('GET', `/api/clans/${clanId}`, { token: member.token });
  assert.ok(det.data.members.some((m) => m.shareCode === member.shareCode));
  assert.ok(![code1, code2].includes(member.shareCode));

  // --- Owner option on: members see ACTIVE codes only, still cannot manage ---
  assert.equal((await vis(owner.token, true)).status, 200);
  assert.deepEqual(
    codesOf(await api('GET', `/api/clans/${clanId}`, { token: member.token })),
    [code1, code2].sort(),
  );
  assert.deepEqual(
    codesOf(await api('GET', `/api/clans/${clanId}/invites`, { token: member.token })),
    [code1, code2].sort(),
  );
  assert.equal(
    (await api('POST', `/api/clans/${clanId}/invites`, { token: member.token, body: {} })).status,
    403,
  );
  assert.equal(
    (await api('DELETE', `/api/clans/${clanId}/invites/${code1}`, { token: member.token })).status,
    403,
  );
  // Expired and used-up codes are not shown to plain members.
  store.db.invites.find((i) => i.code === code2).expiresAt = new Date(
    Date.now() - 1000,
  ).toISOString();
  assert.deepEqual(codesOf(await api('GET', `/api/clans/${clanId}`, { token: member.token })), [
    code1,
  ]);
  const used = await api('POST', `/api/clans/${clanId}/invites`, {
    token: owner.token,
    body: { maxUses: 1 },
  });
  store.db.invites.find((i) => i.code === used.data.invite.code).usesCount = 1;
  assert.deepEqual(codesOf(await api('GET', `/api/clans/${clanId}`, { token: member.token })), [
    code1,
  ]);
  // Expired invite cannot be used to join.
  const joiner = await register('FakeJoiner');
  assert.notEqual(
    (await api('POST', '/api/clans/join', { token: joiner.token, body: { code: code2 } })).status,
    200,
  );

  // --- Isolation: another clan's owner cannot read or touch this clan's invites ---
  assert.equal(
    (await api('GET', `/api/clans/${clanId}/invites`, { token: outsider.token })).status,
    403,
  );
  assert.equal((await api('GET', `/api/clans/${clanId}`, { token: outsider.token })).status, 403);
  assert.equal(
    (await api('DELETE', `/api/clans/${otherClanId}/invites/${code1}`, { token: outsider.token }))
      .status,
    404,
    'code of another clan is not revocable here',
  );
  assert.equal(
    (
      await api('POST', `/api/clans/${otherClanId}/invites/${code1}/rotate`, {
        token: outsider.token,
      })
    ).status,
    404,
  );
  assert.equal(store.db.invites.find((i) => i.code === code1).revoked, false);

  // --- Owner rotates: old code dies, new code works, old code cannot join ---
  const rot = await api('POST', `/api/clans/${clanId}/invites/${code1}/rotate`, {
    token: owner.token,
  });
  assert.equal(rot.status, 201);
  const code4 = rot.data.invite.code;
  assert.notEqual(code4, code1);
  assert.equal(store.db.invites.find((i) => i.code === code1).revoked, true);
  const afterRotate = await api('GET', `/api/clans/${clanId}`, { token: member.token });
  assert.ok(!afterRotate.text.includes(`"${code1}"`), 'revoked code is not shown to members');
  assert.ok(codesOf(afterRotate).includes(code4));
  assert.notEqual(
    (await api('POST', '/api/clans/join', { token: joiner.token, body: { code: code1 } })).status,
    200,
    'old code after rotation',
  );
  assert.equal(
    (await api('POST', '/api/clans/join', { token: joiner.token, body: { code: code4 } })).status,
    200,
  );
  // Owner revokes an active one; a code that does not belong to the clan is a 404, not a silent success.
  assert.equal(
    (await api('DELETE', `/api/clans/${clanId}/invites/${code4}`, { token: owner.token })).status,
    200,
  );
  assert.equal(
    (await api('DELETE', `/api/clans/${clanId}/invites/ZZZZ`, { token: owner.token })).status,
    404,
  );

  // --- Demoted officer loses access immediately; option off hides everything again ---
  assert.equal(
    (await api('PATCH', roleUrl(officer.id), { token: owner.token, body: { role: 'member' } }))
      .status,
    200,
  );
  assert.equal(
    (await api('POST', `/api/clans/${clanId}/invites`, { token: officer.token, body: {} })).status,
    403,
  );
  assert.equal((await vis(owner.token, false)).status, 200);
  assert.equal(
    (await api('GET', `/api/clans/${clanId}/invites`, { token: officer.token })).status,
    403,
  );
  for (const r of await everywhere(officer.token)) {
    for (const c of [code1, code2, code4])
      assert.ok(!r.text.includes(c), 'demoted officer response leaked an invite code');
  }
  assert.ok(
    (await api('GET', `/api/clans/${clanId}`, { token: owner.token })).data.invites.length > 0,
    'owner still sees them',
  );

  // =========== Multi-character gear (additive, rename-safe, no duplicates, no mixing) ===========
  const gearOf = (itemName, at) => ({
    slots: {
      helm: {
        slot: 'helm',
        name: itemName,
        base: 'Fake Helm',
        itemClass: 'Helmets',
        rarity: 'Rare',
        mods: [],
        capturedAt: at,
      },
    },
    summary: { weaponDps: 0, avgItemLevel: 80, uniqueCount: 0, rareCount: 1, totalSlotsFilled: 1 },
    capturedAt: at,
  });
  const ch = (name, profileId) => ({
    profileId,
    name,
    className: 'Ranger',
    level: 80,
    league: 'Standard',
    playedSecsTotal: 100,
    deathsTotal: 0,
    currentGold: 0,
    maxGold: 0,
  });
  const P1 = crypto.randomUUID();
  const P2 = crypto.randomUUID();
  const t1 = '2026-12-01T10:00:00.000Z';
  const t2 = '2026-12-02T10:00:00.000Z';
  const payload = (n2) => ({
    character: ch('FakeAlpha', P1),
    gear: gearOf('Alpha Helm', t1),
    gearProfiles: [
      {
        profileId: P2,
        name: n2,
        className: 'Witch',
        level: 70,
        league: 'Standard',
        gear: gearOf('Beta Helm', t2),
      },
    ],
  });
  assert.equal(
    (await api('POST', '/api/sync', { token: member.token, body: payload('FakeBeta') })).status,
    200,
  );
  assert.equal(
    (await api('POST', '/api/sync', { token: member.token, body: payload('FakeBeta') })).status,
    200,
    'repeat sync',
  );
  const memberView = async () =>
    (await api('GET', `/api/clans/${clanId}`, { token: owner.token })).data.members.find(
      (m) => m.userId === member.id,
    );
  let mv = await memberView();
  assert.deepEqual(mv.characters.map((c) => c.character.name).sort(), ['FakeAlpha', 'FakeBeta']);
  assert.equal(
    store.db.gear.filter((g) => g.snapshot.capturedAt === t2).length,
    1,
    'repeat sync does not duplicate snapshots',
  );
  assert.equal(
    mv.character.name,
    'FakeAlpha',
    'legacy character/gear fields keep pointing at the live character',
  );
  assert.equal(mv.gear.slots.helm.name, 'Alpha Helm');
  const betaId = mv.characters.find((c) => c.character.name === 'FakeBeta').character.id;
  // Rename: same row, same id, no extra character, gear stays attached to the renamed one.
  assert.equal(
    (await api('POST', '/api/sync', { token: member.token, body: payload('FakeBetaRenamed') }))
      .status,
    200,
  );
  mv = await memberView();
  assert.deepEqual(mv.characters.map((c) => c.character.name).sort(), [
    'FakeAlpha',
    'FakeBetaRenamed',
  ]);
  assert.equal(
    mv.characters.find((c) => c.character.name === 'FakeBetaRenamed').character.id,
    betaId,
  );
  assert.equal(
    mv.characters.find((c) => c.character.name === 'FakeBetaRenamed').gear.slots.helm.name,
    'Beta Helm',
  );
  // A legacy client (no profile id) syncing the same name adopts the row instead of creating a duplicate.
  const legacy = {
    character: ch('FakeAlpha', undefined),
    gear: gearOf('Alpha Helm 2', '2026-12-03T10:00:00.000Z'),
  };
  assert.equal((await api('POST', '/api/sync', { token: member.token, body: legacy })).status, 200);
  mv = await memberView();
  assert.equal(mv.characters.length, 2);
  // Another user's data is never touched by the same profile id.
  const other = await api('POST', '/api/sync', {
    token: officer.token,
    body: { character: ch('FakeAlpha', P1), gear: gearOf('Officer Helm', t1) },
  });
  assert.equal(other.status, 200);
  mv = await memberView();
  assert.equal(
    mv.characters.find((c) => c.character.name === 'FakeAlpha').gear.slots.helm.name,
    'Alpha Helm 2',
  );

  console.log('INVITE POLICY + MULTI-CHARACTER GEAR API TESTS PASSED!');
} finally {
  server.close();
}
