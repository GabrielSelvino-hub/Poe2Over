// Loot Filter tab: how the tiers of a generated filter (NeverSink/FilterBlade) are grouped and ordered on screen, in the
// same order as the online filter editor (sections → groups → sub-groups). Only the screen order: the file the game reads
// keeps its own order (the first block that fits an item wins there).
import type { LootfilterTier, LootfilterView } from '../background/bridge';

/** A titled part of a group (e.g. "Lineage gems" inside Gems); a group with one part shows no title. */
interface FilterSubGroup {
  id: string;
  /** i18n key of the title ('' for an unknown kind, shown by its technical name in `text`). */
  label: string;
  text?: string;
  tiers: LootfilterTier[];
}

/** Entry of the side menu. */
export interface FilterGroup {
  id: string;
  /** i18n key of the label. */
  label: string;
  icon: string;
  /** i18n key of the side menu section. */
  section: string;
  /** Full `$type` of every tier in the group (used by "Reset" of the group). */
  types: string[];
  subs: FilterSubGroup[];
  /** Every tier of the group in screen order. */
  tiers: LootfilterTier[];
}

/** Groups in screen order, with their section, icon and sub-groups in screen order. */
const GROUPS: { id: string; section: string; icon: string; subs: string[] }[] = [
  { id: 'currency', section: 'rewards', icon: 'coins', subs: ['main'] },
  { id: 'specialcur', section: 'rewards', icon: 'gift', subs: ['campaigncur', 'emotions', 'catalysts', 'omens', 'essences'] },
  { id: 'sockets', section: 'rewards', icon: 'spark', subs: ['main'] },
  { id: 'gems', section: 'rewards', icon: 'gem', subs: ['lineage', 'uncut', 'othergems'] },
  { id: 'uniques', section: 'rewards', icon: 'star', subs: ['main'] },
  { id: 'newleague', section: 'rewards', icon: 'bolt', subs: ['unknown', 'verisium', 'legacy'] },
  { id: 'gold', section: 'rewards', icon: 'bag', subs: ['main'] },
  { id: 'maps', section: 'endgame', icon: 'map', subs: ['waystones', 'fragments', 'splinters', 'keys'] },
  { id: 'chancing', section: 'endgame', icon: 'target', subs: ['chancing', 'egsalvage', 'campsalvage'] },
  { id: 'rares', section: 'endgame', icon: 'diamond', subs: ['hiders', 'decorators', 'economy', 'jewellery', 'gear', 'exceptional'] },
  { id: 'flasks', section: 'endgame', icon: 'drop', subs: ['jewels', 'flasks', 'charms'] },
  { id: 'campaign', section: 'campaign', icon: 'steps', subs: ['progression', 'campgear', 'campflasks'] },
  { id: 'misc', section: 'other', icon: 'list', subs: ['special', 'relics', 'technical'] },
];

/**
 * Which group and sub-group each kind of tier goes to: `$type` equal to the key or starting with "key->". The first
 * rule that fits wins, so the more specific ones come first. Kinds not listed go to "Misc." with their own name.
 */
