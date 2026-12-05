import assert from 'node:assert/strict';
import {
  FILTER_MAX_BYTES,
  canOfferFallback,
  emptyDraft,
  filterErrorKey,
  formatBytes,
  gameListName,
  latestRevision,
  shareState,
  sharedRevisionNumber,
  suggestTitle,
  toUploadBody,
  validateDraft,
} from '../src/app/features/clan/loot-filters.ts';

// Synthetic fixtures only (fake ids and names, nothing is read from disk or the network).
const draft = (over = {}) => ({
  ...emptyDraft('Fake League'),
  title: 'Fake Strict',
  filterVersion: '1.0',
  content: 'Show\n  BaseType "Fake"\n',
  sourceName: 'fake.filter',
  ...over,
});

// ===================== Draft validation =====================
assert.deepEqual(validateDraft(draft(), 'private'), []);
assert.deepEqual(validateDraft(draft(), 'share'), []);
assert.deepEqual(validateDraft(draft({ title: ' x ' }), 'private'), ['title']);
assert.deepEqual(validateDraft(draft({ title: 'x'.repeat(81) }), 'private'), ['title']);
assert.deepEqual(validateDraft(draft({ title: 'Bad\u0007' }), 'private'), ['title']);
assert.deepEqual(validateDraft(draft({ filterVersion: '  ' }), 'private'), ['version']);
assert.deepEqual(validateDraft(draft({ filterVersion: 'v'.repeat(33) }), 'private'), ['version']);
assert.deepEqual(validateDraft(draft({ patch: 'p'.repeat(33) }), 'private'), ['version']);
assert.deepEqual(validateDraft(draft({ league: '' }), 'private'), ['league'], 'a league or "all leagues" is required');
assert.deepEqual(validateDraft(draft({ league: '', allLeagues: true }), 'private'), []);
assert.deepEqual(validateDraft(draft({ content: '   ' }), 'private'), ['content']);
assert.deepEqual(
  validateDraft(draft({ content: 'Show\n#' + 'a'.repeat(FILTER_MAX_BYTES) }), 'private'),
  ['content'],
  'size limit in bytes',
);
assert.deepEqual(
  validateDraft(draft({ content: 'Show\n#' + 'ã'.repeat(FILTER_MAX_BYTES / 2) }), 'private'),
  ['content'],
  'multi-byte characters count as bytes',
);
assert.deepEqual(validateDraft(draft({ credits: 'c'.repeat(201) }), 'private'), ['credits']);
// Third-party filters: private saving is free, sharing needs credits and the explicit confirmation.
const third = draft({ thirdParty: true });
assert.deepEqual(validateDraft(third, 'private'), []);
assert.deepEqual(validateDraft(third, 'share'), ['credits', 'confirm']);
assert.deepEqual(validateDraft({ ...third, credits: 'Fake Author' }, 'share'), ['confirm']);
assert.deepEqual(validateDraft({ ...third, credits: 'Fake Author', redistributionConfirmed: true }, 'share'), []);
assert.deepEqual(validateDraft(draft({ title: '', filterVersion: '', content: '' }), 'private').sort(), [
  'content',
  'title',
  'version',
]);

// ===================== Upload body =====================
const body = toUploadBody(draft({ title: '  Fake Strict ', description: ' d ', patch: ' 0.4 ', credits: ' c ' }));
assert.deepEqual(body, {
  title: 'Fake Strict',
  description: 'd',
  filterVersion: '1.0',
  league: 'Fake League',
  patch: '0.4',
  credits: 'c',
  thirdParty: false,
  content: 'Show\n  BaseType "Fake"\n',
});
assert.equal(toUploadBody(draft({ allLeagues: true })).league, '', 'all leagues is sent as an empty league');
assert.ok(!('sourceName' in body) && !('redistributionConfirmed' in body), 'only API fields are sent');

// ===================== Title suggestion =====================
assert.equal(suggestTitle('my_strict_filter.filter'), 'my strict filter');
assert.equal(suggestTitle('Other  Name.FILTER'), 'Other Name');
assert.equal(suggestTitle(''), '');
assert.equal(suggestTitle('x'.repeat(200) + '.filter').length, 80);

// ===================== Share state per clan =====================
const rev = (n) => ({
  id: `rev-${n}`,
  revision: n,
  filterVersion: `1.${n}`,
  league: '',
  patch: '',
  credits: '',
  thirdParty: false,
  sizeBytes: 10,
  sha256: 'a'.repeat(64),
  createdAt: '2026-12-05T10:00:00.000Z',
});
const own = {
  id: 'f1',
  title: 'Fake',
  description: '',
  createdAt: '',
  updatedAt: '',
  revisions: [rev(3), rev(2), rev(1)],
  publications: [
    { clanId: 'clan-a', revisionId: 'rev-3', publishedAt: '' },
    { clanId: 'clan-b', revisionId: 'rev-1', publishedAt: '' },
  ],
};
assert.equal(latestRevision(own).revision, 3);
assert.equal(latestRevision({ ...own, revisions: [] }), null);
assert.equal(shareState(own, 'clan-a'), 'latest');
assert.equal(shareState(own, 'clan-b'), 'older');
assert.equal(shareState(own, 'clan-c'), 'none', 'private in a clan it was never shared with');
assert.equal(sharedRevisionNumber(own, 'clan-b'), 1);
assert.equal(sharedRevisionNumber(own, 'clan-c'), null);
assert.equal(shareState({ ...own, publications: [] }, 'clan-a'), 'none', 'unshared');

// ===================== Messages and formatting =====================
assert.equal(filterErrorKey('folder-missing'), 'clan.filters.err.folder-missing');
assert.equal(filterErrorKey('something-new'), 'clan.filters.err.io', 'unknown codes fall back to a generic message');
assert.equal(canOfferFallback('folder-missing'), true);
assert.equal(canOfferFallback('no-permission'), true);
assert.equal(canOfferFallback('integrity'), false, 'a corrupted download is retried, not saved elsewhere');
assert.equal(canOfferFallback('canceled'), false);
assert.equal(formatBytes(512), '512 B');
assert.equal(formatBytes(2048), '2.0 KiB');
assert.equal(formatBytes(300 * 1024), '300 KiB');
assert.equal(formatBytes(-1), '—');
assert.equal(gameListName('Poe2Over-Fake-1-0.filter'), 'Poe2Over-Fake-1-0');
assert.equal(gameListName('x.FILTER'), 'x');

console.log('LOOT FILTER CLIENT RULES TESTS PASSED!');
