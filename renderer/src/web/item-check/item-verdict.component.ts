// Waystone: risk badge, item states, main numbers, modifiers to avoid and to find, active profiles.
import { ChangeDetectionStrategy, Component, Input, computed, inject } from '@angular/core';
import type { MapInfo } from '../../parser/map-parser';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { IconsService } from '../background/icons.service';
import { I18n, TPipe } from '../i18n/i18n';
import { skullsOf } from '../map-check/map-info.service';
import { IconComponent } from '../ui/icon.component';
import { ItemInfoState } from './item-info.state';
import { ItemMapModsComponent } from './item-map-mods.component';

/** Waystone properties shown as tiles, in order; the first four found are used. */
const STAT_TILES: [prop: string, term: string][] = [
  ['Item Quantity', 'stat.quantity'],
  ['Item Rarity', 'stat.rarity'],
  ['Waystone Drop Chance', 'stat.waystones'],
  ['Monster Effectiveness', 'stat.effect'],
  ['Monster Rarity', 'stat.rares'],
  ['Monster Pack Size', 'stat.pack'],
  ['Pack Size', 'stat.pack'],
];
const MAX_TILES = 4;
const SKULL_SLOTS = [1, 2, 3];

/** Item state chips with the currency that causes them (same look as the price check cards). */
const STATE_CHIPS: { key: 'corrupted' | 'sanctified'; icon: string }[] = [
  { key: 'corrupted', icon: 'Vaal Orb' },
  { key: 'sanctified', icon: 'Omen of Sanctification' },
];

@Component({
  selector: 'app-item-verdict',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, ItemMapModsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-verdict.component.html',
  styleUrls: ['./shared.scss', './item-verdict.component.scss'],
})
export class ItemVerdictComponent {
  private data = inject(DataService);
  private cfg = inject(ConfigService);
  private icons = inject(IconsService);
  private i18n = inject(I18n);
  protected readonly state = inject(ItemInfoState);
  @Input({ required: true }) mp!: MapInfo;

  protected readonly skullSlots = SKULL_SLOTS;

  constructor() {
    void this.icons.load();
  }

  /** "Waystone", in the game language. */
  protected wayName(): string {
    return this.data.gameName('Waystone', 'items');
  }

  /** Corrupted / sanctified chips present on this waystone. */
  protected readonly chips = computed(() => {
    const mp = this.state.mapInfo();
    if (!mp) return [];
    return STATE_CHIPS.filter((c) => mp[c.key]).map((c) => ({
      key: c.key,
      src: this.icons.get(c.icon),
      label: this.data.term(c.key, true),
    }));
  });

  /** The main numbers, as tiles (quantity, rarity, waystones, monster effectiveness). */
  protected readonly stats = computed(() => {
    const mp = this.state.mapInfo();
    if (!mp) return [];
    const seen = new Set<string>();
    const out: { label: string; value: string; ok?: boolean }[] = [];
    for (const [prop, term] of STAT_TILES) {
      const s = mp.summary.find((x) => x.prop === prop);
      if (!s || seen.has(term) || out.length >= MAX_TILES) continue;
      seen.add(term);
      out.push({ label: this.data.term(term), value: s.value, ok: s.ok });
    }
    return out;
  });

  protected skulls(rank: number): number {
    return skullsOf(rank);
  }

  protected stars(n: number): string {
    return '★'.repeat(Math.max(0, Math.min(3, n)));
  }

  /** Names of the active risk and farm profiles. */
  protected readonly profiles = computed(() => {
    const mi = this.cfg.config().mapInfo;
    // The default risk profile is stored as 'Padrão': shown in the interface language.
    const risk = mi.profile || 'Padrão';
    return { risk: risk === 'Padrão' ? this.i18n.t('map.profile.default') : risk, farm: mi.farmProfile || 'Currency' };
  });
}
