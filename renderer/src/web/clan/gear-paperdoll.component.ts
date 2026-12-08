import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { GEAR_SLOTS } from './gear-capture';
import { GearTradeService } from './gear-trade';
import type { GearItemData } from './social-models';

/** Base or unique name (lowercase, English or Portuguese) → inventory art (public/data/base-icons.json). */
const baseIcons = signal<Record<string, string>>({});
let baseIconsLoading: Promise<void> | null = null;
function loadBaseIcons(): void {
  baseIconsLoading ??= fetch('data/base-icons.json')
    .then((r) => r.json())
    .then((j: { names?: Record<string, string> }) => baseIcons.set(j.names ?? {}))
    .catch(() => {
      baseIconsLoading = null;
    });
}

/**
 * Position of each slot in the PoE 2 inventory: column, column span, row, row span. Columns 1 and 10 are the
 * thin previews of the other weapon set; the equipment itself uses columns 2 to 9.
 */
const LAYOUT: Record<string, [number, number, number, number]> = {
  mainHand: [2, 2, 1, 4],
  offHand: [8, 2, 1, 4],
  helm: [5, 2, 1, 2],
  amulet: [7, 1, 3, 1],
  ring1: [4, 1, 4, 1],
  ring2: [7, 1, 4, 1],
  body: [5, 2, 3, 3],
  gloves: [3, 2, 5, 2],
  belt: [5, 2, 6, 1],
  boots: [7, 2, 5, 2],
  flask1: [3, 1, 7, 2],
  flask2: [8, 1, 7, 2],
};
const CHARMS = ['charm1', 'charm2', 'charm3'];
const SLOT_KEYS: Record<string, string> = Object.fromEntries(
  GEAR_SLOTS.map((s) => [s.id, s.i18nKey]),
);

interface Tip {
  item: GearItemData;
  left: number;
  top: number;
}

/**
 * Equipment screen in the Path of Exile 2 format (weapons, armour, jewellery, flasks and charms in their places,
 * weapon sets I and II with the other set shown on the sides), with the item tooltip on hover.
 * Used in my profile and in the profiles of clan members.
 */
