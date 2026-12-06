/** Guide model: a guide has chapters, and each chapter is a list of blocks. */

export type ItemRarity = 'normal' | 'magic' | 'rare';

/** Illustrative item card (never game art: only text and rarity colors). */
export interface ItemCard {
  name: string;
  rarity: ItemRarity;
  mods: string[];
  /** Text when there are no modifiers. */
  empty?: string;
}

export interface CurrencyRow {
  /** English name of the currency (used to find the icon on poe.ninja). Empty = no icon. */
  cur: string;
  name: string;
  desc: string;
}

export type GuideBlock =
  | { t: 'p'; text: string }
  /** Subtitle inside a chapter (e.g. "How does the Atlas work?"). */
  | { t: 'h'; text: string }
  | { t: 'rarity'; items: { cls: 'normal' | 'magic' | 'rare' | 'unique'; name: string; desc: string }[] }
  | { t: 'cur'; items: CurrencyRow[] }
  | { t: 'flow'; before: ItemCard; cur: string; curName: string; after: ItemCard; note: string }
  | { t: 'callout'; kind: 'good' | 'bad' | 'info' | 'warn'; text: string }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'image'; src: string; alt: string; caption?: string }
  | { t: 'code'; label: string; pattern: string; /** Search for the Portuguese client; '' = does not exist yet. */ patternPt?: string; note?: string }
  | { t: 'tree' }
  /** Button that takes the reader to another screen of the app (e.g. '/ferramentas?tab=craft'). */
  | { t: 'goto'; label: string; route: string }
  | { t: 'links'; items: { label: string; url: string }[] };

export interface GuideChapter {
  id: string;
  title: string;
  intro?: string;
  blocks: GuideBlock[];
}

export type GuideCategory = 'campanha' | 'endgame' | 'farm' | 'crafting' | 'economia';
export type GuideLevel = 'iniciante' | 'intermediario' | 'avancado';

export const GUIDE_CATEGORIES: GuideCategory[] = ['campanha', 'endgame', 'farm', 'crafting', 'economia'];
export const GUIDE_LEVELS: GuideLevel[] = ['iniciante', 'intermediario', 'avancado'];

export interface Guide {
  id: string;
  title: string;
  category: GuideCategory;
  level: GuideLevel;
  desc: string;
  /** Id of the content creator (content/creators/<id>.json, the same list as the Builds tab). */
  creator: string;
  readMin: number;
  /** Library cover image (path in renderer/public/). */
  cover?: string;
  /** Extra blocks of step 00 ("About"), shown below the description. */
  about?: GuideBlock[];
  chapters: GuideChapter[];
}
