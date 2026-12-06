import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { IconsService } from '../background/icons.service';
import { PobService } from '../background/pob.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import {
  EMOTIONS,
  EMOTION_ITEMS,
  type AnointData,
  type AnointResult,
  type KeywordFilter,
  affordableAnoints,
  anointSearch,
  buildDictionary,
  clampCount,
  keywordChips,
  matchesKeywords,
  matchesText,
  normalizeStock,
  stockTotal,
} from './anoint-logic';
import { ANOINT_SAMPLES } from './anoint-samples';

type ChipMode = 'must' | 'any' | 'exclude';
const CHIP_MODES: readonly ChipMode[] = ['must', 'any', 'exclude'];

/** Notables shown at first and added by each "Show more". */
const PAGE = 40;
/** Keyword chips shown before "more keywords". */
const CHIPS_SHOWN = 30;
const TOAST_MS = 2600;
/** Second click on "Reset" must come within this time. */
const RESET_CONFIRM_MS = 3000;

/**
 * Tools › Anoints (Exile-UI Enchant Finder): the player's emotions (typed, or read with the omnikey on a stack in the game),
 * the notables they pay for, keyword filters and a click that pastes the notable's search in the game.
 * Recipes come from the player's own Path of Building 2 install.
 */
@Component({
  selector: 'app-anoints',
  imports: [FormsModule, TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './anoints.component.html',
  styleUrl: './anoints.component.scss',
})
export class AnointsComponent {
  private cfg = inject(ConfigService);
  private pob = inject(PobService);
  private i18n = inject(I18n);
  protected data = inject(DataService);
  protected icons = inject(IconsService);

  protected readonly emotions = EMOTIONS;
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  /** Browser preview: sample recipes, the app reads the player's PoB2. */
  protected readonly preview = signal(false);
  private readonly recipes = signal<readonly AnointData[]>([]);

  protected readonly stock = computed(() => normalizeStock(this.cfg.config().anoints?.stock));
  protected readonly total = computed(() => stockTotal(this.stock()));
  protected readonly reforge = computed(() => this.cfg.config().anoints?.reforge === true);
  protected readonly sortDesc = computed(() => this.cfg.config().anoints?.sortDesc === true);
  protected readonly omnikey = computed(() => this.cfg.config().hotkeys?.omnikey || 'Capslock');
  protected readonly namesPt = computed(() => this.data.namesMode() === 'pt');

  protected readonly search = signal('');
  protected readonly filter = signal<KeywordFilter>({ must: [], any: [], exclude: [] });
  protected readonly mode = signal<ChipMode>('must');
  protected readonly hidden = signal<ReadonlySet<number>>(new Set());
  protected readonly shown = signal(PAGE);
  protected readonly allChips = signal(false);
  protected readonly confirmReset = signal(false);
  protected readonly toast = signal('');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly dictionary = computed(() => buildDictionary(this.recipes()));
  /** Everything the stock pays for (before the filters). */
  protected readonly affordable = computed(() => affordableAnoints(this.recipes(), this.stock(), this.reforge(), this.sortDesc()));
  /** Keyword filters and hidden notables (the base of the chips, like Exile-UI: text search and "any" do not change them). */
  private readonly keywordBase = computed(() => {
    const f = this.filter();
    const hide = this.hidden();
    return this.affordable().filter((r) => !hide.has(r.anoint.id) && matchesKeywords(r.anoint.stats, { must: f.must, any: [], exclude: f.exclude }));
  });
  protected readonly results = computed<AnointResult[]>(() => {
    const f = this.filter();
    const q = this.search();
    return this.keywordBase().filter((r) => matchesKeywords(r.anoint.stats, f) && matchesText(r.anoint.name, r.anoint.stats, q));
  });
  protected readonly visible = computed(() => this.results().slice(0, this.shown()));
  protected readonly chips = computed(() => keywordChips(this.keywordBase().map((r) => r.anoint.stats), this.dictionary(), this.filter()));
  protected readonly chipsShown = computed(() => (this.allChips() ? this.chips() : this.chips().slice(0, CHIPS_SHOWN)));
  /** Chosen keywords by kind, only the kinds that have some. */
  protected readonly chosenGroups = computed(() => {
    const f = this.filter();
    return CHIP_MODES.map((kind) => ({ kind, words: f[kind] })).filter((g) => g.words.length > 0);
  });
  protected readonly anyChosen = computed(() => this.chosenGroups().length > 0);

  constructor() {
    void this.icons.load();
    void this.data.load();
    void this.loadRecipes();
    inject(DestroyRef).onDestroy(() => {
      if (this.toastTimer) clearTimeout(this.toastTimer);
      if (this.resetTimer) clearTimeout(this.resetTimer);
    });
  }

  private async loadRecipes(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await this.pob.anointRecipes();
      if (res.ok && res.data) {
        this.recipes.set(res.data.recipes);
        this.error.set('');
      } else if ((res as { code?: string }).code === 'APP_ONLY') {
        this.recipes.set(ANOINT_SAMPLES);
        this.preview.set(true);
      } else this.error.set(this.pob.pob2ErrorText(res as { code?: string }));
    } catch {
      this.error.set(this.i18n.t('pob2.readFailed'));
    } finally {
      this.loading.set(false);
    }
  }

  /* ---------- Emotions ---------- */

  protected emotionName(e: string): string {
    return this.data.gameName(EMOTION_ITEMS[e] ?? e, 'items');
  }

  protected emotionIcon(e: string): string {
    return this.icons.get(EMOTION_ITEMS[e] ?? e);
  }

  protected setCount(e: string, value: unknown): void {
    const stock = { ...this.stock(), [e]: clampCount(value) };
    this.cfg.patch('anoints', { stock });
  }

  protected step(e: string, by: number): void {
    this.setCount(e, (this.stock()[e] ?? 0) + by);
  }

  protected wheel(ev: WheelEvent, e: string): void {
    ev.preventDefault();
    this.step(e, ev.deltaY < 0 ? 1 : -1);
  }

  protected reset(): void {
    if (!this.confirmReset()) {
      this.confirmReset.set(true);
      if (this.resetTimer) clearTimeout(this.resetTimer);
      this.resetTimer = setTimeout(() => this.confirmReset.set(false), RESET_CONFIRM_MS);
      return;
    }
    this.confirmReset.set(false);
    this.cfg.patch('anoints', { stock: normalizeStock({}) });
  }

  protected toggleReforge(on: boolean): void {
    this.cfg.patch('anoints', { reforge: on });
    this.shown.set(PAGE);
  }

  protected setSort(desc: boolean): void {
    this.cfg.patch('anoints', { sortDesc: desc });
    this.shown.set(PAGE);
  }

  /* ---------- Keywords and list ---------- */

  /** Click on a free keyword: adds it as the chosen kind. Right click always excludes. */
  protected pickChip(word: string, ev?: MouseEvent): void {
    ev?.preventDefault();
    const kind: ChipMode = ev?.type === 'contextmenu' ? 'exclude' : this.mode();
    const f = this.filter();
    this.filter.set({ ...f, [kind]: [...f[kind], word] });
    this.shown.set(PAGE);
  }

  protected removeChip(kind: ChipMode, word: string): void {
    const f = this.filter();
    this.filter.set({ ...f, [kind]: f[kind].filter((w) => w !== word) });
    this.shown.set(PAGE);
  }

  protected clearChips(): void {
    this.filter.set({ must: [], any: [], exclude: [] });
    this.shown.set(PAGE);
  }

  protected setSearch(q: string): void {
    this.search.set(q);
    this.shown.set(PAGE);
  }

  protected hide(id: number, ev: Event): void {
    ev.stopPropagation();
    this.hidden.set(new Set([...this.hidden(), id]));
  }

  protected unhideAll(): void {
    this.hidden.set(new Set());
  }

  protected more(): void {
    this.shown.set(this.shown() + PAGE);
  }

  protected reforgeText(n: number): string {
    return this.i18n.t(n === 1 ? 'anoints.reforgeOne' : 'anoints.reforgeMany', { n });
  }

  /** One click = the notable's search pasted in the game (Ctrl+F, Ctrl+V), like the quick regex menu. */
  protected async searchInGame(r: AnointResult): Promise<void> {
    const text = anointSearch(r.anoint.name);
    if (!text) return;
    const res = await bridge.anoints.searchInGame(text);
    if (res.ok) return this.say(this.i18n.t('anoints.pasted', { name: r.anoint.name }));
    if (res.reason === 'busy') return;
    if (res.reason === 'no-game') return this.say(this.i18n.t('anoints.noGame'));
    this.say(this.i18n.t(res.reason === 'app-only' ? 'pob2.appOnly' : 'anoints.searchFailed'));
  }

  private say(text: string): void {
    this.toast.set(text);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), TOAST_MS);
  }
}
