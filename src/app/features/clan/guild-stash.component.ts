import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { COMMON_CURRENCIES, currencyLabel } from './format-utils';
import { GearItemCardComponent } from './item-card.component';
import { SessionTrackerService } from './session-tracker.service';
import { SocialApiService } from './social-api.service';
import type { GearItemData, GuildStashItem, StashRule } from './social-models';

type StashView = 'catalog' | 'wishlist' | 'currencies' | 'logs';

@Component({
  selector: 'app-guild-stash',
  imports: [FormsModule, TPipe, IconComponent, GearItemCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!api.activeClan()) {
      <div class="panel empty">Crie ou entre em um clã primeiro para usar o Baú da Guilda Melhorado.</div>
    } @else {
      <div class="subbar">
        <div class="pills">
          <button class="pill" [class.on]="view() === 'catalog'" (click)="view.set('catalog')">
            <app-icon name="chest" [size]="15" /> Catálogo ({{ api.stashItems().length }})
          </button>
          <button class="pill" [class.on]="view() === 'wishlist'" (click)="view.set('wishlist')">
            <app-icon name="star" [size]="15" /> Wishlist ({{ openWishlistCount() }})
          </button>
          <button class="pill" [class.on]="view() === 'currencies'" (click)="view.set('currencies')">
            <app-icon name="coins" [size]="15" /> Cofre de Currencies
          </button>
          <button class="pill" [class.on]="view() === 'logs'" (click)="view.set('logs')">
            <app-icon name="scroll" [size]="15" /> Histórico ({{ api.stashLogs().length }})
          </button>
        </div>
        <button class="btn small" (click)="api.loadStash()"><app-icon name="refresh" [size]="14" /> Atualizar</button>
      </div>

      @switch (view()) {
        @case ('catalog') {
          <section class="panel add-panel">
            <div class="panel-head">
              <div>
                <h3><app-icon name="plus" [size]="17" /> Catalogar Item no Baú da Guilda</h3>
                <p class="sub">100% seguro (sem OCR/memória): ative a captura e aperte <strong>Ctrl+Alt+C</strong> no item antes de soltar na aba do baú no jogo, ou cole o texto abaixo.</p>
              </div>
              <button
                class="btn small"
                [class.capture-on]="api.captureMode() === 'stash'"
                (click)="toggleStashCapture()"
              >
                <app-icon name="spark" [size]="14" />
                {{ api.captureMode() === 'stash' ? 'Capturando p/ Baú (Ctrl+Alt+C)…' : 'Capturar item no jogo' }}
              </button>
            </div>

            <div class="add-controls">
              <input [(ngModel)]="tabName" placeholder="Aba no baú (ex.: Aba 1 - Uniques)" />
              <select [(ngModel)]="rule">
                <option value="free">🟢 Livre para pegar</option>
                <option value="leveling">🔵 Leveling / Twink (devolver depois)</option>
                <option value="loan">🟡 Empréstimo (vincula ao sistema)</option>
                <option value="project">🟣 Projeto do Clã / Reservado</option>
              </select>
              <input [(ngModel)]="itemNote" placeholder="Nota opcional (ex.: ótimo p/ Deadeye)" />
            </div>

            @if (pendingItem(); as pi) {
              <div class="preview-row">
                <app-gear-item-card [item]="pi" [compact]="true" />
                <div class="preview-actions">
                  <button class="btn primary" (click)="savePendingItem()">
                    <app-icon name="check" [size]="15" /> Salvar no Baú da Guilda
                  </button>
                  <button class="btn" (click)="clearPending()">Descartar</button>
                </div>
              </div>
            } @else {
              <div class="paste-row">
                <textarea rows="2" [(ngModel)]="pasteRaw" placeholder="Ou cole aqui o texto do item (Ctrl+C / Ctrl+Alt+C)..."></textarea>
                <button class="btn primary small" [disabled]="!pasteRaw.trim()" (click)="parsePasted()">Ler item</button>
              </div>
            }
          </section>

          <section class="panel filter-bar">
            <input [(ngModel)]="search" placeholder="Buscar por nome, base ou modificador (ex.: movement speed, fire resistance, +3)..." />
            <select [(ngModel)]="filterTab">
              <option value="all">Todas as abas</option>
              @for (t of distinctTabs(); track t) {
                <option [value]="t">{{ t }}</option>
              }
            </select>
            <select [(ngModel)]="filterRule">
              <option value="all">Todas as regras</option>
              <option value="free">Livre</option>
              <option value="leveling">Leveling</option>
              <option value="loan">Empréstimo</option>
              <option value="project">Projeto</option>
            </select>
            <select [(ngModel)]="filterStatus">
              <option value="active">Disponíveis + Reservados</option>
              <option value="available">Só Disponíveis</option>
              <option value="taken">Retirados</option>
              <option value="all">Todos</option>
            </select>
            <label class="chk">
              <input type="checkbox" [(ngModel)]="onlyMyLevel" />
              <span>Usável no meu nível (Lv {{ tracker.level() }})</span>
            </label>
          </section>

          <section class="stash-grid">
            @for (it of filteredItems(); track it.id) {
              <article class="stash-card" [class.taken]="it.status === 'taken'">
                <header class="sc-top">
                  <span class="tab-tag">{{ it.tabName }}</span>
                  <span [class]="'rule-tag rule-' + it.rule">{{ 'clan.stash.rule.' + it.rule | t }}</span>
                  <span [class]="'status-tag st-' + it.status">{{ 'clan.stash.status.' + it.status | t }}</span>
                </header>

                <app-gear-item-card [item]="it.itemJson" [compact]="true" />

                <div class="sc-meta">
                  <span>Depositado por <strong>{{ it.depositedByName }}</strong></span>
                  @if (it.note) {
                    <span class="note">“{{ it.note }}”</span>
                  }
                  @if (it.status === 'reserved' && it.reservedByName) {
                    <span class="warn-txt">Reservado por {{ it.reservedByName }}</span>
                  }
                  @if (it.status === 'taken' && it.takenByName) {
                    <span class="muted">Retirado por {{ it.takenByName }}</span>
                  }
                </div>

                <footer class="sc-actions">
                  @if (it.status === 'available') {
                    <button class="btn small" (click)="api.updateStashItem(it.id, { type: 'reserve', hours: 2 })">Reservar (2h)</button>
                    @if (it.rule === 'loan' || it.rule === 'leveling') {
                      <button class="btn small primary" (click)="api.updateStashItem(it.id, { type: 'take', createLoan: true })">
                        Pegar emprestado
                      </button>
                    } @else {
                      <button class="btn small primary-outline" (click)="api.updateStashItem(it.id, { type: 'take', createLoan: false })">
                        Peguei do Baú
                      </button>
                    }
                  } @else if (it.status === 'reserved') {
                    <button class="btn small" (click)="api.updateStashItem(it.id, { type: 'unreserve' })">Liberar</button>
                    <button class="btn small primary" (click)="api.updateStashItem(it.id, { type: 'take', createLoan: it.rule === 'loan' || it.rule === 'leveling' })">
                      Confirmar retirada
                    </button>
                  } @else {
                    <button class="btn small ok-outline" (click)="api.updateStashItem(it.id, { type: 'return' })">Devolver ao Baú</button>
                  }
                  <button class="icon-btn danger" title="Excluir" (click)="api.deleteStashItem(it.id)">
                    <app-icon name="trash" [size]="14" />
                  </button>
                </footer>
              </article>
            } @empty {
              <div class="panel empty">Nenhum item encontrado com esses filtros.</div>
            }
          </section>
        }

        @case ('wishlist') {
          <section class="panel">
            <h3><app-icon name="star" [size]="17" /> Mural de Pedidos do Clã (Wishlist)</h3>
            <p class="sub">Avise seus amigos o que você está procurando — se alguém dropar no mapa, já guarda no Baú da Guilda para você!</p>
            <div class="wish-form">
              <input [(ngModel)]="wishTitle" placeholder="Ex.: Botas 30% MS + Resistência Fogo/Raio" />
              <select [(ngModel)]="wishCategory">
                <option value="gear">Equipamento</option>
                <option value="weapon">Arma</option>
                <option value="gem">Gema</option>
                <option value="currency">Currency / Craft</option>
                <option value="map">Waystone / Tablet</option>
              </select>
              <input [(ngModel)]="wishDetails" placeholder="Detalhes opcionais (nível, base, orçamento)..." />
              <button class="btn primary small" [disabled]="wishTitle.trim().length < 2" (click)="addWish()">Publicar pedido</button>
            </div>

            <div class="wish-list">
              @for (w of api.wishlist(); track w.id) {
                <div class="wish-row" [class.done]="w.fulfilled">
                  <div class="wish-body">
                    <div class="wish-title">
                      <strong>{{ w.title }}</strong>
                      <span class="tab-tag">{{ w.category }}</span>
                    </div>
                    <div class="muted small">
                      Pedido por <strong>{{ w.userName }}</strong>
                      @if (w.details) { · {{ w.details }} }
                      @if (w.fulfilled && w.fulfilledByName) { · Atendido por <strong>{{ w.fulfilledByName }}</strong> }
                    </div>
                  </div>
                  <div class="wish-actions">
                    <button class="btn small" (click)="api.toggleWishlist(w.id, !w.fulfilled)">
                      {{ w.fulfilled ? 'Reabrir' : 'Consegui!' }}
                    </button>
                    <button class="icon-btn danger" (click)="api.deleteWishlist(w.id)">
                      <app-icon name="trash" [size]="14" />
                    </button>
                  </div>
                </div>
              } @empty {
                <p class="muted">Nenhum pedido publicado ainda.</p>
              }
            </div>
          </section>
        }

        @case ('currencies') {
          <section class="panel">
            <h3><app-icon name="coins" [size]="17" /> Cofre Coletivo de Currencies ({{ tracker.league() }})</h3>
            <p class="sub">Controle rápido das moedas guardadas no baú coletivo do clã com registro automático no histórico.</p>
            <div class="curr-grid">
              @for (c of currencyList(); track c.id) {
                <div class="curr-card">
                  <div class="curr-name">{{ c.label }}</div>
                  <div class="curr-qty">{{ c.quantity }}</div>
                  <div class="curr-btns">
                    <button class="btn small" (click)="adjustCurr(c.id, -10)">-10</button>
                    <button class="btn small" (click)="adjustCurr(c.id, -1)">-1</button>
                    <button class="btn small primary-outline" (click)="adjustCurr(c.id, 1)">+1</button>
                    <button class="btn small primary-outline" (click)="adjustCurr(c.id, 10)">+10</button>
                  </div>
                  @if (c.updatedByName) {
                    <div class="muted tiny">Último: {{ c.updatedByName }}</div>
                  }
                </div>
              }
            </div>
          </section>
        }

        @case ('logs') {
          <section class="panel">
            <h3><app-icon name="scroll" [size]="17" /> Histórico de Movimentação do Baú</h3>
            <div class="log-list">
              @for (l of api.stashLogs(); track l.id) {
                <div class="log-row">
                  <span class="log-act">{{ actionLabel(l.action) }}</span>
                  <strong>{{ l.userName }}</strong>
                  <span>{{ l.itemLabel }}</span>
                  @if (l.detail) {
                    <span class="muted">({{ l.detail }})</span>
                  }
                  <span class="muted tiny ml-auto">{{ formatDate(l.createdAt) }}</span>
                </div>
              } @empty {
                <p class="muted">Nenhuma movimentação registrada ainda.</p>
              }
            </div>
          </section>
        }
      }
    }
  `,
  styles: `
    .subbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .pills { display: flex; gap: 8px; flex-wrap: wrap; }
    .pill { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--panel); color: var(--text-2); cursor: pointer; font-size: var(--fs-sm); }
    .pill.on { background: rgba(201, 138, 82, 0.22); border-color: var(--copper); color: var(--title); font-weight: 600; }
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 16px 18px; margin-bottom: 14px; }
    .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
    h3 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0 0 4px; }
    .sub { color: var(--muted); font-size: var(--fs-xs); margin: 0; }
    .add-controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; margin-bottom: 10px; }
    .paste-row { display: flex; gap: 8px; align-items: flex-start; }
    .paste-row textarea { flex: 1; font-size: var(--fs-xs); }
    .preview-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: center; }
    .preview-actions { display: flex; flex-direction: column; gap: 8px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .filter-bar input[type='text'], .filter-bar input:not([type]) { flex: 1; min-width: 240px; }
    .chk { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-xs); color: var(--text-2); cursor: pointer; }
    .stash-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
    .stash-card { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 9px; }
    .stash-card.taken { opacity: 0.72; }
    .sc-top { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .tab-tag { font-size: 0.72rem; padding: 2px 7px; border-radius: 5px; background: var(--bg-2); color: var(--text-2); border: 1px solid var(--line); }
    .rule-tag, .status-tag { font-size: 0.72rem; padding: 2px 7px; border-radius: 5px; font-weight: 600; }
    .rule-free { background: rgba(127, 209, 139, 0.16); color: var(--ok); }
    .rule-leveling { background: rgba(156, 192, 240, 0.16); color: var(--blue); }
    .rule-loan { background: rgba(240, 160, 75, 0.18); color: var(--warn); }
    .rule-project { background: rgba(196, 146, 255, 0.18); color: #d5b2ff; }
    .st-available { margin-left: auto; color: var(--ok); }
    .st-reserved { margin-left: auto; color: var(--warn); }
    .st-taken { margin-left: auto; color: var(--muted); }
    .sc-meta { display: flex; flex-direction: column; gap: 3px; font-size: var(--fs-xs); color: var(--text-2); }
    .note { color: var(--copper-2); font-style: italic; }
    .warn-txt { color: var(--warn); }
    .sc-actions { display: flex; gap: 6px; align-items: center; margin-top: auto; flex-wrap: wrap; }
    .wish-form { display: grid; grid-template-columns: 2fr 1fr 2fr auto; gap: 8px; margin: 12px 0 16px; }
    .wish-list { display: flex; flex-direction: column; gap: 8px; }
    .wish-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 9px; background: var(--bg-2); border: 1px solid var(--line); }
    .wish-row.done { opacity: 0.6; text-decoration: line-through; }
    .wish-title { display: flex; align-items: center; gap: 8px; color: var(--title); }
    .wish-actions { display: flex; gap: 6px; align-items: center; }
    .curr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 12px; margin-top: 12px; }
    .curr-card { background: var(--bg-2); border: 1px solid var(--line-2); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .curr-name { font-size: var(--fs-sm); color: var(--copper-2); font-weight: 600; }
    .curr-qty { font-family: var(--font-title); font-size: var(--fs-2xl); color: var(--title); }
    .curr-btns { display: flex; gap: 5px; }
    .log-list { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
    .log-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 8px; background: var(--bg-2); font-size: var(--fs-xs); flex-wrap: wrap; }
    .log-act { padding: 2px 7px; border-radius: 5px; background: rgba(201, 138, 82, 0.16); color: var(--copper-2); font-weight: 600; }
    .ml-auto { margin-left: auto; }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); cursor: pointer; font-size: var(--fs-sm); }
    .btn.small { padding: 5px 10px; font-size: var(--fs-xs); }
    .btn.primary { background: linear-gradient(180deg, #d08c51, #a86430); border-color: #df9f64; color: #18130f; font-weight: 700; }
    .btn.primary-outline { border-color: var(--copper-dim); color: var(--copper-2); }
    .btn.ok-outline { border-color: rgba(127, 209, 139, 0.5); color: var(--ok); }
    .btn.capture-on { background: rgba(127, 209, 139, 0.2); border-color: var(--ok); color: var(--ok); }
    .icon-btn { margin-left: auto; border: none; background: transparent; color: var(--muted); cursor: pointer; padding: 4px; }
    .icon-btn.danger:hover { color: var(--danger); }
    .muted { color: var(--muted); }
    .small { font-size: var(--fs-xs); }
    .tiny { font-size: 0.72rem; }
    .empty { text-align: center; color: var(--muted); padding: 28px; }
  `,
})
export class GuildStashComponent {
  protected api = inject(SocialApiService);
  protected tracker = inject(SessionTrackerService);

  protected readonly view = signal<StashView>('catalog');
  protected readonly localPending = signal<GearItemData | null>(null);
  protected readonly pendingItem = computed(() => this.localPending() ?? this.api.lastCapturedStashItem());

  protected tabName = 'Aba 1 - Geral';
  protected rule: StashRule = 'free';
  protected itemNote = '';
  protected pasteRaw = '';

  protected search = '';
  protected filterTab = 'all';
  protected filterRule = 'all';
  protected filterStatus = 'active';
  protected onlyMyLevel = false;

  protected wishTitle = '';
  protected wishCategory = 'gear';
  protected wishDetails = '';

  protected readonly openWishlistCount = computed(() => this.api.wishlist().filter((w) => !w.fulfilled).length);

  protected readonly distinctTabs = computed(() => [...new Set(this.api.stashItems().map((i) => i.tabName))].sort());

  protected readonly filteredItems = computed<GuildStashItem[]>(() => {
    const q = this.search.trim().toLowerCase();
    const myLvl = this.tracker.level();
    return this.api.stashItems().filter((it) => {
      if (this.filterTab !== 'all' && it.tabName !== this.filterTab) return false;
      if (this.filterRule !== 'all' && it.rule !== this.filterRule) return false;
      if (this.filterStatus === 'active' && it.status === 'taken') return false;
      if (this.filterStatus === 'available' && it.status !== 'available') return false;
      if (this.filterStatus === 'taken' && it.status !== 'taken') return false;
      if (this.onlyMyLevel && it.levelReq && it.levelReq > myLvl) return false;
      if (q && !it.searchText.includes(q)) return false;
      return true;
    });
  });

  protected readonly currencyList = computed(() => {
    const map = new Map(this.api.currencies().map((c) => [c.currencyId, c]));
    return COMMON_CURRENCIES.map((c) => ({
      id: c.id,
      label: currencyLabel(c.id),
      quantity: map.get(c.id)?.quantity ?? 0,
      updatedByName: map.get(c.id)?.updatedByName ?? '',
    }));
  });

  constructor() {
    effect(() => {
      if (this.api.activeClanId()) void this.api.loadStash();
    });
  }

  protected toggleStashCapture(): void {
    this.api.setCaptureMode(this.api.captureMode() === 'stash' ? null : 'stash');
  }

  protected async parsePasted(): Promise<void> {
    const item = await this.tracker.parseRawItem(this.pasteRaw);
    if (!item) {
      this.api.error.set('Texto não reconhecido como item de PoE 2.');
      return;
    }
    this.localPending.set(item);
    this.pasteRaw = '';
  }

  protected clearPending(): void {
    this.localPending.set(null);
    this.api.lastCapturedStashItem.set(null);
  }

  protected async savePendingItem(): Promise<void> {
    const item = this.pendingItem();
    if (!item) return;
    const ok = await this.api.addStashItem({
      league: this.tracker.league(),
      tabName: this.tabName,
      rule: this.rule,
      note: this.itemNote,
      item,
    });
    if (ok) {
      this.clearPending();
      this.itemNote = '';
    }
  }

  protected async addWish(): Promise<void> {
    const ok = await this.api.addWishlist(this.wishTitle, this.wishCategory, this.wishDetails, this.tracker.league());
    if (ok) {
      this.wishTitle = '';
      this.wishDetails = '';
    }
  }

  protected adjustCurr(currencyId: string, delta: number): void {
    void this.api.adjustCurrency(this.tracker.league(), currencyId, delta);
  }

  protected actionLabel(act: string): string {
    const m: Record<string, string> = {
      deposit: 'Depósito',
      reserve: 'Reserva',
      unreserve: 'Liberado',
      take: 'Retirada',
      return: 'Devolução',
      remove: 'Removido',
      currency_in: 'Cofre +',
      currency_out: 'Cofre -',
    };
    return m[act] || act;
  }

  protected formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  }
}
