// Loot Filter tab: the tiers of one group, each with its look in the game, show/hide and its items (move or remove).
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import type { LootfilterTier } from '../background/bridge';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent } from '../ui/select.component';
import { FilterGroup, GAME_COLORS, MINIMAP_SHAPES, lookOf, sizeClass, tierId, tierName } from './lootfilter-text';
import { LootfilterState } from './lootfilter.state';

@Component({
  selector: 'app-lootfilter-tiers',
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lootfilter-tiers.component.html',
  styleUrls: ['./shared.scss', './lootfilter-tiers.component.scss'],
})
export class LootfilterTiersComponent {
  private i18n = inject(I18n);
  protected readonly state = inject(LootfilterState);
  readonly group = input.required<FilterGroup>();

  /** Tiers opened to show their items. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());

  protected readonly tierId = tierId;
  protected readonly tierName = tierName;
  protected readonly look = (t: LootfilterTier) => lookOf(t.style);
  protected readonly size = (t: LootfilterTier) => sizeClass(t.style);
  protected readonly gameColor = (name: string | undefined) => (name && GAME_COLORS[name]) || 'var(--text-2)';
  protected readonly shape = (name: string | undefined) => (name && MINIMAP_SHAPES[name]) || '●';

  protected isOpen(t: LootfilterTier): boolean {
    return this.opened().has(tierId(t));
  }

  protected toggle(t: LootfilterTier): void {
    const next = new Set(this.opened());
    if (next.has(tierId(t))) next.delete(tierId(t));
    else next.add(tierId(t));
    this.opened.set(next);
  }

  /** "Show"/"Hide" pressed on a tier already in that state does nothing. */
  protected visibility(t: LootfilterTier, v: 'Show' | 'Hide'): void {
    if (t.visibility !== v) void this.state.setVisibility(t, v);
  }

  protected moveLabel(): string {
    return this.i18n.t('lf.moveTo');
  }
}
