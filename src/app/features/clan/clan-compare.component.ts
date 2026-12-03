import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from './format-utils';
import { GEAR_SLOTS } from './gear-capture';
import { GearItemCardComponent } from './item-card.component';
import { CurrencyWealthService } from './currency-wealth.service';
import { SocialApiService } from './social-api.service';
import type { MemberStatsView } from './social-models';

interface CompareRow {
  label: string;
  values: { userId: string; raw: number; text: string; pct: number; best: boolean }[];
}

@Component({
  selector: 'app-clan-compare',
  imports: [FormsModule, TPipe, IconComponent, GearItemCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel selector-bar">
      <div class="sel-head">
        <h3><app-icon name="scale" [size]="18" /> Selecione 2 a 4 amigos para comparar</h3>
        <div class="filters">
          <select [ngModel]="selectedLeague()" (ngModelChange)="onLeagueChange($event)">
            <option value="all">Todas as ligas</option>
            @for (lg of api.leagues(); track lg) {
              <option [value]="lg">{{ lg }}</option>
            }
          </select>
          <select [ngModel]="selectedRange()" (ngModelChange)="onRangeChange($event)">
            <option value="all">Temporada toda</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="7d">Últimos 7 dias</option>
          </select>
        </div>
      </div>

      <div class="member-chips">
        @for (m of pool(); track m.userId) {
          <button
            class="chip-btn"
            [class.on]="selectedIds().includes(m.userId)"
            (click)="toggleMember(m.userId)"
          >
            <span>{{ m.displayName }}</span>
            @if (m.character) {
              <small>Lv {{ m.character.level }}</small>
            }
          </button>
        }
      </div>
    </section>

    @if (selectedMembers().length === 0) {
      <div class="panel empty">Entre em um clã ou inspecione o código de 4 caracteres de um amigo para comparar estatísticas e gear.</div>
    } @else {
      <section class="panel metrics-panel">
        <h3>Comparação de Estatísticas</h3>
        <div class="table-wrap">
          <table class="cmp-table">
            <thead>
              <tr>
                <th>Métrica</th>
                @for (m of selectedMembers(); track m.userId) {
                  <th>
                    <div class="th-name">{{ m.displayName }}</div>
                    <div class="th-sub">{{ m.character ? m.character.name + ' · Lv ' + m.character.level : '—' }}</div>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.label) {
                <tr>
                  <td class="metric-label">{{ row.label }}</td>
                  @for (cell of row.values; track cell.userId) {
                    <td [class.winner]="cell.best">
                      <div class="cell-val">
                        <span>{{ cell.text }}</span>
                        @if (cell.best && selectedMembers().length > 1) {
                          <app-icon name="trophy" [size]="13" />
                        }
                      </div>
                      <div class="bar"><i [style.width.%]="cell.pct"></i></div>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel gear-cmp">
        <div class="sel-head">
          <h3><app-icon name="swords" [size]="18" /> Comparar Armas & Gear (Slot a Slot)</h3>
          <div class="slot-tabs">
            @for (s of slots; track s.id) {
              <button class="slot-pill" [class.on]="activeSlot() === s.id" (click)="activeSlot.set(s.id)">
                {{ s.i18nKey | t }}
              </button>
            }
          </div>
        </div>
        <div class="gear-columns" [style.--cols]="selectedMembers().length">
          @for (m of selectedMembers(); track m.userId) {
            <div class="gear-col">
              <div class="col-head">{{ m.displayName }}</div>
              @if (m.gear?.slots?.[activeSlot()]; as item) {
                <app-gear-item-card [item]="item" />
              } @else {
                <div class="empty-slot">Sem item capturado neste slot</div>
              }
            </div>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; }
    .sel-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
    h3 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0; }
    .filters { display: flex; gap: 8px; }
    .member-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--bg-2); color: var(--text-2); cursor: pointer; font-size: var(--fs-sm); }
    .chip-btn small { color: var(--muted); }
    .chip-btn.on { background: rgba(201, 138, 82, 0.22); border-color: var(--copper); color: var(--title); font-weight: 600; }
    .empty { text-align: center; color: var(--muted); padding: 36px; }
    .table-wrap { overflow-x: auto; margin-top: 12px; }
    .cmp-table { width: 100%; border-collapse: collapse; }
    .cmp-table th, .cmp-table td { padding: 10px 12px; border-bottom: 1px solid var(--line); text-align: left; }
    .th-name { font-family: var(--font-title); color: var(--title); font-size: var(--fs-md); }
    .th-sub { font-size: 0.75rem; color: var(--muted); font-weight: 400; }
    .metric-label { color: var(--text-2); font-weight: 600; white-space: nowrap; }
    .cell-val { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; font-size: var(--fs-sm); color: var(--text); }
    td.winner .cell-val { color: var(--ember); font-weight: 700; }
    td.winner .bar i { background: linear-gradient(90deg, var(--copper), var(--ember)); }
    .bar { height: 5px; background: rgba(255,255,255,0.06); border-radius: 99px; margin-top: 5px; overflow: hidden; }
    .bar i { display: block; height: 100%; background: rgba(156, 192, 240, 0.55); border-radius: 99px; }
    .slot-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
    .slot-pill { padding: 4px 9px; border-radius: 7px; border: 1px solid var(--line-2); background: var(--bg-2); color: var(--text-2); font-size: var(--fs-xs); cursor: pointer; }
    .slot-pill.on { background: rgba(201, 138, 82, 0.25); border-color: var(--copper); color: var(--title); font-weight: 600; }
    .gear-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-top: 14px; }
    .col-head { font-family: var(--font-title); font-size: var(--fs-sm); color: var(--copper-2); margin-bottom: 6px; }
    .empty-slot { border: 1px dashed var(--line-2); border-radius: 10px; padding: 24px 12px; text-align: center; color: var(--muted); font-size: var(--fs-xs); }
  `,
})
export class ClanCompareComponent {
  protected api = inject(SocialApiService);
  protected wealth = inject(CurrencyWealthService);
  readonly preselectId = input<string | null>(null);

  protected readonly slots = GEAR_SLOTS;
  protected readonly selectedIds = signal<string[]>([]);
  protected readonly activeSlot = signal<string>('mainHand');
  protected readonly selectedLeague = signal<string>('all');
  protected readonly selectedRange = signal<'7d' | '30d' | 'all'>('all');

  protected readonly pool = computed<MemberStatsView[]>(() => {
    const list = [...this.api.members()];
    const ext = this.api.inspectedCode()?.profile;
    if (ext && !list.some((m) => m.userId === ext.userId)) list.push(ext);
    return list;
  });

  protected readonly selectedMembers = computed(() => {
    const ids = this.selectedIds();
    const map = new Map(this.pool().map((m) => [m.userId, m]));
    return ids.map((id) => map.get(id)).filter((x): x is MemberStatsView => !!x);
  });

  protected readonly rows = computed<CompareRow[]>(() => {
    const ms = this.selectedMembers();
    if (!ms.length) return [];

    const makeRow = (
      label: string,
      extract: (m: MemberStatsView) => number,
      fmt: (v: number, m: MemberStatsView) => string,
      lowerWins = false,
    ): CompareRow => {
      const raws = ms.map(extract);
      const maxVal = Math.max(1, ...raws);
      const positiveRaws = raws.filter((v) => v > 0);
      const bestVal = lowerWins
        ? positiveRaws.length
          ? Math.min(...positiveRaws)
          : 0
        : Math.max(...raws);
      return {
        label,
        values: ms.map((m, idx) => {
          const raw = raws[idx];
          const best = lowerWins ? raw === bestVal && positiveRaws.length > 0 : raw === bestVal && raw > 0;
          return {
            userId: m.userId,
            raw,
            text: fmt(raw, m),
            pct: Math.min(100, Math.round((raw / maxVal) * 100)),
            best,
          };
        }),
      };
    };

    return [
      makeRow('Patrimônio', (m) => this.wealth.score(m.metrics.currency), (_v, m) => this.wealth.format(m.metrics.currency)),
      makeRow('Tempo Total Jogado', (m) => m.metrics.playedSecsTotal, (v) => formatDuration(v)),
      makeRow('Média por Sessão', (m) => m.metrics.avgSessionSecs, (v) => formatDuration(v)),
      makeRow('Maior Sessão', (m) => m.metrics.bestSessionSecs, (v) => formatDuration(v)),
      makeRow('Mapas Feitos', (m) => m.metrics.mapsDone, (v) => String(v)),
      makeRow('Tempo Médio / Mapa', (m) => m.metrics.avgMapSecs, (v) => (v > 0 ? formatDuration(v) : '—'), true),
      makeRow('Melhor Mapa', (m) => m.metrics.bestMapSecs, (v) => (v > 0 ? formatDuration(v) : '—'), true),
      makeRow('Mortes Totais', (m) => m.metrics.deathsTotal, (v) => String(v), true),
      makeRow(
        'Mortes / Mapa',
        (m) => m.metrics.deathsPerMap ?? 0,
        (_v, m) => (m.metrics.deathsPerMap === null ? '—' : String(m.metrics.deathsPerMap)),
        true,
      ),
      makeRow('DPS Arma Principal', (m) => m.metrics.weaponDps, (v) => (v > 0 ? `${v} DPS` : '—')),
      makeRow('iLvl Médio do Gear', (m) => m.gear?.summary.avgItemLevel ?? 0, (v) => (v > 0 ? String(v) : '—')),
      makeRow('Empréstimos Feitos', (m) => m.metrics.loansLentCount, (v) => String(v)),
    ];
  });

  constructor() {
    effect(() => {
      const p = this.pool();
      const pre = this.preselectId();
      const me = this.api.user()?.id;
      if (!p.length) return;
      if (pre && p.some((m) => m.userId === pre)) {
        const next = [me, pre].filter((x, i, a): x is string => !!x && p.some((m) => m.userId === x) && a.indexOf(x) === i);
        if (next.length) this.selectedIds.set(next);
        return;
      }
      if (!this.selectedIds().length) {
        this.selectedIds.set(p.slice(0, 3).map((m) => m.userId));
      }
    });
  }

  protected toggleMember(userId: string): void {
    this.selectedIds.update((list) => {
      if (list.includes(userId)) return list.filter((x) => x !== userId);
      if (list.length >= 4) return [...list.slice(1), userId];
      return [...list, userId];
    });
  }

  protected onLeagueChange(lg: string): void {
    this.selectedLeague.set(lg);
    void this.api.loadClanDetail(this.api.activeClanId(), lg, this.selectedRange());
  }

  protected onRangeChange(rg: '7d' | '30d' | 'all'): void {
    this.selectedRange.set(rg);
    void this.api.loadClanDetail(this.api.activeClanId(), this.selectedLeague(), rg);
  }
}