const RULES: [string, string, string][] = [
  ['currency->leveling', 'specialcur', 'campaigncur'],
  ['currency->emotions', 'specialcur', 'emotions'],
  ['currency->catalysts', 'specialcur', 'catalysts'],
  ['currency->omen', 'specialcur', 'omens'],
  ['currency->essence', 'specialcur', 'essences'],
  ['currency->splinter', 'maps', 'splinters'],
  ['currency', 'currency', 'main'],
  ['sockets', 'sockets', 'main'],
  ['gems->lineage', 'gems', 'lineage'],
  ['gems->uncut', 'gems', 'uncut'],
  ['gems', 'gems', 'othergems'],
  ['uniques', 'uniques', 'main'],
  ['xenotiering', 'newleague', 'unknown'],
  ['verisium', 'newleague', 'verisium'],
  ['legacytemp', 'newleague', 'legacy'],
  ['gold', 'gold', 'main'],
  ['waystones', 'maps', 'waystones'],
  ['waystone', 'maps', 'waystones'],
  ['fragments', 'maps', 'fragments'],
  ['maplike', 'maps', 'keys'],
  ['miscmapitemsextra', 'maps', 'keys'],
  ['chancing', 'chancing', 'chancing'],
  ['endgame->salvagable', 'chancing', 'egsalvage'],
  ['rare->salvagable', 'chancing', 'egsalvage'],
  ['leveling->salvagable', 'chancing', 'campsalvage'],
  ['endgame->conditionalhiders', 'rares', 'hiders'],
  ['conditionalhide', 'rares', 'hiders'],
  ['hidelayer', 'rares', 'hiders'],
  ['lowstrictnessshowlayer', 'rares', 'hiders'],
  ['decorators->rareeg', 'rares', 'decorators'],
  ['endgame->normalcraft->economy', 'rares', 'economy'],
  ['rr->jewellery', 'rares', 'jewellery'],
  ['rr->jewelleryeg', 'rares', 'jewellery'],
  ['endgame->jewellery', 'rares', 'jewellery'],
  ['rr', 'rares', 'gear'],
  ['endgame->normalcraft', 'rares', 'gear'],
  ['exotic', 'rares', 'exceptional'],
  ['exoticmods', 'rares', 'exceptional'],
  ['ut', 'rares', 'exceptional'],
  ['jewels', 'flasks', 'jewels'],
  ['endgame->flasks', 'flasks', 'flasks'],
  ['endgame->charms', 'flasks', 'charms'],
  ['leveling->progressivehide', 'campaign', 'progression'],
  ['leveling->firstlevelsmagic', 'campaign', 'progression'],
  ['leveling->firstlevelsnormal', 'campaign', 'progression'],
  ['leveling->flasks', 'campaign', 'campflasks'],
  ['leveling->charms', 'campaign', 'campflasks'],
  ['leveling', 'campaign', 'campgear'],
  ['decorators->leveling', 'campaign', 'campgear'],
  ['anyremaining', 'campaign', 'campgear'],
  ['relics', 'misc', 'relics'],
  ['special', 'misc', 'technical'],
  ['exoticbases', 'misc', 'special'],
  ['questlikeexception', 'misc', 'special'],
  ['artifact', 'misc', 'special'],
];

/** Group and sub-group of a kind of tier (unknown kinds: Misc., a part named after the kind). */
function placeOf(type: string): { group: string; sub: string; unknown: boolean } {
  for (const [key, group, sub] of RULES) if (type === key || type.startsWith(key + '->')) return { group, sub, unknown: false };
  return { group: 'misc', sub: 'raw:' + type, unknown: true };
}

/** Label key of the group a tier belongs to. */
export const groupLabelKey = (type: string) => `lf.cat.${placeOf(type).group}`;

/** The side menu groups with their sub-groups, in the online editor's order (tiers in file order inside each part). */
export function buildGroups(view: LootfilterView): FilterGroup[] {
  const parts = new Map<string, Map<string, FilterSubGroup>>();
  const types = new Map<string, Set<string>>();
  const all = view.categories.flatMap((c) => c.tiers).sort((a, b) => a.order - b.order);
  for (const t of all) {
    const place = placeOf(t.type);
    const subs = parts.get(place.group) ?? new Map<string, FilterSubGroup>();
    const sub = subs.get(place.sub) ?? (place.unknown ? { id: place.sub, label: '', text: t.type, tiers: [] } : { id: place.sub, label: `lf.sub.${place.sub}`, tiers: [] });
    subs.set(place.sub, { ...sub, tiers: [...sub.tiers, t] });
    parts.set(place.group, subs);
    types.set(place.group, (types.get(place.group) ?? new Set<string>()).add(t.type));
  }
  return GROUPS.filter((g) => parts.has(g.id)).map((g) => {
    const found = parts.get(g.id)!;
    const known = g.subs.map((id) => found.get(id)).filter((s): s is FilterSubGroup => !!s);
    const unknown = [...found.values()].filter((s) => !g.subs.includes(s.id));
    const subs = [...known, ...unknown];
    return {
      id: g.id,
      label: `lf.cat.${g.id}`,
      icon: g.icon,
      section: `lf.sec.${g.section}`,
      types: [...(types.get(g.id) ?? [])],
      subs,
      tiers: subs.flatMap((s) => s.tiers),
    };
  });
}
