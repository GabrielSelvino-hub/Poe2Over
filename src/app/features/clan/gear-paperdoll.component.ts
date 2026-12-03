import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { TPipe } from '../../core/i18n/i18n';
import { GEAR_SLOTS } from './gear-capture';
import type { GearItemData } from './social-models';

/** Base name (lowercase, English or Portuguese) → local icon. Generated from the craft data (public/data/base-icons.json). */
const baseIcons = signal<Record<string, string>>({});
let baseIconsLoading: Promise<void> | null = null;
function loadBaseIcons(): void {
  baseIconsLoading ??= fetch('data/base-icons.json')
    .then((r) => r.json())
    .then((j: { names?: Record<string, string> }) => baseIcons.set(j.names ?? {}))
    .catch(() => undefined);
}

/** Position of each slot in the PoE2 equipment screen: column, column span, row, row span (8 × 8 grid). */
const LAYOUT: Record<string, [number, number, number, number]> = {
  mainHand: [1, 2, 1, 4],
  offHand: [7, 2, 1, 4],
  helm: [4, 2, 1, 2],
  amulet: [6, 1, 3, 1],
  ring1: [3, 1, 4, 1],
  ring2: [6, 1, 4, 1],
  body: [4, 2, 3, 3],
  gloves: [2, 2, 5, 2],
  belt: [4, 2, 6, 1],
  boots: [6, 2, 5, 2],
  flask1: [2, 1, 7, 2],
  flask2: [7, 1, 7, 2],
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
 * weapon sets I and II), with the item tooltip on hover. Used in my profile and in the profiles of clan members.
 */
@Component({
  selector: 'app-gear-paperdoll',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'pinned.set(null)', '(document:click)': 'pinned.set(null)' },
  template: `
    <div class="doll">
      <div class="sets">
        @for (side of [0, 1]; track side) {
          <div class="set-toggle" role="group" [attr.aria-label]="'clan.gear.weaponSet' | t">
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
      </div>

      <div class="grid">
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
            (click)="pin(c.item, $event)"
          >
            @if (c.item; as it) {
              @if (icon(it); as src) {
                <img [src]="src" alt="" draggable="false" />
              } @else {
                <span class="nm">{{ it.name }}</span>
              }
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
              (click)="pin(it, $event)"
            >
              @if (it) {
                <span class="nm">{{ it.name }}</span>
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
    .doll {
      --u: 44px;
      --g: 6px;
      width: calc(8 * var(--u) + 7 * var(--g));
      margin: 0 auto;
    }
    .sets {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .set-toggle {
      display: flex;
      gap: 4px;
      width: calc(2 * var(--u) + var(--g));
      justify-content: center;
    }
    .set-toggle button {
      width: 22px;
      height: 30px;
      border-radius: 5px;
      border: 1px solid var(--line-2);
      background: var(--bg-2);
      color: var(--muted);
      font-family: var(--font-title);
      cursor: pointer;
    }
    .set-toggle button.on {
      background: #3a4552;
      border-color: #8a9bb0;
      color: #e8eef5;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(8, var(--u));
      grid-template-rows: repeat(8, var(--u));
      gap: var(--g);
    }
    .cell {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      border-radius: 3px;
      border: 1px solid #3c4650;
      background: #1f2830;
      cursor: pointer;
      overflow: hidden;
      font: inherit;
      color: var(--text);
    }
    .cell.empty {
      background: #1a2129;
      border-color: #2a333c;
      cursor: default;
    }
    .cell img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      pointer-events: none;
    }
    .cell:not(.empty):hover,
    .cell.pinned {
      outline: 1px solid #e8d9a8;
      outline-offset: 0;
    }
    .cell.r-rare {
      background: #3b443a;
      border-color: #8f9a5e;
    }
    .cell.r-unique {
      background: #3a322a;
      border-color: #a9643a;
    }
    .cell.r-magic {
      background: #2b3550;
      border-color: #6271b8;
    }
    .cell.r-normal {
      background: #2d3238;
      border-color: #6c737a;
    }
    .slot-label {
      font-size: 0.6rem;
      line-height: 1.1;
      text-align: center;
      color: #56616c;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .nm {
      font-size: 0.62rem;
      line-height: 1.15;
      text-align: center;
      color: var(--text-2);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .r-rare .nm {
      color: #f5e88f;
    }
    .r-unique .nm {
      color: #e2894a;
    }
    .r-magic .nm {
      color: #a9b6ff;
    }
    .rm {
      position: absolute;
      top: 1px;
      right: 3px;
      font-size: 13px;
      line-height: 1;
      color: var(--muted);
      opacity: 0;
      transition: opacity 0.12s;
    }
    .cell:hover .rm {
      opacity: 1;
    }
    .rm:hover {
      color: var(--danger);
    }
    .charms {
      grid-column: 3 / span 4;
      grid-row: 7;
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

  protected readonly hovered = signal<Tip | null>(null);
  protected readonly pinned = signal<Tip | null>(null);
  protected readonly tip = computed(() => this.hovered() ?? this.pinned());
  protected readonly charmIds = CHARMS;

  constructor() {
    loadBaseIcons();
  }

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
        row: `${r} / span ${rs}`,
      };
    });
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

  protected icon(it: GearItemData): string {
    const map = baseIcons();
    return map[(it.base || '').toLowerCase()] ?? map[(it.name || '').toLowerCase()] ?? '';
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

  protected hover(it: GearItemData | undefined, ev: MouseEvent): void {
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
