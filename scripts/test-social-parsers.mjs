import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseItem } from '../renderer/src/parser/item-parser.ts';
import { buildGearSnapshot, classifyGearSlot, computeWeaponDps, toGearItem } from '../renderer/src/web/clan/gear-capture.ts';

const require = createRequire(import.meta.url);
const { parseLine } = require('../main/src/host-files/log-watcher.cjs');

// 1. /played EN & PT-BR
const pEn = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : You have played for 2 days, 3 hours, 15 minutes, and 40 seconds.');
assert.equal(pEn.type, 'played');
assert.equal(pEn.seconds, 2 * 86400 + 3 * 3600 + 15 * 60 + 40);

const pPt = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : Você jogou por 1 dia, 2 horas, 5 minutos e 10 segundos.');
assert.equal(pPt.type, 'played');
assert.equal(pPt.seconds, 86400 + 2 * 3600 + 5 * 60 + 10);

const pShort = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : You have played for 45 minutes, and 12 seconds.');
assert.equal(pShort.type, 'played');
assert.equal(pShort.seconds, 45 * 60 + 12);

// 2. /deaths EN & PT-BR
const dEn = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : You have died 17 times.');
assert.equal(dEn.type, 'deathsTotal');
assert.equal(dEn.total, 17);

const dPt = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : Você morreu 1 vez.');
assert.equal(dPt.type, 'deathsTotal');
assert.equal(dPt.total, 1);

// 3. Passive guild tag detection (never returns chat message body!)
const gEv = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] &<EXBR> GabiDeadeye: bora mapa t15');
assert.equal(gEv.type, 'guild');
assert.equal(gEv.tag, 'EXBR');
assert.equal(gEv.character, 'GabiDeadeye');
assert.equal('message' in gEv, false);

// 4. Regression on existing log-watcher events
const areaEv = parseLine('2026/12/03 14:22:10 12345 1a [DEBUG Client 99] Generating level 79 area "MapAugury" with seed 999111');
assert.equal(areaEv.type, 'area');
assert.equal(areaEv.areaId, 'mapaugury');
assert.equal(areaEv.areaLevel, 79);

const deathEv = parseLine('2026/12/03 14:22:10 12345 1a [INFO Client 99] : GabiDeadeye has been slain.');
assert.equal(deathEv.type, 'death');
assert.equal(deathEv.character, 'GabiDeadeye');

// 5. Gear slot classification & weapon DPS calculation
assert.equal(classifyGearSlot('Bows'), 'mainHand');
assert.equal(classifyGearSlot('Quivers'), 'offHand');
assert.equal(classifyGearSlot('Body Armours'), 'body');
assert.equal(classifyGearSlot('Rings', {}), 'ring1');
assert.equal(classifyGearSlot('Rings', { ring1: { slot: 'ring1', name: 'A', base: '', itemClass: 'Rings', rarity: 'Rare', mods: [], capturedAt: '2026-01-01T00:00:00Z' } }), 'ring2');

const dps = computeWeaponDps([
  { label: 'Physical Damage', value: '120-280' },
  { label: 'Elemental Damage', value: '30-70, 20-40' },
  { label: 'Attacks per Second', value: '1.50' },
  { label: 'Critical Hit Chance', value: '7.50%' },
]);
assert.ok(dps);
assert.equal(dps.physical, 300);
assert.equal(dps.elemental, 120);
assert.equal(dps.total, 420);
assert.equal(dps.aps, 1.5);
assert.equal(dps.crit, 7.5);

// 6. Full item parse -> GearItem -> GearSnapshot
const sampleBow = `Item Class: Bows
Rarity: Rare
Storm Wing
Dualstring Bow
--------
Quality: +20% (augmented)
Physical Damage: 120-280 (augmented)
Elemental Damage: 30-70 (augmented)
Critical Hit Chance: 7.50%
Attacks per Second: 1.50 (augmented)
--------
Requires: Level 78, 180 Dex
--------
Sockets: S S
--------
Item Level: 82
--------
{ Prefix Modifier "Merciless" (Tier: 1) — Damage, Physical }
175(170-179)% increased Physical Damage
{ Suffix Modifier "of Celebration" (Tier: 1) — Attack, Speed }
25(23-25)% increased Attack Speed`;

const parsed = parseItem(sampleBow);
assert.ok(parsed);
const gearItem = toGearItem(parsed);
assert.equal(gearItem.slot, 'mainHand');
assert.equal(gearItem.name, 'Storm Wing');
assert.equal(gearItem.itemLevel, 82);
assert.equal(gearItem.levelReq, 78);
assert.equal(gearItem.dps.total, 375);

const snap = buildGearSnapshot({ mainHand: gearItem });
assert.equal(snap.summary.weaponDps, 375);
assert.equal(snap.summary.avgItemLevel, 82);
assert.equal(snap.summary.rareCount, 1);
assert.equal(snap.summary.totalSlotsFilled, 1);

console.log('ALL SOCIAL PARSER, GEAR SLOT & WEAPON DPS TESTS PASSED!');
