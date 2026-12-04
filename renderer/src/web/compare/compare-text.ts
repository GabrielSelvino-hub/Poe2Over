import type { CompareMetricRow, ComparePresentation } from '../background/bridge';
import type { I18n } from '../i18n/i18n';

/** Player-facing text for the PoB2 comparison: the engine sends English labels, the UI builds its own. */

type Warning = NonNullable<ComparePresentation['warnings']>[number];

const ROW_KEYS = new Set([
  'primary_offense',
  'ehp',
  'worst_max_hit',
  'life',
  'energy_shield',
  'spirit',
  'mana',
  'armour',
  'evasion',
  'movement_speed',
  'fire_res',
  'cold_res',
  'lightning_res',
  'chaos_res',
]);

const SLOT_KEYS: Record<string, string> = {
  'Weapon 1': 'weapon1',
  'Weapon 2': 'weapon2',
  'Weapon 1 Swap': 'weapon1Swap',
  'Weapon 2 Swap': 'weapon2Swap',
  Helmet: 'helmet',
  'Body Armour': 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  Amulet: 'amulet',
  'Ring 1': 'ring1',
  'Ring 2': 'ring2',
  'Ring 3': 'ring3',
  Belt: 'belt',
};

export function rowLabel(i18n: I18n, row: CompareMetricRow): string {
  return ROW_KEYS.has(row.key) ? i18n.t('compare.row.' + row.key) : row.label;
}

export function slotLabel(i18n: I18n, label: string): string {
  const key = SLOT_KEYS[label];
  if (key) return i18n.t('compare.slot.' + key);
  const socket = /^Socket (\d+)$/.exec(label);
  if (socket) return i18n.t('compare.slot.socket', { n: socket[1] });
  return label;
}

function compact(n: number, locale: string): string {
  if (Math.abs(n) < 10_000) return Math.round(n).toLocaleString(locale);
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 }).format(n);
}

function signed(text: string, n: number): string {
  if (n > 0) return '+' + text;
  if (n < 0) return '−' + text;
  return text;
}

function isPoints(row: CompareMetricRow): boolean {
  return row.key.endsWith('_res') || row.key === 'movement_speed';
}

/** Main value of a row: the percent change, or points for resistances and movement speed. */
export function rowDelta(row: CompareMetricRow, locale: string): string {
  const abs = row.absolute_delta ?? 0;
  if (isPoints(row)) return signed(`${compact(Math.abs(abs), locale)}%`, abs);
  const pct = row.percent_delta;
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return signed(compact(Math.abs(abs), locale), abs);
  const fixed = Math.abs(pct).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return signed(`${fixed}%`, pct);
}

/** "before → after" in the player's number format. */
export function rowRange(row: CompareMetricRow, locale: string): string {
  if (row.cur === undefined || row.cand === undefined) return row.range_text || '';
  const unit = isPoints(row) ? '%' : '';
  return `${compact(row.cur, locale)}${unit} → ${compact(row.cand, locale)}${unit}`;
}

export function warningText(i18n: I18n, w: Warning): string {
  const v = w.values ?? {};
  const round = (n: number | undefined) => String(Math.round(n ?? 0));
  if ((w.code === 'RES_CAP_LOST' || w.code === 'RES_DEFICIT_WORSENED') && w.metric) {
    return i18n.t('compare.warn.' + w.code, {
      res: i18n.t('compare.row.' + w.metric),
      cur: round(v.cur),
      cand: round(v.cand),
      cap: round(v.cap),
    });
  }
  if (w.code === 'RESOURCE_FAILURE') return i18n.t('compare.warn.RESOURCE_FAILURE', { cand: round(v.cand) });
  return w.text || w.detail || '';
}

/** Rare and unique names come as "Name, Base": show the name alone when the base is shown below it. */
export function itemTitle(p: ComparePresentation): { name: string; base: string } {
  const name = p.item_name || '';
  const base = p.base_type || '';
  if (base && name.endsWith(', ' + base)) return { name: name.slice(0, -(base.length + 2)), base };
  if (base && name === base) return { name, base: '' };
  return { name, base };
}
