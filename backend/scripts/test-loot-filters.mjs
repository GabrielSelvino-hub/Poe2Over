import assert from 'node:assert/strict';
import http from 'node:http';
import { LocalSocialStore } from '../lib/local-store.ts';
import {
  MAX_FILTERS_PER_USER,
  MAX_FILTER_BYTES,
  MAX_REVISIONS_PER_FILTER,
  LootFilterError,
  checkFilterContent,
} from '../lib/loot-filter-policy.ts';
import { handleApiRequest } from '../lib/router.ts';

// Synthetic fixtures only: fake names, in-memory store (nothing persisted), local server on a random port.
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
    /* empty or html */
  }
  return { status: res.status, data, text };
}

const register = async (name) => {
  const r = await api('POST', '/api/auth/register', { body: { displayName: name, poeAccount: '' } });
  assert.equal(r.status, 201);
  return { id: r.data.user.id, token: r.data.token };
};

const FILTER_A = 'Show\n  BaseType "Fake Base"\n  SetFontSize 40\n\nHide\n';
const meta = (over = {}) => ({
  title: 'Fake Filter',
  description: '',
  filterVersion: '1.0',
  league: '',
  patch: '',
  credits: '',
  thirdParty: false,
  content: FILTER_A,
  ...over,
});

try {
  // ===================== Content policy (pure) =====================
  assert.equal(checkFilterContent(FILTER_A).ok, true);
  assert.equal(checkFilterContent('show\r\n  BaseType "X"\r\n').ok, true, 'case-insensitive, CRLF');
  assert.equal(checkFilterContent('Minimal\n').ok, true);
  assert.equal(checkFilterContent('').code, 'empty');
  assert.equal(checkFilterContent('   \n').code, 'empty');
  assert.equal(checkFilterContent(42).code, 'empty');
  assert.equal(checkFilterContent('Show\u0000\n').code, 'binary', 'NUL byte');
  assert.equal(checkFilterContent('PK\u0003\u0004zipdata Show').code, 'binary', 'zip header');
  assert.equal(checkFilterContent('Show\n  # bad � char\n').code, 'invalid-encoding');
  assert.equal(checkFilterContent('Show\n  # lone \uD800 surrogate\n').code, 'invalid-encoding');
  assert.equal(checkFilterContent('just some notes\nnothing here\n').code, 'not-filter');
  assert.equal(checkFilterContent('# Show only in a comment\n').code, 'not-filter');
  const imp = checkFilterContent('Show\nImport "other.filter"\n');
  assert.equal(imp.code, 'external-dependency');
  assert.equal(imp.line, 2);
  assert.equal(checkFilterContent('  import "x.filter" Optional\nShow\n').code, 'external-dependency');
  assert.equal(
    checkFilterContent('Show\n  CustomAlertSound "my.mp3"\n').code,
    'external-dependency',
  );
  assert.equal(checkFilterContent('Show\n  CustomAlertSoundOptional "my.mp3"\n').ok, false);
  assert.equal(
    checkFilterContent('Show\n  # Import "ignored.filter" in a comment\n  PlayAlertSound 1\n').ok,
    true,
    'comments and built-in sounds are fine',
  );
  assert.equal(
    checkFilterContent('Show\n  BaseType "Import Sound"\n').ok,
    true,
    'a string that merely contains the word is fine',
  );
  assert.equal(
    checkFilterContent('Show\n' + '#'.repeat(MAX_FILTER_BYTES)).code,
    'too-large',
    'size limit',
  );
  // The limit is in UTF-8 BYTES, not characters.
  const fits = 'Show\n#' + 'a'.repeat(MAX_FILTER_BYTES - 10);
  assert.equal(checkFilterContent(fits).ok, true);
  assert.equal(checkFilterContent('Show\n#' + 'ã'.repeat(MAX_FILTER_BYTES / 2)).code, 'too-large');
  const utf8 = checkFilterContent('Show\n  # Olá ação ✓\n');
  assert.equal(utf8.ok, true);
  assert.equal(utf8.sizeBytes, Buffer.byteLength('Show\n  # Olá ação ✓\n', 'utf8'));
  assert.match(utf8.sha256, /^[0-9a-f]{64}$/);

  // ===================== Actors =====================
  const owner = await register('FakeOwner');
  const member = await register('FakeMember');
  const ex = await register('FakeExMember');
  const outsider = await register('FakeOutsider');

  const cx = await api('POST', '/api/clans', { token: owner.token, body: { name: 'Fake Clan X', tag: 'FKX' } });
  const clanX = cx.data.clan.id;
  const cy = await api('POST', '/api/clans', { token: outsider.token, body: { name: 'Fake Clan Y', tag: 'FKY' } });
  const clanY = cy.data.clan.id;
  for (const u of [member, ex]) {
    assert.equal(
      (await api('POST', '/api/clans/join', { token: u.token, body: { code: cx.data.invite.code } })).status,
      200,
    );
  }
  // The owner of filters also belongs to clan Y (two clans).
  assert.equal(
    (await api('POST', '/api/clans/join', { token: owner.token, body: { code: cy.data.invite.code } })).status,
    200,
  );

  const listOf = (token, clanId, userId) =>
    api('GET', `/api/clans/${clanId}/members/${userId}/loot-filters`, { token });
  const download = (token, clanId, filterId) =>
    api('GET', `/api/clans/${clanId}/loot-filters/${filterId}/download`, { token });
  const publish = (token, filterId, clanId, body = {}) =>
    api('PUT', `/api/loot-filters/${filterId}/publications/${clanId}`, { token, body });
  const unpublish = (token, filterId, clanId) =>
    api('DELETE', `/api/loot-filters/${filterId}/publications/${clanId}`, { token });

  // ===================== Authentication & upload validation =====================
  assert.equal((await api('GET', '/api/loot-filters')).status, 401);
  assert.equal((await api('POST', '/api/loot-filters', { body: meta() })).status, 401);
  for (const bad of [
    meta({ content: '' }),
    meta({ content: 'Show\u0000' }),
    meta({ content: 'Show\nImport "x.filter"\n' }),
    meta({ content: 'hello world' }),
    meta({ title: 'x' }),
    meta({ title: 'Bad\u0007Title' }),
    meta({ filterVersion: '' }),
    meta({ league: 'L'.repeat(65) }),
  ]) {
    assert.equal((await api('POST', '/api/loot-filters', { token: owner.token, body: bad })).status, 400);
  }
  const tooBig = await api('POST', '/api/loot-filters', {
    token: owner.token,
    body: meta({ content: 'Show\n#' + 'a'.repeat(MAX_FILTER_BYTES + 100) }),
  });
  assert.equal(tooBig.status, 413);
  assert.equal(store.db.lootFilters.length, 0, 'rejected uploads store nothing');

  // ===================== Private by default =====================
  const created = await api('POST', '/api/loot-filters', {
    token: owner.token,
    body: meta({ title: 'Fake Strict', content: 'Show\n  # Olá ação ✓\n' }),
  });
  assert.equal(created.status, 201);
  const f1 = created.data.filter;
  assert.equal(f1.revisions.length, 1);
  assert.equal(f1.revisions[0].revision, 1);
  assert.equal(f1.publications.length, 0, 'saving never publishes');
  assert.equal(f1.revisions[0].sizeBytes, Buffer.byteLength('Show\n  # Olá ação ✓\n', 'utf8'));
  assert.ok(!('content' in f1.revisions[0]), 'library metadata never carries the text');

  assert.equal((await listOf(member.token, clanX, owner.id)).data.filters.length, 0, 'private is invisible');
  assert.equal((await download(member.token, clanX, f1.id)).status, 404, 'private cannot be downloaded');
  assert.equal((await api('GET', '/api/loot-filters', { token: member.token })).data.filters.length, 0);
  assert.equal((await api('GET', '/api/loot-filters', { token: owner.token })).data.filters.length, 1);

  // ===================== Publish: only the owner, only to own clans =====================
  assert.equal((await publish(member.token, f1.id, clanX)).status, 404, 'not the owner');
  assert.equal((await publish(owner.token, f1.id, 'ffffffff-ffff-4fff-8fff-ffffffffffff')).status, 403, 'not a member');
  assert.equal((await publish(outsider.token, f1.id, clanX)).status, 403, 'outsider cannot publish into X');
  assert.equal((await publish(owner.token, '00000000-0000-4000-8000-000000000000', clanX)).status, 404);
  assert.equal(
    (await publish(owner.token, f1.id, clanX, { revisionId: '00000000-0000-4000-8000-000000000000' })).status,
    404,
    'unknown revision',
  );
  assert.equal((await publish(owner.token, f1.id, clanX)).status, 200);

  // Visible to a current member of THIS clan, with the exact text; not to outsiders or other clans.
  const seen = await listOf(member.token, clanX, owner.id);
  assert.equal(seen.status, 200);
  assert.equal(seen.data.filters.length, 1);
  assert.equal(seen.data.filters[0].ownerName, 'FakeOwner');
  assert.ok(!seen.text.includes('Olá'), 'listing carries no text');
  const dl = await download(member.token, clanX, f1.id);
  assert.equal(dl.status, 200);
  assert.equal(dl.data.content, 'Show\n  # Olá ação ✓\n');
  assert.equal(dl.data.filter.revision.sha256, f1.revisions[0].sha256);
  assert.equal((await listOf(outsider.token, clanX, owner.id)).status, 403);
  assert.equal((await download(outsider.token, clanX, f1.id)).status, 403);
  assert.equal((await download(undefined, clanX, f1.id)).status, 401);
  // Published in X only: clan Y shows nothing of it and cannot download it.
  assert.equal((await listOf(outsider.token, clanY, owner.id)).data.filters.length, 0);
  assert.equal((await download(outsider.token, clanY, f1.id)).status, 404);
  // The member cannot touch the owner's filter.
  assert.equal((await unpublish(member.token, f1.id, clanX)).status, 404);
  assert.equal((await api('DELETE', `/api/loot-filters/${f1.id}`, { token: member.token })).status, 404);
  assert.equal(
    (await api('POST', `/api/loot-filters/${f1.id}/revisions`, { token: member.token, body: meta() })).status,
    404,
  );

  // ===================== Only publications of THAT clan =====================
  const second = await api('POST', '/api/loot-filters', {
    token: owner.token,
    body: meta({ title: 'Fake Only Y', content: 'Hide\n' }),
  });
  const f2 = second.data.filter;
  assert.equal((await publish(owner.token, f2.id, clanY)).status, 200);
  assert.deepEqual(
    (await listOf(member.token, clanX, owner.id)).data.filters.map((f) => f.title),
    ['Fake Strict'],
  );
  assert.deepEqual(
    (await listOf(outsider.token, clanY, owner.id)).data.filters.map((f) => f.title),
    ['Fake Only Y'],
  );
  assert.equal((await listOf(member.token, clanY, owner.id)).status, 403, 'X member cannot read Y');
  // Titles may repeat: two filters with the same title stay distinct.
  const dup = await api('POST', '/api/loot-filters', { token: owner.token, body: meta({ title: 'Fake Strict' }) });
  assert.notEqual(dup.data.filter.id, f1.id);
  assert.equal((await api('GET', '/api/loot-filters', { token: owner.token })).data.filters.length, 3);

  // ===================== Revisions are immutable; publishing is explicit =====================
  const rev2Body = meta({ filterVersion: '1.1', content: 'Show\n  # v1.1\n' });
  const r2 = await api('POST', `/api/loot-filters/${f1.id}/revisions`, { token: owner.token, body: rev2Body });
  assert.equal(r2.status, 201);
  assert.equal(r2.data.filter.revisions[0].revision, 2);
  assert.equal(r2.data.filter.revisions.length, 2);
  const stillOld = await listOf(member.token, clanX, owner.id);
  assert.equal(stillOld.data.filters.find((f) => f.title === 'Fake Strict').revision.revision, 1, 'no silent update');
  assert.equal((await download(member.token, clanX, f1.id)).data.content, 'Show\n  # Olá ação ✓\n');
  // Same text and metadata again: recognised by hash, no new revision.
  const same = await api('POST', `/api/loot-filters/${f1.id}/revisions`, { token: owner.token, body: rev2Body });
  assert.equal(same.data.filter.revisions.length, 2);
  // Same text but a different declared version is a real new revision.
  const meta2 = await api('POST', `/api/loot-filters/${f1.id}/revisions`, {
    token: owner.token,
    body: { ...rev2Body, filterVersion: '1.2' },
  });
  assert.equal(meta2.data.filter.revisions.length, 3);
  // Publish an older revision on purpose, then the newest.
  const oldRevId = r2.data.filter.revisions[1].id;
  assert.equal((await publish(owner.token, f1.id, clanX, { revisionId: oldRevId })).status, 200);
  assert.equal((await download(member.token, clanX, f1.id)).data.filter.revision.revision, 1);
  assert.equal((await publish(owner.token, f1.id, clanX)).status, 200);
  assert.equal((await download(member.token, clanX, f1.id)).data.filter.revision.revision, 3);
  assert.equal(
    (await api('GET', '/api/loot-filters', { token: owner.token })).data.filters.find((f) => f.id === f1.id)
      .publications.length,
    1,
    'one publication per clan',
  );
  // A revision of one filter cannot be published under another filter.
  assert.equal(
    (await publish(owner.token, f2.id, clanY, { revisionId: oldRevId })).status,
    404,
    'foreign revision id',
  );

  // ===================== Third-party filters need credits and confirmation =====================
  const tp = await api('POST', '/api/loot-filters', {
    token: owner.token,
    body: meta({ title: 'Fake Third', thirdParty: true, content: 'Show\n  # third\n' }),
  });
  assert.equal(tp.status, 201, 'saving privately needs no confirmation');
  const tpId = tp.data.filter.id;
  assert.equal((await publish(owner.token, tpId, clanX)).status, 400, 'no credits, no confirmation');
  const tpCred = await api('POST', `/api/loot-filters/${tpId}/revisions`, {
    token: owner.token,
    body: meta({ thirdParty: true, credits: 'Fake Author', content: 'Show\n  # third\n' }),
  });
  assert.equal(tpCred.status, 201);
  assert.equal((await publish(owner.token, tpId, clanX)).status, 400, 'credits but not confirmed');
  assert.equal((await publish(owner.token, tpId, clanX, { redistributionConfirmed: true })).status, 200);
  assert.equal(
    (await listOf(member.token, clanX, owner.id)).data.filters.find((f) => f.title === 'Fake Third').revision.credits,
    'Fake Author',
  );

  // ===================== Unshare =====================
  assert.equal((await unpublish(owner.token, f1.id, clanX)).status, 200);
  assert.equal((await unpublish(owner.token, f1.id, clanX)).status, 404, 'already unshared');
  assert.ok(!(await listOf(member.token, clanX, owner.id)).data.filters.some((f) => f.title === 'Fake Strict'));
  assert.equal((await download(member.token, clanX, f1.id)).status, 404, 'revoked download fails');
  assert.equal(
    (await api('GET', '/api/loot-filters', { token: owner.token })).data.filters.find((f) => f.id === f1.id)
      .revisions.length,
    3,
    'unsharing keeps the private library intact',
  );
  assert.equal((await publish(owner.token, f1.id, clanX)).status, 200, 'can share again explicitly');

  // ===================== Delete =====================
  assert.equal((await api('DELETE', `/api/loot-filters/${f2.id}`, { token: owner.token })).status, 200);
  assert.equal((await api('DELETE', `/api/loot-filters/${f2.id}`, { token: owner.token })).status, 404);
  assert.equal((await download(outsider.token, clanY, f2.id)).status, 404);
  assert.equal(store.db.lootFilterRevisions.filter((r) => r.filterId === f2.id).length, 0);

  // ===================== A member who leaves loses access, and their shares disappear =====================
  const exF = await api('POST', '/api/loot-filters', {
    token: ex.token,
    body: meta({ title: 'Fake Ex Filter', content: 'Show\n  # ex\n' }),
  });
  const exFid = exF.data.filter.id;
  assert.equal((await publish(ex.token, exFid, clanX)).status, 200);
  assert.equal((await download(member.token, clanX, exFid)).status, 200);
  assert.equal((await download(ex.token, clanX, f1.id)).status, 200, 'still a member: allowed');

  assert.equal((await api('DELETE', `/api/clans/${clanX}`, { token: ex.token })).status, 200);
  // As a reader: rejected everywhere.
  assert.equal((await listOf(ex.token, clanX, owner.id)).status, 403);
  assert.equal((await download(ex.token, clanX, f1.id)).status, 403);
  // As an author: hidden from the clan, cannot be downloaded.
  assert.equal((await listOf(member.token, clanX, ex.id)).data.filters.length, 0);
  assert.equal((await download(member.token, clanX, exFid)).status, 404);
  // The ex-member cannot publish into the clan any more.
  assert.equal((await publish(ex.token, exFid, clanX)).status, 403);
  // Rejoining does not restore the publication.
  assert.equal(
    (await api('POST', '/api/clans/join', { token: ex.token, body: { code: cx.data.invite.code } })).status,
    200,
  );
  assert.equal((await listOf(member.token, clanX, ex.id)).data.filters.length, 0, 'not republished automatically');
  assert.equal((await download(member.token, clanX, exFid)).status, 404);
  // The ex-member's private library is untouched.
  assert.equal(
    (await api('GET', '/api/loot-filters', { token: ex.token })).data.filters.find((f) => f.id === exFid).publications
      .length,
    0,
  );

  // Defense in depth: even if a stale publication row survived, a non-member author is never served.
  store.db.lootFilterPublications.push({
    clanId: clanY,
    filterId: exFid,
    revisionId: store.db.lootFilterRevisions.find((r) => r.filterId === exFid).id,
    publishedAt: new Date().toISOString(),
  });
  assert.equal((await listOf(outsider.token, clanY, ex.id)).data.filters.length, 0, 'author not in clan Y');
  assert.equal((await download(outsider.token, clanY, exFid)).status, 404);

  // ===================== Library and revision limits (store level) =====================
  const filler = await store.registerUser('FakeFiller', '');
  for (let i = 0; i < MAX_FILTERS_PER_USER; i++) {
    await store.createLootFilter(filler.user.id, { ...meta({ title: `Fake ${i + 10}` }), content: `Show\n# ${i}\n` });
  }
  await assert.rejects(
    store.createLootFilter(filler.user.id, meta({ title: 'Fake Over' })),
    (e) => e instanceof LootFilterError && e.status === 409,
  );
  const one = (await store.listOwnLootFilters(filler.user.id))[0];
  for (let i = 1; i < MAX_REVISIONS_PER_FILTER; i++) {
    await store.addLootFilterRevision(filler.user.id, one.id, { ...meta(), content: `Show\n# rev ${i}\n` });
  }
  await assert.rejects(
    store.addLootFilterRevision(filler.user.id, one.id, { ...meta(), content: 'Show\n# one too many\n' }),
    (e) => e instanceof LootFilterError && e.status === 409,
  );
  // The store re-validates on its own (it does not rely on the router).
  await assert.rejects(
    store.addLootFilterRevision(filler.user.id, one.id, { ...meta(), content: 'Import "x"' }),
    (e) => e instanceof LootFilterError,
  );
  // The limit is per user.
  assert.equal((await api('POST', '/api/loot-filters', { token: member.token, body: meta() })).status, 201);

  // ===================== Download rate limit =====================
  let limited = false;
  for (let i = 0; i < 70 && !limited; i++) {
    limited = (await download(member.token, clanX, f1.id)).status === 429;
  }
  assert.ok(limited, 'downloads are rate limited');

  console.log('LOOT FILTER API TESTS PASSED!');
} finally {
  server.close();
}
