import type { ModPart, ParsedItem } from '../../parser/item-parser';
import type { GearItemData, GearSnapshot } from './social-models';

export interface GearSlotDef {
  id: string;
  i18nKey: string;
}

export const GEAR_SLOTS: GearSlotDef[] = [
  { id: 'mainHand', i18nKey: 'clan.slot.mainHand' },
  { id: 'offHand', i18nKey: 'clan.slot.offHand' },
  { id: 'mainHand2', i18nKey: 'clan.slot.mainHand2' },
  { id: 'offHand2', i18nKey: 'clan.slot.offHand2' },
  { id: 'helm', i18nKey: 'clan.slot.helm' },
  { id: 'body', i18nKey: 'clan.slot.body' },
  { id: 'gloves', i18nKey: 'clan.slot.gloves' },
  { id: 'boots', i18nKey: 'clan.slot.boots' },
  { id: 'amulet', i18nKey: 'clan.slot.amulet' },
  { id: 'ring1', i18nKey: 'clan.slot.ring1' },
  { id: 'ring2', i18nKey: 'clan.slot.ring2' },
  { id: 'belt', i18nKey: 'clan.slot.belt' },
  { id: 'flask1', i18nKey: 'clan.slot.flask1' },
  { id: 'flask2', i18nKey: 'clan.slot.flask2' },
  { id: 'charm1', i18nKey: 'clan.slot.charm1' },
  { id: 'charm2', i18nKey: 'clan.slot.charm2' },
  { id: 'charm3', i18nKey: 'clan.slot.charm3' },
];

const WEAPON_RE =
  /^(Bows|Crossbows|Quarterstaves|Staves|Wands|Sceptres|Spears|Claws|Daggers|Flails|One Hand Swords|Two Hand Swords|One Hand Axes|Two Hand Axes|One Hand Maces|Two Hand Maces|Warstaves|Fishing Rods)$/i;
const OFFHAND_RE = /^(Shields|Quivers|Focuses|Bucklers)$/i;

export function classifyGearSlot(itemClass: string, existingSlots: Record<string, GearItemData> = {}): string {
  const cls = itemClass.trim();
  if (/^Helmets$/i.test(cls)) return 'helm';
  if (/^Body Armours$/i.test(cls)) return 'body';
  if (/^Gloves$/i.test(cls)) return 'gloves';
  if (/^Boots$/i.test(cls)) return 'boots';
  if (/^Amulets$/i.test(cls)) return 'amulet';
  if (/^Belts$/i.test(cls)) return 'belt';
  if (/^Rings$/i.test(cls)) {
    if (!existingSlots['ring1']) return 'ring1';
    if (!existingSlots['ring2']) return 'ring2';
    // Alternate to whichever ring was captured older.
    const t1 = Date.parse(existingSlots['ring1'].capturedAt || '0');
    const t2 = Date.parse(existingSlots['ring2'].capturedAt || '0');
    return t1 <= t2 ? 'ring1' : 'ring2';
  }
  if (/Flasks$/i.test(cls)) {
    if (/Life Flask/i.test(cls)) return 'flask1';
    if (/Mana Flask/i.test(cls)) return 'flask2';
    return existingSlots['flask1'] && !existingSlots['flask2'] ? 'flask2' : 'flask1';
  }
  if (/^Charms$/i.test(cls)) {
    if (!existingSlots['charm1']) return 'charm1';
    if (!existingSlots['charm2']) return 'charm2';
    if (!existingSlots['charm3']) return 'charm3';
    return 'charm1';
  }
  if (OFFHAND_RE.test(cls)) return 'offHand';
  if (WEAPON_RE.test(cls)) return 'mainHand';
  return 'other';
}

function sumRangesAvg(text: string): number {
  let total = 0;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/g)) {
    total += (parseFloat(m[1]) + parseFloat(m[2])) / 2;
  }
  return total;
}

export function computeWeaponDps(properties: { label: string; value: string }[]): GearItemData['dps'] | undefined {
  let aps = 0;
  let crit = 0;
  let physAvg = 0;
  let elemAvg = 0;
  let chaosAvg = 0;

  for (const p of properties) {
    const k = p.label.toLowerCase();
    if (k === 'attacks per second') aps = parseFloat(p.value) || 0;
    else if (k === 'critical hit chance' || k === 'critical strike chance') crit = parseFloat(p.value) || 0;
    else if (k === 'physical damage') physAvg += sumRangesAvg(p.value);
    else if (k === 'elemental damage' || k === 'fire damage' || k === 'cold damage' || k === 'lightning damage') elemAvg += sumRangesAvg(p.value);
    else if (k === 'chaos damage') chaosAvg += sumRangesAvg(p.value);
  }

  if (aps <= 0 || physAvg + elemAvg + chaosAvg <= 0) return undefined;
  const physical = Math.round(physAvg * aps * 10) / 10;
  const elemental = Math.round(elemAvg * aps * 10) / 10;
  const chaos = Math.round(chaosAvg * aps * 10) / 10;
  const total = Math.round((physical + elemental + chaos) * 10) / 10;
  return { total, physical, elemental, chaos, aps, crit };
}

function renderModParts(parts: ModPart[]): string {
  return parts.map((p) => (p.text !== undefined ? p.text : p.shown ?? String(p.value ?? ''))).join('');
}

export function toGearItem(parsed: ParsedItem, slotOverride?: string, existingSlots: Record<string, GearItemData> = {}): GearItemData {
  const slot = slotOverride || classifyGearSlot(parsed.itemClass, existingSlots);
  const dps = computeWeaponDps(parsed.properties);
  const mods = parsed.mods.flatMap((m) =>
    m.lines.map((line) => ({
      kind: m.kind,
      tier: m.tier,
      name: m.name,
      text: renderModParts(line).trim(),
    })),
  );
  return {
    slot,
    name: parsed.name || parsed.base || parsed.itemClass,
    base: parsed.base || '',
    itemClass: parsed.itemClass || '',
    rarity: parsed.rarity || 'Rare',
    itemLevel: parsed.itemLevel,
    levelReq: parsed.levelReq,
    quality: parsed.quality,
    sockets: parsed.sockets,
    corrupted: parsed.corrupted,
    properties: parsed.properties.slice(0, 15),
    mods: mods.filter((m) => m.text).slice(0, 30),
    dps,
    capturedAt: new Date().toISOString(),
  };
}

export function buildGearSnapshot(slots: Record<string, GearItemData>): GearSnapshot {
  const items = Object.values(slots);
  const ilvls = items.map((i) => i.itemLevel).filter((v): v is number => typeof v === 'number' && v > 0);
  const avgItemLevel = ilvls.length ? Math.round((ilvls.reduce((a, b) => a + b, 0) / ilvls.length) * 10) / 10 : 0;
  const weaponDps = Math.max(slots['mainHand']?.dps?.total ?? 0, slots['offHand']?.dps?.total ?? 0);
  return {
    slots,
    summary: {
      weaponDps,
      avgItemLevel,
      uniqueCount: items.filter((i) => i.rarity === 'Unique').length,
      rareCount: items.filter((i) => i.rarity === 'Rare').length,
      totalSlotsFilled: items.length,
    },
    capturedAt: new Date().toISOString(),
  };
}
