import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import type { CompareMetricRow, ComparePresentation, CompareSlotEntry, PobEvaluateData } from '../background/bridge';
import { I18n, TPipe } from '../i18n/i18n';
import { itemTitle, rowDelta, rowLabel, rowRange, slotLabel, warningText } from './compare-text';

type CompareWarning = NonNullable<ComparePresentation['warnings']>[number];

const VERDICT_TONE: Record<string, 'good' | 'mid' | 'bad'> = {
  STRONG_UPGRADE: 'good',
  CLEAR_UPGRADE: 'good',
  OFFENSE_UPGRADE: 'good',
  DEFENSE_UPGRADE: 'good',
  TRADEOFF: 'mid',
  SIDEGRADE: 'mid',
  NO_CHANGE: 'mid',
  UNRESOLVED: 'mid',
  NOT_EVALUATED: 'mid',
  DOWNGRADE: 'bad',
  STRONG_DOWNGRADE: 'bad',
};

/** Result of one item comparison: item name, slot choice, verdict and the changes. Shared by the game card and the Tools tab. */
@Component({
  selector: 'app-compare-result',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compare-result.component.html',
  styleUrl: './compare-result.component.scss',
})
export class CompareResultComponent {
  private i18n = inject(I18n);

  readonly data = input.required<PobEvaluateData>();
  /** PoB slot shown; empty = the recommended one. */
  readonly selected = model('');

  protected readonly slots = computed<CompareSlotEntry[]>(() => this.data().slots ?? []);

  protected readonly activeSlot = computed<CompareSlotEntry | null>(() => {
    const list = this.slots();
    const chosen = this.selected();
    return list.find((s) => s.pob_slot === chosen) ?? list.find((s) => s.is_recommended) ?? list[0] ?? null;
  });

  protected readonly pres = computed<ComparePresentation | null>(
    () => this.activeSlot()?.presentation ?? this.data().presentation ?? null,
  );

  protected readonly title = computed(() => {
    const p = this.pres();
    return p ? itemTitle(p) : { name: '', base: '' };
  });

  protected readonly rarityClass = computed(() => 'r-' + String(this.pres()?.rarity || 'normal').toLowerCase());

  protected readonly verdictTone = computed(() => VERDICT_TONE[String(this.pres()?.verdict || '').toUpperCase()] ?? 'mid');

  protected readonly verdictTitle = computed(() => {
    const p = this.pres();
    if (!p) return '';
    const key = 'compare.verdict.' + String(p.verdict || '').toUpperCase();
    const tr = this.i18n.t(key);
    return tr !== key ? tr : p.verdict_label || p.verdict;
  });

  protected readonly replacingText = computed(() => {
    const p = this.pres();
    if (!p) return '';
    return p.compared_against?.name || p.baseline_line || this.i18n.t('compare.emptySlot');
  });

  protected slotName(label: string): string {
    return slotLabel(this.i18n, label);
  }

  protected label(row: CompareMetricRow): string {
    return rowLabel(this.i18n, row);
  }

  protected delta(row: CompareMetricRow): string {
    return rowDelta(row, this.i18n.locale());
  }

  protected range(row: CompareMetricRow): string {
    return rowRange(row, this.i18n.locale());
  }

  protected warn(w: CompareWarning): string {
    return warningText(this.i18n, w);
  }

  protected rowTone(row: CompareMetricRow): 'pos' | 'neg' | 'neu' {
    if (row.cap_state === 'CAP_LOST' || row.cap_state === 'BELOW_CAP_WORSENED') return 'neg';
    if (row.direction === 'positive') return 'pos';
    if (row.direction === 'negative') return 'neg';
    return 'neu';
  }
}
