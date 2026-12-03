import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { GearItemData } from './social-models';

@Component({
  selector: 'app-gear-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (item(); as it) {
      <article class="poe-card" [class]="'poe-card r-' + rarityKey()" [class.compact]="compact()">
        <header class="head">
          <div class="title-col">
            <div class="name">{{ it.name }}</div>
            @if (it.base && it.base !== it.name) {
              <div class="base">{{ it.base }}</div>
            }
          </div>
          <div class="badges">
            @if (it.itemLevel) {
              <span class="chip">iLvl {{ it.itemLevel }}</span>
            }
            @if (it.levelReq) {
              <span class="chip">Req {{ it.levelReq }}</span>
            }
          </div>
        </header>

        @if (it.dps; as dps) {
          <div class="dps-bar">
            <span class="dps-main"><strong>{{ dps.total }}</strong> DPS</span>
            @if (dps.physical > 0) {
              <span>pDPS {{ dps.physical }}</span>
            }
            @if (dps.elemental > 0) {
              <span class="elem">eDPS {{ dps.elemental }}</span>
            }
            @if (dps.chaos > 0) {
              <span class="chaos">cDPS {{ dps.chaos }}</span>
            }
            <span>APS {{ dps.aps }}</span>
            @if (dps.crit > 0) {
              <span>Crit {{ dps.crit }}%</span>
            }
          </div>
        }

        @if (!compact() && it.properties?.length) {
          <div class="props">
            @for (p of it.properties; track p.label) {
              <span><em>{{ p.label }}:</em> {{ p.value }}</span>
            }
          </div>
        }

        @if (visibleMods().length) {
          <ul class="mods">
            @for (m of visibleMods(); track $index) {
              <li [class]="'m-' + m.kind">
                @if (m.tier) {
                  <span class="tier">T{{ m.tier }}</span>
                }
                <span>{{ m.text }}</span>
              </li>
            }
          </ul>
        }

        @if (it.corrupted || it.sockets) {
          <footer class="foot">
            @if (it.sockets) {
              <span class="sock">Sockets: {{ it.sockets }}</span>
            }
            @if (it.corrupted) {
              <span class="corr">Corrupted</span>
            }
          </footer>
        }
      </article>
    }
  `,
  styles: `
    .poe-card {
      background: #13110e;
      border: 1px solid var(--line-2);
      border-radius: 10px;
      overflow: hidden;
      font-size: var(--fs-xs);
    }
    .r-unique { border-color: rgba(196, 114, 52, 0.7); }
    .r-unique .head { background: linear-gradient(180deg, rgba(175, 96, 37, 0.3), rgba(20, 16, 13, 0.8)); }
    .r-unique .name { color: #e2894a; }
    .r-rare { border-color: rgba(212, 184, 96, 0.55); }
    .r-rare .head { background: linear-gradient(180deg, rgba(155, 132, 54, 0.25), rgba(20, 16, 13, 0.8)); }
    .r-rare .name { color: #f5df86; }
    .r-magic { border-color: rgba(111, 154, 214, 0.55); }
    .r-magic .head { background: linear-gradient(180deg, rgba(72, 112, 175, 0.25), rgba(20, 16, 13, 0.8)); }
    .r-magic .name { color: #9bc0f7; }
    .r-normal .name { color: var(--text); }

    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 11px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }
    .name {
      font-family: var(--font-title);
      font-size: var(--fs-sm);
      font-weight: 600;
      line-height: 1.2;
    }
    .base { color: var(--text-2); margin-top: 2px; }
    .badges { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
    .chip {
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.07);
      color: var(--text-2);
      white-space: nowrap;
    }
    .dps-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 6px 11px;
      background: rgba(201, 138, 82, 0.12);
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      color: var(--text-2);
    }
    .dps-main { color: var(--ember); }
    .elem { color: #8ec5ff; }
    .chaos { color: #d58cff; }
    .props {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      padding: 6px 11px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      color: var(--muted);
      em { font-style: normal; color: var(--text-2); }
    }
    .mods {
      list-style: none;
      margin: 0;
      padding: 8px 11px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: #a8c7f7;
    }
    .mods li { display: flex; gap: 6px; align-items: baseline; line-height: 1.3; }
    .m-implicit { color: #d9c39b; }
    .m-rune, .m-enchant { color: #8ad8b0; }
    .m-desecrated { color: #c9a0ff; }
    .tier {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 4px;
      background: rgba(201, 138, 82, 0.2);
      color: var(--copper-2);
      flex: none;
    }
    .foot {
      display: flex;
      justify-content: space-between;
      padding: 5px 11px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
    }
    .sock { color: var(--muted); }
    .corr { color: var(--danger); font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
  `,
})
export class GearItemCardComponent {
  readonly item = input<GearItemData | null | undefined>(null);
  readonly compact = input(false);

  protected readonly rarityKey = computed(() => {
    const r = (this.item()?.rarity || 'normal').toLowerCase();
    if (r.includes('unique')) return 'unique';
    if (r.includes('rare')) return 'rare';
    if (r.includes('magic')) return 'magic';
    return 'normal';
  });

  protected readonly visibleMods = computed(() => {
    const mods = this.item()?.mods ?? [];
    return this.compact() ? mods.slice(0, 5) : mods;
  });
}
