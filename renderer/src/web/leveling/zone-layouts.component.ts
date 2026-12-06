import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, linkedSignal, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { LayoutArea } from '../background/models';
import { DataService } from '../background/data.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { OverlayTopbarComponent } from '../ui/overlay-topbar.component';
import {
  labelView,
  normalizeAreaId,
  pickKey,
  trimOldest,
  turnCss,
  validPath,
  variantNumber,
  viewOf,
  type LabelView,
  type LayoutIndex,
  type Turn,
} from './zone-layouts';

/** Remembered choices and turns live in this overlay's own storage (its own origin). */
const STORE_KEY = 'gde.zoneLayouts.v1';
const MAX_PICKS = 300;
const MAX_TURNS = 400;
/** Up to this many drawings side by side; more go to the next row. */
const PER_ROW = 3;

interface Store {
  picks: Record<string, string[]>;
  turns: Record<string, Turn>;
}

interface Tile {
  id: string;
  src: string;
  caption: string;
  captionN: string;
  clickable: boolean;
  turn: string;
  canTurn: boolean;
  labels: LabelView[];
}

function readStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<Store>;
    return { picks: raw.picks && typeof raw.picks === 'object' ? raw.picks : {}, turns: raw.turns && typeof raw.turns === 'object' ? raw.turns : {} };
  } catch {
    return { picks: {}, turns: {} };
  }
}

/**
 * Zone layouts over the game (#/layouts): the drawings of the area the player is in. The player clicks the one that
 * matches the minimap and goes one level deeper (Exile-UI model); the choice is remembered for that map (area + seed).
 * Drawings can be turned and flipped (the game shows some maps rotated). Nothing is read from the screen.
 */
@Component({
  selector: 'app-zone-layouts',
  imports: [TPipe, IconComponent, OverlayTopbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './zone-layouts.component.html',
  styleUrls: ['../tools/widgets.scss', './zone-layouts.component.scss'],
})
export class ZoneLayoutsComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private data = inject(DataService);
  private i18n = inject(I18n);
  private cfg = inject(ConfigService);

  /** Thumbtack (saved by the main process); changes right away on click, then follows the saved value. */
  protected readonly pinned = linkedSignal(() => this.cfg.config().layouts?.pinned === true);
  protected readonly area = signal<LayoutArea | null>(null);
  private readonly index = signal<LayoutIndex | null>(null);
  private readonly store = signal<Store>(readStore());

  private readonly areaId = computed(() => normalizeAreaId(this.area()?.areaId));
  protected readonly areaName = computed(() => (this.areaId() && this.data.loaded() ? this.data.areaName(this.areaId()) : ''));
  protected readonly layouts = computed(() => {
    const areas = this.index()?.areas;
    // Own keys only: an odd id from the log ("constructor") must not reach the object's inherited members.
    return areas && Object.hasOwn(areas, this.areaId()) ? areas[this.areaId()] : null;
  });
  private readonly key = computed(() => pickKey(this.areaId(), this.area()?.seed ?? ''));
  /** Chosen drawings, from the first level down (kept only while each step still exists). */
  protected readonly path = computed(() => validPath(this.layouts()?.variants ?? [], this.store().picks[this.key()] ?? []));

  /** Drawings to show: the options under the last choice, or the last choice alone when it has nothing under it. */
  protected readonly tiles = computed<Tile[]>(() => {
    const lay = this.layouts();
    if (!lay) return [];
    const path = this.path();
    const view = viewOf(lay.variants, path[path.length - 1] ?? '');
    const lang = this.i18n.lang() === 'en' ? 'en' : 'pt';
    const turns = this.store().turns;
    const tile = (id: string, legend: boolean): Tile => {
      const labels = (lay.labels?.[id] ?? []).map((l) => labelView(l, lang, (en) => this.data.gameName(en)));
      const n = variantNumber(id);
      return {
        id,
        src: `layouts/${this.areaId()}/${id}.svg`,
        caption: legend ? 'zl.legend' : n === 'y' ? 'zl.generic' : 'zl.option',
        captionN: n,
        // A legend and a drawing shown alone are not clicked further.
        clickable: !legend && !view.leaf,
        turn: turnCss(turns[`${this.areaId()} ${id}`]),
        // Drawings with text are not turned (the text would turn too).
        canTurn: labels.length === 0 && !legend,
        labels,
      };
    };
    const out = view.options.map((id) => tile(id, false));
    if (view.legend) out.push(tile(view.legend, true));
    return out;
  });

  /** A single map drawing (the final choice) is shown bigger. */
  protected readonly single = computed(() => this.tiles().filter((t) => t.caption !== 'zl.legend').length <= 1);
  protected readonly pickable = computed(() => this.tiles().some((t) => t.clickable));
  protected readonly columns = computed(() => Math.min(PER_ROW, Math.max(1, this.tiles().length)));

  private subs: (() => void)[] = [];
  private ro: ResizeObserver | null = null;

  constructor() {
    document.body.classList.add('hud-mode');
    this.data.load().catch(() => undefined);
    fetch('data/zone-layouts.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: LayoutIndex | null) => this.index.set(j && j.areas ? j : { areas: {} }))
      .catch(() => this.index.set({ areas: {} }));
    const take = (a: LayoutArea | null) => this.area.set(a && a.areaId ? a : null);
    this.subs.push(bridge.layouts.onShow(take), bridge.layouts.onArea(take));
  }

  ngAfterViewInit(): void {
    const el = this.host.nativeElement as HTMLElement;
    this.ro = new ResizeObserver(() => {
      const card = el.querySelector('.zl') as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      bridge.layouts.size(Math.ceil(r.width) + 8, Math.ceil(r.height) + 8);
    });
    this.ro.observe(el);
  }

  ngOnDestroy(): void {
    this.subs.forEach((u) => u());
    this.ro?.disconnect();
  }

  /** Click on a drawing: it is the right one, go one level deeper (a legend or a drawing shown alone stays). */
  protected pick(t: Tile): void {
    if (!t.clickable) return;
    this.savePath([...this.path(), t.id]);
  }

  protected back(): void {
    this.savePath(this.path().slice(0, -1));
  }

  protected turn(t: Tile, ev: Event, what: 'rotate' | 'flip'): void {
    ev.stopPropagation();
    const k = `${this.areaId()} ${t.id}`;
    const cur = this.store().turns[k] ?? { r: 0, f: false };
    const next: Turn = what === 'rotate' ? { r: (cur.r + 1) % 4, f: cur.f } : { r: cur.r, f: !cur.f };
    const turns = { ...this.store().turns };
    delete turns[k];
    if (next.r || next.f) turns[k] = next;
    this.save({ ...this.store(), turns: trimOldest(turns, MAX_TURNS) });
  }

  protected close(): void {
    bridge.layouts.close();
  }

  protected setPinned(on: boolean): void {
    this.pinned.set(on);
    bridge.layouts.pin(on);
  }

  protected dragStart(): void {
    bridge.layouts.dragStart();
  }

  protected dragEnd(): void {
    bridge.layouts.dragEnd();
  }

  private savePath(path: string[]): void {
    const picks = { ...this.store().picks };
    delete picks[this.key()];
    if (path.length) picks[this.key()] = path;
    this.save({ ...this.store(), picks: trimOldest(picks, MAX_PICKS) });
  }

  private save(s: Store): void {
    this.store.set(s);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch {
      /* storage full or blocked: the choice still holds until the window closes */
    }
  }
}