@Component({
  selector: 'app-gear-paperdoll',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'pinned.set(null)', '(document:click)': 'pinned.set(null)' },
  template: `
    <div class="frame">
      <div class="title">{{ 'clan.gear.equipment' | t }}</div>
      <div class="grid">
        @for (side of sides; track side.col) {
          <div
            class="set-toggle"
            [style.grid-column]="side.col"
            role="group"
            [attr.aria-label]="'clan.gear.weaponSet' | t"
          >
            <button
              [class.on]="weaponSet() === 1"
              (click)="$event.stopPropagation(); weaponSet.set(1)"
            >
              I
            </button>
            <button
              [class.on]="weaponSet() === 2"
              (click)="$event.stopPropagation(); weaponSet.set(2)"
            >
              II
            </button>
          </div>
        }

        @for (sw of swaps(); track sw.col) {
          <button
            class="swap"
            [style.grid-column]="sw.col"
            [attr.aria-label]="'clan.gear.weaponSet' | t"
            (mouseenter)="hover(sw.item, $event)"
            (mouseleave)="hovered.set(null)"
            (click)="
              $event.stopPropagation(); hovered.set(null); weaponSet.set(weaponSet() === 1 ? 2 : 1)
            "
          >
            @if (sw.item; as it) {
              @if (icon(it); as src) {
                <img [src]="src" alt="" draggable="false" />
              }
            }
          </button>
        }

        @for (c of cells(); track c.id) {
          <button
            [class]="'cell r-' + rarity(c.item)"
            [class.empty]="!c.item"
            [class.pinned]="!!c.item && pinned()?.item === c.item"
            [style.grid-column]="c.col"
            [style.grid-row]="c.row"
            [attr.aria-label]="(c.key | t) + (c.item ? ': ' + c.item.name : '')"
            (mouseenter)="hover(c.item, $event)"
            (mouseleave)="hovered.set(null)"
            (focus)="hover(c.item, $event)"
            (blur)="hovered.set(null)"
            (click)="pin(c.item, $event)"
          >
            @if (c.item; as it) {
              @if (icon(it); as src) {
                <img [src]="src" alt="" draggable="false" />
              } @else {
                <span class="nm">{{ it.name }}</span>
              }

              <span
                [class]="'shop' + (trading() === it ? ' busy' : '')"
                role="button"
                [title]="'clan.gear.trade' | t"
                [attr.aria-label]="'clan.gear.trade' | t"
                (click)="trade(it, $event)"
                ><app-icon name="bag" [size]="12"
              /></span>
              @if (editable()) {
                <span
                  class="rm"
                  role="button"
                  [title]="'clan.gear.remove' | t"
                  (click)="$event.stopPropagation(); remove.emit(c.id)"
                  >×</span
                >
              }
            } @else {
              <span class="slot-label">{{ c.key | t }}</span>
            }
          </button>
        }

        <div class="charms">
          @for (id of charmIds; track id) {
            @let it = slots()[id];
            <button
              [class]="'cell charm r-' + rarity(it)"
              [class.empty]="!it"
              [class.pinned]="!!it && pinned()?.item === it"
              [attr.aria-label]="(slotKey(id) | t) + (it ? ': ' + it.name : '')"
              (mouseenter)="hover(it, $event)"
              (mouseleave)="hovered.set(null)"
              (focus)="hover(it, $event)"
              (blur)="hovered.set(null)"
              (click)="pin(it, $event)"
            >
              @if (it) {
                @if (icon(it); as src) {
                  <img [src]="src" alt="" draggable="false" />
                } @else {
                  <span class="nm">{{ it.name }}</span>
                }

                <span
                  [class]="'shop' + (trading() === it ? ' busy' : '')"
                  role="button"
                  [title]="'clan.gear.trade' | t"
                  [attr.aria-label]="'clan.gear.trade' | t"
                  (click)="trade(it, $event)"
                  ><app-icon name="bag" [size]="12"
                /></span>
                @if (editable()) {
                  <span
                    class="rm"
                    role="button"
                    [title]="'clan.gear.remove' | t"
                    (click)="$event.stopPropagation(); remove.emit(id)"
                    >×</span
                  >
                }
              }
            </button>
          }
        </div>
      </div>
    </div>

    @if (tip(); as t) {
      @let it = t.item;
      <div
        [class]="'tip r-' + rarity(it)"
        [style.left.px]="t.left"
        [style.top.px]="t.top"
        (click)="$event.stopPropagation()"
      >
        <header>
          <div class="t-name">{{ it.name }}</div>
          @if (it.base && it.base !== it.name) {
            <div class="t-name">{{ it.base }}</div>
          }
        </header>
        <div class="t-body">
          @if (it.itemClass) {
            <div class="muted">{{ it.itemClass }}</div>
          }
          @if (it.quality) {
            <div>
              <span class="muted">Quality: </span><span class="aug">+{{ it.quality }}%</span>
            </div>
          }
          @for (p of props(it); track $index) {
            <div>
              <span class="muted">{{ p.label }}: </span><span class="val">{{ p.value }}</span>
            </div>
          }
          @if (it.dps; as d) {
            <div>
              <span class="muted">DPS: </span><span class="val">{{ d.total }}</span>
            </div>
          }
          @if (it.itemLevel) {
            <div>
              <span class="muted">Item Level: </span><span class="val">{{ it.itemLevel }}</span>
            </div>
          }
          @if (it.levelReq) {
            <div class="sep"></div>
            <div>
              <span class="muted">Requires: </span><span class="val">Level {{ it.levelReq }}</span>
            </div>
          }
          @for (g of modGroups(it); track $index) {
            <div class="sep"></div>
            @for (m of g; track $index) {
              <div [class]="'mod k-' + m.kind">{{ m.text }}</div>
            }
          }
          @if (it.sockets) {
            <div class="sep"></div>
            <div class="muted">Sockets: {{ it.sockets }}</div>
          }
          @if (it.corrupted) {
            <div class="sep"></div>
            <div class="corr">Corrupted</div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .frame {
      --u: 50px;
      --g: 7px;
      --sw: 26px;
      width: max-content;
      margin: 0 auto;
      padding: 12px 18px 18px;
      border: 1px solid #5a4a31;
      border-radius: 6px;
      background:
        radial-gradient(ellipse at 50% 35%, rgba(120, 100, 70, 0.16), transparent 65%),
        linear-gradient(180deg, #1c1a17, #0f0e0c);
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 0 40px rgba(0, 0, 0, 0.8),
        0 6px 20px rgba(0, 0, 0, 0.5);
    }
    .title {
      text-align: center;
      margin: 0 auto 10px;
      padding: 3px 26px;
      width: max-content;
      font-family: var(--font-title);
      font-size: 1.05rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #e8cf96;
      background: linear-gradient(180deg, #2f271b, #1a150e);
      border: 1px solid #7a6440;
      border-radius: 3px;
      text-shadow: 0 1px 2px #000;
    }
    .grid {
      display: grid;
      grid-template-columns: var(--sw) repeat(8, var(--u)) var(--sw);
      grid-template-rows: 26px repeat(8, var(--u));
      gap: var(--g);
    }
    .set-toggle {
      grid-row: 1;
      display: flex;
      gap: 3px;
      justify-content: center;
      align-items: center;
    }
    .set-toggle button {
      width: 20px;
      height: 24px;
      padding: 0;
      border-radius: 3px;
      border: 1px solid #4a3d29;
      background: #14110d;
      color: #7d6d52;
      font-family: var(--font-title);
      font-size: 0.8rem;
      cursor: pointer;
    }
    .set-toggle button.on {
      background: #3a2f1f;
      border-color: #c9a865;
      color: #f3dfae;
    }

    .cell,
    .swap {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px;
      border-radius: 2px;
      border: 1px solid #3d3324;
      background: radial-gradient(circle at 50% 45%, #15130f, #080706);
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 0 14px rgba(0, 0, 0, 0.9);
      cursor: pointer;
      overflow: hidden;
      font: inherit;
      color: var(--text);
    }
    .cell.empty {
      cursor: default;
      border-color: #2a241a;
    }
    .cell img,
    .swap img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      pointer-events: none;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.9));
    }
    .cell:focus-visible,
    .swap:focus-visible,
    .set-toggle button:focus-visible {
      outline: 2px solid #e8cf96;
      outline-offset: 1px;
    }
    .cell:not(.empty):hover,
    .cell.pinned {
      border-color: #d8b770;
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 0 18px rgba(216, 183, 112, 0.18);
    }
    .cell.r-unique {
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 -10px 18px rgba(175, 96, 37, 0.22);
    }
    .cell.r-rare {
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 -10px 18px rgba(255, 255, 119, 0.1);
    }
    .cell.r-magic {
      box-shadow:
        inset 0 0 0 1px #000,
        inset 0 -10px 18px rgba(136, 136, 255, 0.16);
    }

    .swap {
      grid-row: 2 / span 3;
      padding: 2px;
      opacity: 0.75;
    }
    .swap:hover {
      opacity: 1;
      border-color: #8a7448;
    }

    .slot-label {
      font-size: 0.55rem;
      line-height: 1.1;
      text-align: center;
      color: #4d4335;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .nm {
      font-size: 0.62rem;
      line-height: 1.15;
      text-align: center;
      color: #c8c8c8;
      white-space: normal;
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .r-rare .nm {
      color: #ffff77;
    }
    .r-unique .nm {
      color: #af6025;
    }
    .r-magic .nm {
      color: #8888ff;
    }
    .shop {
      position: absolute;
      top: 2px;
      left: 2px;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border: 1px solid rgba(201, 162, 122, 0.45);
      border-radius: 4px;
      background: rgba(12, 10, 8, 0.78);
      color: #c9a27a;
      cursor: pointer;
      opacity: 0.75;
      transition: opacity 0.12s, color 0.12s, border-color 0.12s;
    }
    .cell:hover .shop {
      opacity: 1;
    }
    .shop:hover {
      color: #f4ebde;
      border-color: var(--copper-2);
    }
    .shop.busy {
      opacity: 0.5;
      cursor: progress;
    }
    .charm .shop {
      top: 1px;
      left: 1px;
      width: 15px;
      height: 15px;
    }
    .rm {
      position: absolute;
      top: 1px;
      right: 3px;
      font-size: 14px;
      line-height: 1;
      color: #b9a98a;
      opacity: 0;
      transition: opacity 0.12s;
      text-shadow: 0 1px 2px #000;
    }
    .cell:hover .rm {
      opacity: 1;
    }
    .rm:hover {
      color: var(--danger);
    }
    .charms {
      grid-column: 4 / span 4;
      grid-row: 8;
      display: flex;
      justify-content: center;
      gap: var(--g);
    }
    .charm {
      width: var(--u);
      height: var(--u);
    }

    .tip {
      position: fixed;
      z-index: 1000;
      width: 380px;
      max-height: calc(100vh - 16px);
      overflow: auto;
      background: rgba(10, 12, 14, 0.97);
      border: 1px solid #7d7a5c;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55);
      font-size: 0.86rem;
      text-align: center;
    }
    .tip header {
      padding: 7px 12px;
      background: #2e2c1f;
      border-bottom: 1px solid #5e5a3d;
    }
    .t-name {
      font-family: var(--font-title);
      font-weight: 700;
      font-size: 1.02rem;
      line-height: 1.25;
      color: #c8c8c8;
    }
    .tip.r-rare {
      border-color: #b7a95a;
    }
    .tip.r-rare header {
      background: #3a3720;
    }
    .tip.r-rare .t-name {
      color: #ffff77;
    }
    .tip.r-unique {
      border-color: #a9643a;
    }
    .tip.r-unique header {
      background: #3a2617;
    }
    .tip.r-unique .t-name {
      color: #af6025;
    }
    .tip.r-magic {
      border-color: #6271b8;
    }
    .tip.r-magic header {
      background: #1f2540;
    }
    .tip.r-magic .t-name {
      color: #8888ff;
    }
    .t-body {
      padding: 8px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .muted {
      color: #8c8c8c;
    }
    .val {
      color: #ececec;
    }
    .aug {
      color: #8888ff;
    }
    .sep {
      height: 1px;
      margin: 5px 10%;
      background: linear-gradient(90deg, transparent, #7d7a5c, transparent);
    }
    .mod {
      color: #8888ff;
      line-height: 1.35;
    }
    .mod.k-rune,
    .mod.k-enchant {
      color: #b4b4ff;
    }
    .mod.k-desecrated {
      color: #c9a0ff;
    }
    .corr {
      color: #d20000;
      font-weight: 600;
    }
  `,
})
export class GearPaperdollComponent {
  readonly slots = input<Record<string, GearItemData>>({});
  /** My profile: shows the remove button on each item. */
  readonly editable = input(false);
  /** Weapon set shown (I or II); two-way, so my profile can capture into the set being viewed. */
  readonly weaponSet = model<1 | 2>(1);
  readonly remove = output<string>();
  private gearTrade = inject(GearTradeService);
  /** Item whose trade search is being prepared (the first time loads the trade site data). */
  protected readonly trading = signal<GearItemData | null>(null);

