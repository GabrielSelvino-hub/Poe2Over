// Reads a copied item (Ctrl+C in the game or on the trade site) just enough to draw its card in Compare item:
// name, base, a few properties and the modifier lines. Display only: the comparison itself always uses the full text.

/** Kind of a modifier line, for its colour on the card (same colours as the trade card in Find upgrades). */
type ModKind = 'explicit' | 'implicit' | 'enchant' | 'rune' | 'fractured' | 'desecrated' | 'crafted';

export interface ItemTextView {
  name: string;
  base: string;
  rarity: string;
  props: { label: string; value: string }[];
  mods: { text: string; kind: ModKind }[];
  /** Corrupted, Sanctified, Fractured Item... shown apart from the modifiers. */
  flags: string[];
}

const SEPARATOR = /^-{4,}$/;
/** First lines of a copied item, in the English and the Portuguese game client. */
const RARITY = /^(Rarity|Raridade):\s*/i;
const ITEM_CLASS = /^(Item Class|Classe do Item):/i;
/** Portuguese rarity words, so the name gets the same colour as in English. */
const RARITY_PT: Record<string, string> = { raro: 'rare', 'mágico': 'magic', 'único': 'unique', normal: 'normal' };
const PROP_LINE = /^([^:]{2,40}):\s*(.+)$/;
/** Lines that are not worth showing on the card. */
const SKIP_PROP = /^(Item Class|Rarity|Requires|Requirements|Level|Str|Dex|Int|Sockets|Stack Size|Note|Requisitos|Requer|N[ií]vel|Engastes|Nota)\b/i;
const MAX_PROPS = 4;
/** "{ Prefix Modifier "Merciless" (Tier: 1) — Damage }": header the advanced copy (Ctrl+Alt+C) puts above each modifier. */
const MOD_HEADER = /^\{.*\}$/;
/** Tag at the end of a line ("(rune)", "(implicit)"...). */
const LINE_TAG = /\s*\((implicit|rune|enchant|crafted|fractured|desecrated)\)$/i;
/** Rolled value and its range, "192(170-179)%" → "192%": the range is for crafters, the card shows the item. */
const VALUE_RANGE = /(\d)\(-?[\d.]+(?:--?[\d.]+)?\)/g;
/** Item states written alone on a line, in the English and the Portuguese client. */
const FLAG_LINE = /^(Corrupted|Sanctified|Mirrored|Unidentified|Fractured Item|Split|Corrompido|Santificado|Espelhado|N[ãa]o Identificado|Item Fraturado|Dividido)$/i;
/** Weapon words found in base names, in the order they must be tested ("quarterstaff" before "staff", "crossbow" before "bow"). */
const WEAPON_WORDS = ['crossbow', 'bow', 'wand', 'sceptre', 'quarterstaff', 'staff', 'mace', 'axe', 'spear', 'claw', 'dagger', 'flail', 'quiver', 'focus', 'buckler', 'shield'];
const WEAPON_ICON: Record<string, string> = { quarterstaff: 'qstaff', shield: 'buckler' };
const SLOT_ICON: Record<string, string> = { Helmet: 'helmet', 'Body Armour': 'armour', Gloves: 'glove', Boots: 'boot', Amulet: 'amuletIc', Belt: 'belt' };

function blocks(raw: string): string[][] {
  const out: string[][] = [[]];
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const t = line.trim();
    if (SEPARATOR.test(t)) out.push([]);
    else if (t) out[out.length - 1].push(t);
  }
  return out.filter((b) => b.length);
}

export function readItemText(raw: string): ItemTextView | null {
  const all = blocks(raw);
  const head = all[0] ?? [];
  const rarityLine = head.find((l) => RARITY.test(l));
  if (!rarityLine) return null;
  const word = rarityLine.replace(RARITY, '').toLowerCase();
  const rarity = RARITY_PT[word] ?? word;
  const names = head.filter((l) => !RARITY.test(l) && !ITEM_CLASS.test(l));
  const props: ItemTextView['props'] = [];
  const mods: ItemTextView['mods'] = [];
  const flags: string[] = [];
  for (const b of all.slice(1)) {
    if (b.every((l) => FLAG_LINE.test(l))) {
      flags.push(...b);
      continue;
    }
    const isProps = b.every((l) => PROP_LINE.test(l) || /^(Requires|Requer)\b/i.test(l));
    if (!isProps) {
      mods.push(...modLines(b));
      continue;
    }
    for (const l of b) {
      const m = PROP_LINE.exec(l);
      if (m && !SKIP_PROP.test(m[1]) && props.length < MAX_PROPS) props.push({ label: m[1], value: m[2].replace(/\s*\(augmented\)/i, '') });
    }
  }
  return { name: names[0] ?? '', base: names[1] ?? '', rarity, props, mods, flags };
}

/** Kind written in a "{ ... }" header: fractured, desecrated or crafted modifiers get their own colour. */
function headerKind(header: string): ModKind {
  if (/fractured|fraturad/i.test(header)) return 'fractured';
  if (/desecrated|profanad/i.test(header)) return 'desecrated';
  if (/crafted|master|criad/i.test(header)) return 'crafted';
  if (/implicit|impl[ií]cit/i.test(header)) return 'implicit';
  return 'explicit';
}

/** Modifier lines of one block: headers are left out but give their kind to the lines under them. */
function modLines(block: string[]): ItemTextView['mods'] {
  const out: ItemTextView['mods'] = [];
  let kind: ModKind = 'explicit';
  for (const line of block) {
    if (MOD_HEADER.test(line)) {
      kind = headerKind(line);
      continue;
    }
    const tag = LINE_TAG.exec(line)?.[1]?.toLowerCase() as ModKind | undefined;
    out.push({ text: line.replace(LINE_TAG, '').replace(VALUE_RANGE, '$1'), kind: tag ?? kind });
  }
  return out;
}

/** App icon for a PoB slot (weapons by their base name, since a bow and a sceptre share "Weapon 1"). */
export function slotIcon(pobSlot: string, base: string): string {
  if (/^Weapon/.test(pobSlot)) {
    const b = base.toLowerCase();
    const hit = WEAPON_WORDS.find((w) => b.includes(w));
    return hit ? (WEAPON_ICON[hit] ?? hit) : 'sword';
  }
  if (SLOT_ICON[pobSlot]) return SLOT_ICON[pobSlot];
  return /^Ring/.test(pobSlot) ? 'ringIc' : 'gem';
}
