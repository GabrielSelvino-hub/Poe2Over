import assert from 'node:assert/strict';
import {
  activeProfile,
  addProfile,
  claimProfiles,
  migrateLegacyGear,
  pickExtraProfiles,
  pickMainProfile,
  removeProfile,
  renameProfile,
  scopedProfiles,
  updateSlots,
} from '../renderer/src/web/clan/gear-profiles.ts';

// Synthetic fixtures only (fake ids and names).
const NOW = '2026-12-05T00:00:00.000Z';
const item = (slot) => ({
  slot,
  name: `Fake ${slot}`,
  base: 'Fake Base',
  itemClass: 'Rings',
  rarity: 'Rare',
  mods: [],
});
const legacy = { ring1: item('ring1'), helm: item('helm') };
const ctx = {
  knownCharacter: 'FakeAlpha',
  className: 'Ranger',
  level: 80,
  league: 'Standard',
  id: 'p-legacy',
  now: NOW,
};

// 1. Legacy gear becomes exactly one profile; the original object is not mutated; nothing is invented.
const mig = migrateLegacyGear([], legacy, ctx);
assert.equal(mig.length, 1);
assert.deepEqual(Object.keys(mig[0].slots).sort(), ['helm', 'ring1']);
assert.notEqual(mig[0].slots, legacy, 'copy, not the same object');
assert.equal(migrateLegacyGear([], {}, ctx).length, 0, 'no gear, no profile');
assert.equal(
  migrateLegacyGear([], legacy, { ...ctx, knownCharacter: '' })[0].name,
  '',
  'unknown character stays unnamed',
);
assert.equal(
  migrateLegacyGear(mig, legacy, { ...ctx, id: 'p-other' }).length,
  1,
  'runs only once (never duplicates)',
);
assert.equal(migrateLegacyGear(mig, legacy, { ...ctx, id: 'p-other' })[0].id, 'p-legacy');

// 2. Several profiles; the same name in the same account+league is not duplicated.
let list = mig;
let r = addProfile(list, {
  id: 'p-beta',
  accountId: '',
  league: 'Standard',
  name: 'FakeBeta',
  now: NOW,
});
assert.equal(r.created, true);
list = r.profiles;
r = addProfile(list, {
  id: 'p-beta-2',
  accountId: '',
  league: 'Standard',
  name: ' fakebeta ',
  now: NOW,
});
assert.equal(r.created, false);
assert.equal(r.id, 'p-beta');
assert.equal(r.profiles.length, 2);

// 3. Gear goes only to the selected profile.
list = updateSlots(list, 'p-beta', (s) => ({ ...s, body: item('body') }), NOW);
assert.deepEqual(Object.keys(list.find((p) => p.id === 'p-beta').slots), ['body']);
assert.deepEqual(Object.keys(list.find((p) => p.id === 'p-legacy').slots).sort(), [
  'helm',
  'ring1',
]);

// 4. Rename keeps id and gear, and refuses empty or colliding names.
const renamed = renameProfile(list, 'p-beta', 'FakeBetaNew', NOW);
assert.equal(renamed.find((p) => p.id === 'p-beta').name, 'FakeBetaNew');
assert.deepEqual(Object.keys(renamed.find((p) => p.id === 'p-beta').slots), ['body']);
assert.equal(renameProfile(list, 'p-beta', 'FakeAlpha', NOW), null, 'name already used');
assert.equal(renameProfile(list, 'p-beta', '   ', NOW), null);
assert.equal(renameProfile(list, 'nope', 'X', NOW), null);

// 5. Scope: account and league never mix.
let multi = claimProfiles(list, 'acc-1');
assert.ok(multi.every((p) => p.accountId === 'acc-1'));
multi = addProfile(multi, {
  id: 'p-acc2',
  accountId: 'acc-2',
  league: 'Standard',
  name: 'FakeAlpha',
  now: NOW,
}).profiles;
multi = addProfile(multi, {
  id: 'p-lg2',
  accountId: 'acc-1',
  league: 'Other League',
  name: 'FakeAlpha',
  now: NOW,
}).profiles;
assert.deepEqual(
  scopedProfiles(multi, 'acc-1', 'Standard')
    .map((p) => p.id)
    .sort(),
  ['p-beta', 'p-legacy'],
);
assert.deepEqual(
  scopedProfiles(multi, 'acc-2', 'Standard').map((p) => p.id),
  ['p-acc2'],
);
assert.deepEqual(
  scopedProfiles(multi, 'acc-1', 'Other League').map((p) => p.id),
  ['p-lg2'],
);
assert.equal(
  claimProfiles(multi, 'acc-3').filter((p) => p.accountId === 'acc-3').length,
  0,
  'only unclaimed profiles are claimed',
);
// Unclaimed profiles are visible before login and become the first account's.
assert.equal(scopedProfiles(list, '', 'Standard').length, 2);

// 6. Active profile: selected one if in scope, otherwise the first in scope, otherwise none.
assert.equal(activeProfile(multi, 'p-beta', 'acc-1', 'Standard').id, 'p-beta');
assert.equal(
  activeProfile(multi, 'p-acc2', 'acc-1', 'Standard').id,
  'p-legacy',
  'other account id is ignored',
);
assert.equal(activeProfile(multi, 'x', 'acc-9', 'Standard'), null);

// 7. Sync selection: live character's gear = profile with that name (or the unnamed legacy one); others travel apart.
const scoped = scopedProfiles(multi, 'acc-1', 'Standard');
assert.equal(pickMainProfile(scoped, 'fakealpha').id, 'p-legacy');
assert.deepEqual(
  pickExtraProfiles(scoped, pickMainProfile(scoped, 'FakeAlpha')).map((p) => p.id),
  ['p-beta'],
);
assert.equal(
  pickMainProfile(scoped, 'Unknown'),
  null,
  'never attaches gear to a character it does not match',
);
const unnamed = migrateLegacyGear([], legacy, { ...ctx, knownCharacter: '' });
assert.equal(
  pickMainProfile(unnamed, 'FakeAlpha').id,
  'p-legacy',
  'unnamed legacy gear keeps the old behaviour',
);
assert.deepEqual(
  pickExtraProfiles(unnamed, null),
  [],
  'unnamed profiles are never sent as extra characters',
);

// 8. Remove only drops that profile.
assert.deepEqual(
  removeProfile(list, 'p-beta').map((p) => p.id),
  ['p-legacy'],
);

console.log('GEAR PROFILES TESTS PASSED!');