  protected readonly hovered = signal<Tip | null>(null);
  protected readonly pinned = signal<Tip | null>(null);
  protected readonly tip = computed(() => this.hovered() ?? this.pinned());
  protected readonly charmIds = CHARMS;
  /** I / II toggles above each weapon column, like the game. */
  protected readonly sides = [{ col: '2 / span 2' }, { col: '8 / span 2' }];

  constructor() {
    loadBaseIcons();
  }

  /** Shop icon: opens the trade site (same league as the price check) searching for items like this one. */
  protected trade(it: GearItemData, ev: Event): void {
    ev.stopPropagation();
    if (this.trading()) return;
    this.trading.set(it);
    void this.gearTrade.open(it).finally(() => this.trading.set(null));
  }

  /** Slots one row down (row 1 holds the I / II toggles). */
  protected readonly cells = computed(() => {
    const s = this.slots() ?? {};
    const two = this.weaponSet() === 2;
    return Object.entries(LAYOUT).map(([id, [c, cs, r, rs]]) => {
      const real = two && (id === 'mainHand' || id === 'offHand') ? id + '2' : id;
      return {
        id: real,
        key: SLOT_KEYS[real] ?? SLOT_KEYS[id],
        item: s[real] as GearItemData | undefined,
        col: `${c} / span ${cs}`,
        row: `${r + 1} / span ${rs}`,
      };
    });
  });

