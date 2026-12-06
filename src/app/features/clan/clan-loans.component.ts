import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { COMMON_CURRENCIES, currencyLabel } from './format-utils';
import { GearItemCardComponent } from './item-card.component';
import { SessionTrackerService } from './session-tracker.service';
import { SocialApiService } from './social-api.service';
import type { ClanLoan, GearItemData, LoanKind } from './social-models';

@Component({
  selector: 'app-clan-loans',
  imports: [FormsModule, TPipe, IconComponent, GearItemCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!api.activeClan()) {
      <div class="panel empty">Crie ou entre em um clã primeiro para registrar empréstimos entre amigos.</div>
    } @else {
      <section class="kpi-strip">
        <div class="kpi ok">
          <span>A Receber (moedas)</span>
          <strong>{{ summary().toReceiveLabel }}</strong>
        </div>
        <div class="kpi warn">
          <span>A Pagar (moedas)</span>
          <strong>{{ summary().toPayLabel }}</strong>
        </div>
        <div class="kpi">
          <span>Itens Emprestados (ativos)</span>
          <strong>{{ summary().activeItems }}</strong>
        </div>
        <div class="kpi">
          <span>Empréstimos Quitados</span>
          <strong>{{ summary().paidCount }}</strong>
        </div>
      </section>

      <section class="panel new-loan">
        <div class="panel-head">
          <h3><app-icon name="handshake" [size]="18" /> Novo Empréstimo no Clã</h3>
          <button class="btn small" (click)="api.loadLoans()"><app-icon name="refresh" [size]="14" /> Atualizar</button>
        </div>

        <div class="loan-form">
          <select [(ngModel)]="direction">
            <option value="lent">Eu emprestei para…</option>
            <option value="borrowed">Eu peguei emprestado de…</option>
          </select>

          <select [(ngModel)]="friendId">
            <option value="">Selecione o amigo…</option>
            @for (m of otherMembers(); track m.userId) {
              <option [value]="m.userId">{{ m.displayName }}</option>
            }
          </select>

          <select [(ngModel)]="kind">
            <option value="currency">Moeda (Currency)</option>
            <option value="item">Item / Equipamento</option>
          </select>

          @if (kind === 'currency') {
            <select [(ngModel)]="currencyId">
              @for (c of currencies; track c.id) {
                <option [value]="c.id">{{ c.label }}</option>
              }
            </select>
            <input type="number" min="0.1" step="any" [(ngModel)]="amountTotal" placeholder="Quantidade" />
          } @else {
            <input [(ngModel)]="itemLabel" placeholder="Nome do item (ou capture via Ctrl+Alt+C)" />
            <button
              class="btn small"
              [class.capture-on]="api.captureMode() === 'loan'"
              (click)="toggleLoanCapture()"
            >
              <app-icon name="spark" [size]="14" /> {{ api.captureMode() === 'loan' ? 'Capturando…' : 'Ctrl+Alt+C' }}
            </button>
          }
          <input type="date" [(ngModel)]="dueDate" title="Prazo combinado (opcional)" />
          <input [(ngModel)]="note" placeholder="Observação (ex.: pra fechar o arco novo)" />
          <button class="btn primary" [disabled]="!canSubmit()" (click)="submitLoan()">
            <app-icon name="plus" [size]="15" /> Registrar Empréstimo
          </button>
        </div>

        @if (kind === 'item' && capturedLoanItem(); as ci) {
          <div class="item-preview">
            <app-gear-item-card [item]="ci" [compact]="true" />
          </div>
        }
      </section>

      <div class="filter-tabs">
        <button class="pill" [class.on]="statusFilter() === 'open'" (click)="statusFilter.set('open')">Em aberto / Pendentes</button>
        <button class="pill" [class.on]="statusFilter() === 'paid'" (click)="statusFilter.set('paid')">Quitados</button>
        <button class="pill" [class.on]="statusFilter() === 'all'" (click)="statusFilter.set('all')">Todos</button>
      </div>

      <section class="loans-list">
        @for (l of filteredLoans(); track l.id) {
          <article class="loan-card" [class]="'st-' + l.status">
            <header class="lc-head">
              <div class="lc-parties">
                <strong>{{ l.lenderName }}</strong>
                <app-icon name="arrowRight" [size]="15" />
                <strong>{{ l.borrowerName }}</strong>
                <span [class]="'badge b-' + l.status">{{ 'clan.loans.status.' + l.status | t }}</span>
                @if (l.dueDate) {
                  <span class="due">Prazo: {{ l.dueDate }}</span>
                }
              </div>
              <div class="lc-main">
                @if (l.kind === 'currency') {
                  <span class="amount">{{ l.amountTotal }} {{ currLabel(l.currencyId) }}</span>
                } @else {
                  <span class="amount item-amt">{{ l.itemLabel }}</span>
                }
              </div>
            </header>

            @if (l.kind === 'currency' && l.amountTotal) {
              <div class="progress-wrap">
                <div class="progress-bar"><i [style.width.%]="progressPct(l)"></i></div>
                <span class="muted small">Pago: {{ l.amountPaid }} / {{ l.amountTotal }} (Falta: {{ remaining(l) }})</span>
              </div>
            }

            @if (l.itemJson) {
              <app-gear-item-card [item]="l.itemJson" [compact]="true" />
            }

            @if (l.note) {
              <p class="note">“{{ l.note }}”</p>
            }

            @if (l.payments.length) {
              <div class="payments">
                @for (p of l.payments; track p.id) {
                  <span class="pay-chip">+{{ p.amount }} ({{ p.recordedByName }}{{ p.note ? ': ' + p.note : '' }})</span>
                }
              </div>
            }

            @if (isParticipant(l) && l.status !== 'paid' && l.status !== 'cancelled') {
              <footer class="lc-actions">
                @if (l.status === 'pending_confirm' && l.createdBy !== api.user()?.id) {
                  <button class="btn small primary" (click)="api.updateLoan(l.id, 'confirm')">
                    <app-icon name="check" [size]="14" /> Confirmar empréstimo
                  </button>
                }
                @if (l.kind === 'currency') {
                  <div class="pay-inline">
                    <input
                      type="number"
                      min="0.1"
                      step="any"
                      [ngModel]="payInputs()[l.id] ?? ''"
                      (ngModelChange)="setPayInput(l.id, $event)"
                      placeholder="Parcela"
                      style="max-width:96px"
                    />
                    <button class="btn small primary-outline" (click)="recordPartial(l)">Registrar pagamento</button>
                  </div>
                  <button class="btn small ok-outline" (click)="api.updateLoan(l.id, 'mark_returned')">Quitar tudo</button>
                } @else {
                  <button class="btn small ok-outline" (click)="api.updateLoan(l.id, 'mark_returned', !!l.stashItemId)">
                    {{ l.stashItemId ? 'Devolver item ao Baú' : 'Marcar item devolvido' }}
                  </button>
                }
                <button class="btn small danger-outline" (click)="api.updateLoan(l.id, 'cancel')">Cancelar</button>
              </footer>
            }
          </article>
        } @empty {
          <div class="panel empty">Nenhum empréstimo nesta categoria.</div>
        }
      </section>
    }
  `,
  styles: `
    .kpi-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .kpi { background: var(--panel); border: 1px solid var(--line-2); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 3px; }
    .kpi span { font-size: 0.75rem; color: var(--muted); }
    .kpi strong { font-size: var(--fs-md); color: var(--title); }
    .kpi.ok strong { color: var(--ok); }
    .kpi.warn strong { color: var(--warn); }
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 16px 18px; margin-bottom: 14px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    h3 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0; }
    .loan-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
    .loan-form > * { min-width: 0; }
    .loan-form > input[placeholder^="Observação"] { grid-column: span 2; }
    .loan-form > button { justify-self: start; white-space: nowrap; }
    .loan-form > button.primary { justify-self: end; }
    @media (max-width: 700px) { .loan-form { grid-template-columns: 1fr; } .loan-form > input[placeholder^="Observação"] { grid-column: auto; } }
    .item-preview { margin-top: 10px; }
    .filter-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 12px; }
    .pill { padding: 6px 12px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--panel); color: var(--text-2); cursor: pointer; font-size: var(--fs-xs); }
    .pill.on { background: rgba(201, 138, 82, 0.22); border-color: var(--copper); color: var(--title); font-weight: 600; }
    .loans-list { display: flex; flex-direction: column; gap: 12px; }
    .loan-card { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 15px 17px; display: flex; flex-direction: column; gap: 10px; }
    .loan-card.st-paid { border-color: rgba(127, 209, 139, 0.35); opacity: 0.85; }
    .loan-card.st-pending_confirm { border-color: rgba(240, 160, 75, 0.5); }
    .lc-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .lc-parties { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--title); }
    .badge { font-size: 0.72rem; padding: 2px 8px; border-radius: 99px; font-weight: 600; }
    .b-pending_confirm { background: rgba(240, 160, 75, 0.2); color: var(--warn); }
    .b-active { background: rgba(156, 192, 240, 0.18); color: var(--blue); }
    .b-paid { background: rgba(127, 209, 139, 0.18); color: var(--ok); }
    .b-cancelled { background: rgba(236, 106, 90, 0.16); color: var(--danger); }
    .due { font-size: 0.75rem; color: var(--muted); }
    .amount { font-family: var(--font-title); font-size: var(--fs-lg); color: var(--ember); font-weight: 700; }
    .item-amt { color: var(--copper-2); }
    .progress-wrap { display: flex; align-items: center; gap: 12px; }
    .progress-bar { flex: 1; height: 7px; background: var(--bg-2); border-radius: 99px; overflow: hidden; }
    .progress-bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--copper), var(--ok)); }
    .note { margin: 0; color: var(--text-2); font-size: var(--fs-xs); font-style: italic; }
    .payments { display: flex; flex-wrap: wrap; gap: 6px; }
    .pay-chip { font-size: 0.75rem; padding: 2px 8px; border-radius: 6px; background: var(--bg-2); border: 1px solid var(--line); color: var(--ok); }
    .lc-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid var(--line); }
    .pay-inline { display: flex; gap: 6px; align-items: center; }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); cursor: pointer; font-size: var(--fs-sm); }
    .btn.small { padding: 5px 10px; font-size: var(--fs-xs); }
    .btn.primary { background: linear-gradient(180deg, #d08c51, #a86430); border-color: #df9f64; color: #18130f; font-weight: 700; }
    .btn.primary-outline { border-color: var(--copper-dim); color: var(--copper-2); }
    .btn.ok-outline { border-color: rgba(127, 209, 139, 0.5); color: var(--ok); }
    .btn.danger-outline { border-color: rgba(236, 106, 90, 0.45); color: var(--danger); margin-left: auto; }
    .btn.capture-on { background: rgba(127, 209, 139, 0.2); border-color: var(--ok); color: var(--ok); }
    .muted { color: var(--muted); }
    .small { font-size: var(--fs-xs); }
    .empty { text-align: center; color: var(--muted); padding: 28px; }
  `,
})
export class ClanLoansComponent {
  protected api = inject(SocialApiService);
  protected tracker = inject(SessionTrackerService);

  protected readonly currencies = COMMON_CURRENCIES;
  protected readonly statusFilter = signal<'open' | 'paid' | 'all'>('open');
  protected readonly payInputs = signal<Record<string, string>>({});

  protected direction: 'lent' | 'borrowed' = 'lent';
  protected friendId = '';
  protected kind: LoanKind = 'currency';
  protected currencyId = 'divine';
  protected amountTotal: number | null = 1;
  protected itemLabel = '';
  protected note = '';
  protected dueDate = '';

  protected currLabel = currencyLabel;

  protected readonly otherMembers = computed(() => this.api.members().filter((m) => m.userId !== this.api.user()?.id));
  protected readonly capturedLoanItem = computed<GearItemData | null>(() => this.api.lastCapturedLoanItem());

  protected readonly filteredLoans = computed(() => {
    const f = this.statusFilter();
    return this.api.loans().filter((l) => {
      if (f === 'open') return l.status === 'active' || l.status === 'pending_confirm';
      if (f === 'paid') return l.status === 'paid';
      return true;
    });
  });

  protected readonly summary = computed(() => {
    const me = this.api.user()?.id;
    const loans = this.api.loans();
    const recMap = new Map<string, number>();
    const payMap = new Map<string, number>();
    let activeItems = 0;
    let paidCount = 0;
    for (const l of loans) {
      if (l.status === 'paid') {
        paidCount++;
        continue;
      }
      if (l.status !== 'active' && l.status !== 'pending_confirm') continue;
      if (l.kind === 'item') {
        activeItems++;
      } else if (l.amountTotal) {
        const rem = Math.max(0, l.amountTotal - l.amountPaid);
        const key = l.currencyId || 'divine';
        if (l.lenderId === me) recMap.set(key, (recMap.get(key) ?? 0) + rem);
        if (l.borrowerId === me) payMap.set(key, (payMap.get(key) ?? 0) + rem);
      }
    }
    const fmtMap = (m: Map<string, number>) =>
      m.size ? [...m.entries()].map(([k, v]) => `${Math.round(v * 100) / 100} ${currencyLabel(k)}`).join(' · ') : '0';
    return {
      toReceiveLabel: fmtMap(recMap),
      toPayLabel: fmtMap(payMap),
      activeItems,
      paidCount,
    };
  });

  constructor() {
    effect(() => {
      if (this.api.activeClanId()) void this.api.loadLoans();
    });
    effect(() => {
      const cap = this.capturedLoanItem();
      if (cap && !this.itemLabel) this.itemLabel = cap.name;
    });
  }

  protected canSubmit(): boolean {
    if (!this.friendId || !this.api.user()) return false;
    if (this.kind === 'currency') return (this.amountTotal ?? 0) > 0;
    return !!(this.itemLabel.trim() || this.capturedLoanItem());
  }

  protected toggleLoanCapture(): void {
    this.api.setCaptureMode(this.api.captureMode() === 'loan' ? null : 'loan');
  }

  protected async submitLoan(): Promise<void> {
    const me = this.api.user()?.id;
    if (!me || !this.canSubmit()) return;
    const lenderId = this.direction === 'lent' ? me : this.friendId;
    const borrowerId = this.direction === 'lent' ? this.friendId : me;
    const cap = this.capturedLoanItem();
    const ok = await this.api.createLoan({
      league: this.tracker.league(),
      lenderId,
      borrowerId,
      kind: this.kind,
      currencyId: this.kind === 'currency' ? this.currencyId : undefined,
      amountTotal: this.kind === 'currency' ? Number(this.amountTotal) : undefined,
      itemLabel: this.kind === 'item' ? this.itemLabel.trim() || cap?.name || 'Item' : undefined,
      itemJson: this.kind === 'item' ? cap : null,
      note: this.note,
      dueDate: this.dueDate || null,
    });
    if (ok) {
      this.note = '';
      this.itemLabel = '';
      this.dueDate = '';
      this.api.lastCapturedLoanItem.set(null);
      if (this.api.captureMode() === 'loan') this.api.setCaptureMode(null);
    }
  }

  protected isParticipant(l: ClanLoan): boolean {
    const me = this.api.user()?.id;
    return l.lenderId === me || l.borrowerId === me;
  }

  protected remaining(l: ClanLoan): number {
    return Math.max(0, Math.round(((l.amountTotal ?? 0) - l.amountPaid) * 100) / 100);
  }

  protected progressPct(l: ClanLoan): number {
    if (!l.amountTotal) return 0;
    return Math.min(100, Math.round((l.amountPaid / l.amountTotal) * 100));
  }

  protected setPayInput(loanId: string, val: string): void {
    this.payInputs.update((m) => ({ ...m, [loanId]: val }));
  }

  protected async recordPartial(l: ClanLoan): Promise<void> {
    const amt = Number(this.payInputs()[l.id]);
    if (!(amt > 0)) return;
    const ok = await this.api.addLoanPayment(l.id, amt);
    if (ok) this.setPayInput(l.id, '');
  }
}
