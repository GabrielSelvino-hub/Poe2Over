import assert from 'node:assert/strict';
import { findOwnCloud, resolveOwnGear, slotsToImport } from '../src/app/features/clan/own-gear.ts';

// Synthetic fixtures only (fake ids, fake names).
const ME = 'user-me-0001';
const OTHER = 'user-other-0002';

const item = (slot, capturedAt) => ({
  slot,
  name: `Fake ${slot}`,
  base: 'Fake Base',
  itemClass: 'Rings',
  rarity: 'Rare',
  mods: [],
  capturedAt,
});

const cloudSlots = {
  ring1: item('ring1', '2026-12-01T10:00:00.000Z'),
  helm: item('helm', '2026-12-02T10:00:00.000Z'),
};

const member = (userId, name, league, slots) => ({
  userId,
  displayName: userId,
  poeAccount: '',
  shareCode: 'ZZZZ',
  role: 'member',
  joinedAt: '',
  lastSeenAt: '',
  character: {
    id: `c-${userId}`,
    userId,
    name,
    className: 'Ranger',
    level: 90,
    league,
    playedSecsTotal: 0,
    playedSecsCmd: null,
    deathsTotal: 0,
    deathsCmd: null,
    currentGold: 0,
    maxGold: 0,
    weaponDps: 0,
    isActive: true,
    updatedAt: '',
  },
  gear: slots
    ? {
        slots,
        summary: {
          weaponDps: 0,
          avgItemLevel: 0,
          uniqueCount: 0,
          rareCount: 2,
          totalSlotsFilled: Object.keys(slots).length,
        },
        capturedAt: '2026-12-03T00:00:00.000Z',
      }
    : null,
  metrics: {},
});

const base = {
  localSlots: {},
  cloudState: 'ok',
  userId: ME,
  members: [
    member(OTHER, 'Other', 'Standard', { body: item('body', '2026-12-01T00:00:00.000Z') }),
    member(ME, 'Gabi', 'Standard', cloudSlots),
  ],
  knownCharacter: 'Gabi',
  league: 'Standard',
  explicitCloud: false,
};

// 1. THE REPORTED BUG: local state empty (e.g. new install / cleared storage) while the clan row has gear.
//    Before the fix the profile read only the local slots (0 pieces) while Members → View Gear showed the cloud ones.
assert.equal(Object.keys(base.localSlots).length, 0, 'profile used to render only this (blank)');
const r1 = resolveOwnGear(base);
assert.equal(r1.status, 'cloud');
assert.deepEqual(Object.keys(r1.cloud.slots).sort(), ['helm', 'ring1']);
assert.equal(
  r1.cloud.newestCapturedAt,
  '2026-12-02T10:00:00.000Z',
  'uses the item capture time, not the sync time',
);

// 2. Never takes another user's row, even when it is the only one with gear.
const r2 = resolveOwnGear({ ...base, members: [base.members[0]] });
assert.equal(r2.status, 'empty');
assert.equal(findOwnCloud({ ...base, userId: null }), null);

// 3. Local capture always wins and is not replaced by the cloud copy.
const local = { mainHand: item('mainHand', '2026-12-05T00:00:00.000Z') };
const r3 = resolveOwnGear({ ...base, localSlots: local });
assert.equal(r3.status, 'local');

// 4. Different character or league on the cloud: needs an explicit choice, then shows it.
assert.equal(resolveOwnGear({ ...base, knownCharacter: 'Alt' }).status, 'choose');
assert.equal(resolveOwnGear({ ...base, league: 'Another League' }).status, 'choose');
assert.equal(
  resolveOwnGear({ ...base, knownCharacter: '' }).status,
  'choose',
  'unknown current character is never "certain"',
);
assert.equal(
  resolveOwnGear({ ...base, knownCharacter: 'Alt', explicitCloud: true }).status,
  'cloud',
);
assert.equal(
  resolveOwnGear({ ...base, knownCharacter: ' gabi ' }).status,
  'cloud',
  'name match ignores case and spaces',
);

// 5. True loading / error / empty states (local empty, no cloud snapshot).
const noCloud = { ...base, members: [member(ME, 'Gabi', 'Standard', null)] };
assert.equal(resolveOwnGear({ ...noCloud, cloudState: 'loading' }).status, 'loading');
assert.equal(resolveOwnGear({ ...noCloud, cloudState: 'error' }).status, 'error');
assert.equal(resolveOwnGear({ ...noCloud, cloudState: 'ok' }).status, 'empty');
assert.equal(resolveOwnGear({ ...noCloud, cloudState: 'idle', members: [] }).status, 'empty');
// An error with local gear still shows the local gear.
assert.equal(
  resolveOwnGear({ ...noCloud, cloudState: 'error', localSlots: local }).status,
  'local',
);
// An existing cloud snapshot is shown even while a refresh is running.
assert.equal(resolveOwnGear({ ...base, cloudState: 'loading' }).status, 'cloud');

// 6. Explicit import only fills empty slots.
const merged = slotsToImport({ ring1: item('ring1', '2026-12-09T00:00:00.000Z') }, cloudSlots);
assert.deepEqual(Object.keys(merged), ['helm']);

// 7. Several characters shared with the clan: the wanted character wins; nothing is borrowed from another one.
const multi = member(ME, 'Gabi', 'Standard', cloudSlots);
multi.characters = [
  { character: multi.character, gear: multi.gear },
  {
    character: { ...multi.character, id: 'c-alt', name: 'Alt' },
    gear: { ...multi.gear, slots: { boots: item('boots', '2026-12-04T10:00:00.000Z') } },
  },
];
const multiInput = { ...base, members: [multi] };
const rAlt = resolveOwnGear({ ...multiInput, knownCharacter: 'Alt' });
assert.equal(rAlt.status, 'cloud');
assert.equal(rAlt.cloud.character, 'Alt');
assert.deepEqual(Object.keys(rAlt.cloud.slots), ['boots']);
assert.equal(resolveOwnGear({ ...multiInput, knownCharacter: 'Gabi' }).cloud.character, 'Gabi');
const rNobody = resolveOwnGear({ ...multiInput, knownCharacter: 'Nobody' });
assert.equal(
  rNobody.status,
  'choose',
  'unmatched profile name never auto-selects a cloud character',
);
assert.equal(rNobody.cloud.character, 'Gabi', 'falls back to the newest character, as before');
assert.equal(
  resolveOwnGear({ ...multiInput, knownCharacter: 'Alt', league: 'Another League' }).status,
  'choose',
  'same name in another league is not certain',
);

console.log('OWN GEAR RESOLUTION TESTS PASSED!');
