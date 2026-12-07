import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { ZoneLayoutsIndexService } from './zone-layouts-index.service';
import { asTurn, labelView, normalizeAreaId, pickKey, trimOldest, turnCss, validPath, variantNumber, viewOf, type LabelView, type Turn } from './zone-layouts';

/**
 * Remembered choices (per map, overlay only) live in the window's own storage. Turns live in the config: the overlay
 * (gde://layouts) and the main window (file://) have separate storages, and the config reaches every window.
 */
const STORE_KEY = 'gde.zoneLayouts.v1';
const MAX_PICKS = 300;
const MAX_TURNS = 400;
/** Up to this many drawings side by side in the overlay; more go to the next row. */
const PER_ROW = 3;

interface Store {
  picks: Record<string, string[]>;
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
    return { picks: raw.picks && typeof raw.picks === 'object' ? raw.picks : {} };
  } catch {
    return { picks: {} };
  }
}

/**
 * Drawings of one area (shared by the Alt+L overlay and the Campaign tab): the player clicks the one that matches the
 * minimap and goes one level deeper (Exile-UI model). Drawings can be turned and flipped. With `remember` the choice is
 * saved for that map (area + seed); without it the choice lasts only while the view is open.
 */
@Component({
  selector: 'app-zone-layouts-view',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // display: contents keeps the overlay layout exactly as when this markup lived inside the card.
  host: { style: 'display: contents' },
  templateUrl: './zone-layouts-view.component.html',
  styleUrls: ['./zone-layouts.component.scss', './zone-layouts-view.component.scss'],
})
export class ZoneLayoutsViewComponent {
  private data = inject(DataService);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private idx = inject(ZoneLayoutsIndexService);

  /**
   * Area id as the log or the guide gives it (normalized here). Not "required": the parents read path() in their own
   * header, which runs before this input is bound on the first pass.
   */
  readonly areaId = input('');
  /** Map seed (overlay only): the choice is remembered per area + seed. */
  readonly seed = input('');
  /** Save the choice in storage (overlay) or keep it only while open (main window). */
  readonly remember = input(true);
  /** Main window: bigger drawings in a responsive grid. */
  readonly large = input(false);

  private readonly store = signal<Store>(readStore());
  /** Turned/flipped drawings, the same in the overlay and in the Campaign tab. */
  private readonly turns = computed<Record<string, Turn>>(() => this.cfg.config().layouts?.turns ?? {});
  /** Choice of a view that does not remember it. */
  private readonly localPath = signal<string[]>([]);

  private readonly area = computed(() => normalizeAreaId(this.areaId()));
  protected readonly loading = computed(() => this.idx.index() === null);
  protected readonly layouts = computed(() => this.idx.of(this.area()));
  private readonly key = computed(() => pickKey(this.area(), this.seed()));
  /** Chosen drawings, from the first level down (kept only while each step still exists). */
  readonly path = computed(() =>
    validPath(this.layouts()?.variants ?? [], this.remember() ? (this.store().picks[this.key()] ?? []) : this.localPath()),
  );

  /** Drawings to show: the options under the last choice, or the last choice alone when it has nothing under it. */
  protected readonly tiles = computed<Tile[]>(() => {
    const lay = this.layouts();
    if (!lay) return [];
    const path = this.path();
    const view = viewOf(lay.variants, path[path.length - 1] ?? '');
    const lang = this.i18n.lang() === 'en' ? 'en' : 'pt';
    const turns = this.turns();
    const area = this.area();
    const tile = (id: string, legend: boolean): Tile => {
      const labels = (lay.labels?.[id] ?? []).map((l) => labelView(l, lang, (en) => this.data.gameName(en)));
      const n = variantNumber(id);
      return {
        id,
        src: `layouts/${area}/${id}.svg`,
        caption: legend ? 'zl.legend' : n === 'y' ? 'zl.generic' : 'zl.option',
        captionN: n,
        // A legend and a drawing shown alone are not clicked further.
        clickable: !legend && !view.leaf,
        turn: turnCss(turns[`${area} ${id}`]),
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
  /** Overlay grid: fixed columns; the main window uses a responsive grid from the stylesheet instead. */
  protected readonly gridColumns = computed(() =>
    this.large() ? null : `repeat(${Math.min(PER_ROW, Math.max(1, this.tiles().length))}, auto)`,
  );

  constructor() {
    this.idx.load();
    this.data.load().catch(() => undefined);
  }

  /** Click on a drawing: it is the right one, go one level deeper (a legend or a drawing shown alone stays). */
  protected pick(t: Tile): void {
    if (!t.clickable) return;
    this.savePath([...this.path(), t.id]);
  }

  back(): void {
    this.savePath(this.path().slice(0, -1));
  }

  protected turn(t: Tile, ev: Event, what: 'rotate' | 'flip'): void {
    ev.stopPropagation();
    // Before the config is read, a save would write the defaults over the player's settings.
    if (!this.cfg.loaded()) return;
    const k = `${this.area()} ${t.id}`;
    const cur = asTurn(this.turns()[k]);
    const next: Turn = what === 'rotate' ? { r: (cur.r + 1) % 4, f: cur.f } : { r: cur.r, f: !cur.f };
    const turns = { ...this.turns() };
    delete turns[k];
    if (next.r || next.f) turns[k] = next;
    this.cfg.patch('layouts', { turns: trimOldest(turns, MAX_TURNS) });
  }

  private savePath(path: string[]): void {
    if (!this.remember()) {
      this.localPath.set(path);
      return;
    }
    const picks = { ...readStore().picks };
    delete picks[this.key()];
    if (path.length) picks[this.key()] = path;
    this.save({ picks: trimOldest(picks, MAX_PICKS) });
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
