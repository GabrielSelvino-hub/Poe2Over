// Loot Filter tab: the tiers of one group as blocks (show/hide box, first item pictures, the look in the game). Opened, a
// block shows its items as cards: drag a card to another tier, right-click it for "Move to…", × takes it out, and new
// items can be added (only names the filter knows).
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import type { LootfilterTier } from '../background/bridge';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { FilterGroup } from './lootfilter-groups';
import { GAME_COLORS, MINIMAP_SHAPES, classIcon, lookOf, sizeClass, tierId, tierName } from './lootfilter-text';
import { LootfilterState } from './lootfilter.state';

/** Item pictures shown on a closed tier before "+N". */
const PEEK = 4;
/** Size used to keep the right-click menu inside the window (px): width, height of a row and of the title/footer. */
const MENU_WIDTH = 240;
const MENU_ROW = 30;
const MENU_EXTRA = 90;
const EDGE = 8;

/** Right-click menu of an item card. */
interface ItemMenu {
  base: string;
  tier: LootfilterTier;
  x: number;
  y: number;
}

@Component({
  selector: 'app-lootfilter-tiers',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lootfilter-tiers.component.html',
  styleUrls: ['./shared.scss', './lootfilter-tiers.component.scss'],
  // A drag cancelled anywhere (or whose card was redrawn) always ends; ESC closes the menu.
  host: { '(document:keydown.escape)': 'closeMenu()', '(document:dragend)': 'dragEnd()' },
})
export class LootfilterTiersComponent {
  private i18n = inject(I18n);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly state = inject(LootfilterState);
  /** Card that opened the menu from the keyboard: the focus goes back to it. */
  private menuOpener: HTMLElement | null = null;
  readonly group = input.required<FilterGroup>();

  /** Tiers opened to show their items. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());
  /** Tier under the dragged item (highlighted when it accepts it). */
  protected readonly over = signal('');
  protected readonly menu = signal<ItemMenu | null>(null);
  /** Text typed in "Add item", per tier. */
  protected readonly adding = signal<Readonly<Record<string, string>>>({});

  protected readonly tierId = tierId;
  protected readonly tierName = tierName;
  protected readonly look = (t: LootfilterTier) => lookOf(t.style);
  protected readonly size = (t: LootfilterTier) => sizeClass(t.style);
  protected readonly gameColor = (name: string | undefined) => (name && GAME_COLORS[name]) || 'var(--text-2)';
  protected readonly shape = (name: string | undefined) => (name && MINIMAP_SHAPES[name]) || '●';
  protected readonly fallbackIcon = (t: LootfilterTier) => classIcon(t.classes);
  protected readonly peek = (t: LootfilterTier) => t.bases.slice(0, PEEK);
  protected readonly more = (t: LootfilterTier) => Math.max(0, t.bases.length - PEEK);

  /** Id of the "Add item" suggestions of a tier (unique in the page). */
  protected listId(t: LootfilterTier): string {
    return 'lf-add-' + this.group().tiers.indexOf(t);
  }

  protected picture(base: string): string {
    return this.state.icons.get(base);
  }

  protected isOpen(t: LootfilterTier): boolean {
    return this.opened().has(tierId(t));
  }

  protected toggle(t: LootfilterTier): void {
    const next = new Set(this.opened());
    if (next.has(tierId(t))) next.delete(tierId(t));
    else next.add(tierId(t));
    this.opened.set(next);
  }

  /** The box: marked = the tier shows its items in the game, unmarked = hides them. */
  protected visibility(t: LootfilterTier, show: boolean): void {
    const v = show ? 'Show' : 'Hide';
    if (t.visibility !== v) void this.state.setVisibility(t, v);
  }

  /* ---------- drag and drop ---------- */

  protected dragStart(event: DragEvent, t: LootfilterTier, base: string): void {
    event.dataTransfer?.setData('text/plain', base);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    this.closeMenu();
    this.state.dragging.set({ base, from: t });
  }

  protected dragEnd(): void {
    this.state.dragging.set(null);
    this.over.set('');
  }

  protected dragOver(event: DragEvent, t: LootfilterTier): void {
    if (!this.state.canDrop(t)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.over.set(tierId(t));
  }

  protected dragLeave(event: DragEvent, t: LootfilterTier): void {
    // Moving over a card inside the same tier is not leaving it.
    const to = event.relatedTarget as Node | null;
    if (to && (event.currentTarget as Node).contains(to)) return;
    if (this.over() === tierId(t)) this.over.set('');
  }

  protected drop(event: DragEvent, t: LootfilterTier): void {
    event.preventDefault();
    this.over.set('');
    void this.state.dropOn(t);
  }

  /** While dragging: the tier is not a place for the item (other kind, or its own tier). */
  protected refuses(t: LootfilterTier): boolean {
    const d = this.state.dragging();
    return !!d && !this.state.canDrop(t);
  }

  /* ---------- right-click menu ---------- */

  /**
   * Right-click on a card (at the mouse) or Enter on a focused card (under the card). Enter on the × inside the card
   * is left to the × (it removes the item). The menu always fits in the window.
   */
  protected openMenu(event: Event, t: LootfilterTier, base: string): void {
    const card = event.currentTarget as HTMLElement;
    const mouse = event instanceof MouseEvent && event.clientX > 0;
    if (!mouse && event.target !== card) return;
    event.preventDefault();
    if (!t.editable) return;
    const rect = card.getBoundingClientRect();
    const height = Math.min(window.innerHeight * 0.6, (this.state.moveTargets(t).length + 1) * MENU_ROW + MENU_EXTRA);
    const x = Math.max(EDGE, Math.min(mouse ? event.clientX : rect.left, window.innerWidth - MENU_WIDTH - EDGE));
    const y = Math.max(EDGE, Math.min(mouse ? event.clientY : rect.bottom, window.innerHeight - height - EDGE));
    this.menuOpener = mouse ? null : card;
    this.menu.set({ base, tier: t, x, y });
    // From the keyboard the first choice gets the focus (after the menu is drawn).
    if (!mouse) setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.menu button')?.focus());
  }

  closeMenu(): void {
    if (!this.menu()) return;
    this.menu.set(null);
    this.menuOpener?.focus();
    this.menuOpener = null;
  }

  protected moveTo(m: ItemMenu, target: LootfilterTier): void {
    this.closeMenu();
    void this.state.moveBase(m.tier, m.base, tierId(target));
  }

  protected removeFromMenu(m: ItemMenu): void {
    this.closeMenu();
    void this.state.removeBase(m.tier, m.base);
  }

  protected targetLabel(t: LootfilterTier): string {
    return t.visibility === 'Hide' ? `${tierName(t.type, t.tier)} ${this.i18n.t('lf.hidesTag')}` : tierName(t.type, t.tier);
  }

  /* ---------- add item ---------- */

  protected addText(t: LootfilterTier): string {
    return this.adding()[tierId(t)] ?? '';
  }

  protected setAdd(t: LootfilterTier, value: string): void {
    this.adding.set({ ...this.adding(), [tierId(t)]: value });
  }

  /** The typed name is an item of this kind of tier that the tier does not have yet. */
  protected canAdd(t: LootfilterTier): boolean {
    const base = this.state.knownBase(t.type, this.addText(t));
    return !!base && !t.bases.includes(base);
  }

  protected add(t: LootfilterTier): void {
    if (!this.canAdd(t)) return;
    void this.state.addBase(t, this.addText(t)).then(() => this.setAdd(t, ''));
  }
}
