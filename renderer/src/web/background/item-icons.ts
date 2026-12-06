/**
 * Pictures of the campaign items (quest items and quest rewards), downloaded from PoE2DB by
 * dataParser/import-quest-icons.mjs into icons/quest/; data/item-icons.json lists the names that have one.
 */

/** File name of an item picture: same rule as the import script. */
export function itemSlug(name: string): string {
  return name
    .replace(/['’]/g, '')
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function itemIconPath(name: string): string {
  return `icons/quest/${itemSlug(name)}.webp`;
}

/** Shorter names are too generic to be spotted in free text ("Gold"): they only show on reward lines. */
export const MIN_TEXT_NAME = 5;
