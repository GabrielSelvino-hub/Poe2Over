import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from '../clan/format-utils';
import { SocialApiService } from '../clan/social-api.service';
import type { CompositeWeights, RankingEntry, RankingMetric } from '../clan/social-models';

@Component({
  selector: 'app-ranking',
  imports: [FormsModule, RouterLink, TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ranking.component.html',
  styleUrl: './ranking.component.scss',
})
export class RankingComponent {
  protected api = inject(SocialApiService);

  protected readonly metric = signal<RankingMetric>('maps_done');
  protected readonly league = signal<string>('all');
  protected readonly range = signal<'7d' | '30d' | 'all'>('all');

  protected readonly weights = signal<CompositeWeights>({
    max_gold: 20,
    maps_done: 25,
    played_total: 15,
    survival_rate: 15,
    weapon_dps: 15,
    loans_lent: 10,
  });

  protected readonly metrics: RankingMetric[] = [
    'maps_done',
    'max_gold',
    'played_total',
    'best_session',
    'avg_session',
    'survival_rate',
    'weapon_dps',
    'loans_lent',
    'deaths_total',
    'composite',
  ];

  protected readonly podium = computed(() => this.api.rankingEntries().slice(0, 3));

  constructor() {
    void this.api.init();
    effect(() => {
      const cid = this.api.activeClanId();
      const m = this.metric();
      const lg = this.league();
      const rg = this.range();
      const w = this.weights();
      if (!cid) return;
      void this.api.loadRanking(m, lg, rg, m === 'composite' ? w : undefined);
    });
  }

  protected setWeight<K extends keyof CompositeWeights>(key: K, val: number): void {
    this.weights.update((w) => ({ ...w, [key]: Math.max(0, Math.min(100, Number(val) || 0)) }));
  }

  protected formatValue(entry: RankingEntry): string {
    const m = this.metric();
    switch (m) {
      case 'max_gold':
        return formatGold(entry.value);
      case 'played_total':
      case 'best_session':
      case 'avg_session':
        return formatDuration(entry.value);
      case 'survival_rate':
        return `${entry.value} pts`;
      case 'weapon_dps':
        return entry.value > 0 ? `${entry.value} DPS` : '—';
      case 'composite':
        return `${entry.value} / 100`;
      default:
        return String(entry.value);
    }
  }
}