  /** Thin previews of the other weapon set, at the far left (weapon) and far right (off hand). */
  protected readonly swaps = computed(() => {
    const s = this.slots() ?? {};
    const other = this.weaponSet() === 1 ? '2' : '';
    return [
      { col: '1', item: s['mainHand' + other] as GearItemData | undefined },
      { col: '10', item: s['offHand' + other] as GearItemData | undefined },
    ];
  });

  protected slotKey(id: string): string {
    return SLOT_KEYS[id] ?? id;
  }

  protected rarity(it: GearItemData | undefined): string {
    if (!it) return 'none';
    const r = (it.rarity || '').toLowerCase();
    if (r.includes('unique') || r.includes('únic')) return 'unique';
    if (r.includes('rare') || r.includes('rar')) return 'rare';
    if (r.includes('magic') || r.includes('mágic')) return 'magic';
    return 'normal';
  }

  /** Unique art first (by name), then the base art. */
  protected icon(it: GearItemData): string {
    const map = baseIcons();
    const name = (it.name || '').toLowerCase();
    const base = (it.base || '').toLowerCase();
    return (this.rarity(it) === 'unique' ? map[name] : undefined) ?? map[base] ?? map[name] ?? '';
  }

  /** Properties shown in the game tooltip (quality and item level have their own lines). */
  protected props(it: GearItemData): { label: string; value: string }[] {
    return (it.properties ?? []).filter(
      (p) =>
        !/^(quality|qualidade|item level|requires|level|rarity|item class)$/i.test(p.label.trim()),
    );
  }

