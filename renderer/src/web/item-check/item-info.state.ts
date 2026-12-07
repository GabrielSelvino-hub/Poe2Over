// Shared state of the item window: the copied item and the waystone reading.
import { Injectable, computed, inject, signal } from '@angular/core';
import { parseItem } from '../../parser/item-parser';
import type { MapModHit } from '../../parser/map-parser';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { I18n } from '../i18n/i18n';
import { MapInfoService } from '../map-check/map-info.service';
import { ItemLangService } from './item-lang.service';

/** Lowest rating with a skull (rating 1 = easy, no skull). */
const DANGER_RANK = 2;
/** Id of the "unknown modifiers" rating (map-mods.json). */
const UNKNOWN_ID = '000';

@Injectable()
export class ItemInfoState {
  private i18n = inject(I18n);
  private lang = inject(ItemLangService);
  private maps = inject(MapInfoService);
  private cfg = inject(ConfigService);

  readonly raw = signal('');
  /** The Portuguese dictionaries could not load (trade site down): the item cannot be read now. */
  readonly langError = signal('');
  readonly item = computed(() => parseItem(this.lang.translate(this.raw())));
  unsub: (() => void) | null = null;
  ro: ResizeObserver | null = null;

  /** Copied waystone → map-info panel in place of item info. */
  readonly mapInfo = computed(() => {
    const it = this.item();
    if (!it || !this.cfg.config().mapInfo.enabled || !this.maps.isMap(it)) return null;
    return this.maps.parse(it);
  });

  /** Full list (opened by "See others"); starts collapsed on each new waystone. */
  readonly expanded = signal(false);

  /**
   * Waystone summary: every modifier with a skull (rating 2–4) goes to "Avoid", worst first, plus one
   * "Unknown modifiers" row when some lines were not recognized; starred ones go to "Find"; the easy ones
   * (rating 1) stay in "See all". Neutral modifiers (rating 0) are never listed.
   */
  readonly verdict = computed(() => {
    const mp = this.mapInfo();
    const empty = [] as MapModHit[];
    if (!mp) return { key: empty, wanted: empty, rest: empty };
    const key = mp.mods.filter((m) => m.rank >= DANGER_RANK);
    if (mp.unknown.length && !this.maps.isHidden(UNKNOWN_ID) && this.maps.rank(UNKNOWN_ID) >= DANGER_RANK) {
      key.push({ id: UNKNOWN_ID, type: 'area', label: this.maps.label(UNKNOWN_ID), value: '', rank: this.maps.rank(UNKNOWN_ID) });
    }
    key.sort((a, b) => b.rank - a.rank);
    const wanted = mp.mods.filter((m) => (m.interest ?? 0) > 0 && m.rank < DANGER_RANK).sort((x, y) => (y.interest ?? 0) - (x.interest ?? 0));
    const rest = mp.mods.filter((m) => m.rank > 0 && m.rank < DANGER_RANK && !(m.interest ?? 0));
    return { key, wanted, rest };
  });

  /**
   * Waystone category by the worst skull among the modifiers (your danger ratings):
   * 0 = Good, 1 = Low risk, 2 = Medium risk, 3 = High risk.
   */
  readonly status = computed(() => {
    const mp = this.mapInfo();
    if (!mp) return { kind: 'good', title: '' };
    const kind = mp.danger >= 4 ? 'high' : mp.danger === 3 ? 'mid' : mp.danger === 2 ? 'low' : 'good';
    return { kind, title: this.i18n.t('map.st.' + kind + 't') };
  });

  interactive(on: boolean): void {
    bridge.item.interactive(on);
  }
}