  /** Mods in the game order: enchant/rune, implicit, then the rest; each group gets a separator line. */
  protected modGroups(it: GearItemData): GearItemData['mods'][] {
    const mods = it.mods ?? [];
    const first = mods.filter((m) => m.kind === 'enchant' || m.kind === 'rune');
    const impl = mods.filter((m) => m.kind === 'implicit');
    const rest = mods.filter(
      (m) => m.kind !== 'enchant' && m.kind !== 'rune' && m.kind !== 'implicit',
    );
    return [first, impl, rest].filter((g) => g.length);
  }

  /** Mouse hover and keyboard focus show the same tooltip; click/Enter pins it (the way to inspect without hover). */
  protected hover(it: GearItemData | undefined, ev: Event): void {
    this.hovered.set(it ? this.place(it, ev.currentTarget as HTMLElement) : null);
  }

  protected pin(it: GearItemData | undefined, ev: MouseEvent): void {
    ev.stopPropagation();
    if (!it) return;
    this.pinned.set(
      this.pinned()?.item === it ? null : this.place(it, ev.currentTarget as HTMLElement),
    );
  }

  /** Next to the item, on the side with room; never off the window. */
  private place(item: GearItemData, el: HTMLElement): Tip {
    const r = el.getBoundingClientRect();
    const w = 380;
    const left = r.right + 10 + w <= innerWidth ? r.right + 10 : Math.max(8, r.left - 10 - w);
    const estH = 140 + (item.mods?.length ?? 0) * 22 + (item.properties?.length ?? 0) * 20;
    const top = Math.max(8, Math.min(r.top, innerHeight - estH - 8));
    return { item, left, top };
  }
}
