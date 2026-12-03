import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../../core/bridge';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from './format-utils';
import { GEAR_SLOTS } from './gear-capture';
import { GearItemCardComponent } from './item-card.component';
import { SessionTrackerService } from './session-tracker.service';
import { SocialApiService } from './social-api.service';
import type { MemberStatsView } from './social-models';

@Component({
  selector: 'app-clan-members',
  imports: [FormsModule, TPipe, IconComponent, GearItemCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!api.activeClan()) {
      <div class="grid-2">
        <section class="panel">
          <h3><app-icon name="users" [size]="18" /> {{ 'clan.create.title' | t }}</h3>
          <p class="sub">Crie o espaço do seu clã e receba um <strong>código de 4 caracteres</strong> para enviar aos amigos.</p>
          <div class="form">
            <label>
              <span>{{ 'clan.create.name' | t }}</span>
              <input [(ngModel)]="newName" placeholder="Ex.: Exilados BR" maxlength="48" />
            </label>
            <div class="row-2">
              <label>
                <span>{{ 'clan.create.tag' | t }}</span>
                <input [(ngModel)]="newTag" placeholder="EXBR" maxlength="8" />
              </label>
              <label>
                <span>{{ 'clan.create.guildTag' | t }}</span>
                <input [(ngModel)]="newGuildTag" [placeholder]="tracker.guildTag() || 'Tag no PoE 2'" maxlength="12" />
              </label>
            </div>
            <label>
              <span>{{ 'clan.create.guildName' | t }}</span>
              <input [(ngModel)]="newGuildName" placeholder="Opcional: nome da sua guilda no jogo" maxlength="64" />
            </label>
            <button class="btn primary" [disabled]="api.busy() || newName.trim().length < 2 || !newTag.trim()" (click)="createClan()">
              <app-icon name="plus" [size]="16" /> {{ 'clan.create.btn' | t }}
            </button>
          </div>
        </section>

        <section class="panel">
          <h3><app-icon name="key" [size]="18" /> {{ 'clan.join.title' | t }}</h3>
          <p class="sub">Recebeu um código de 4 letras/números de um amigo? Digite abaixo para entrar no clã imediatamente.</p>
          <div class="form">
            <label>
              <span>Código de Convite (4 caracteres)</span>
              <input class="code-input" [(ngModel)]="joinCode" [placeholder]="'clan.join.placeholder' | t" maxlength="4" (keyup.enter)="joinClan()" />
            </label>
            <button class="btn primary" [disabled]="api.busy() || joinCode.trim().length < 4" (click)="joinClan()">
              <app-icon name="arrowRight" [size]="16" /> {{ 'clan.join.btn' | t }}
            </button>
          </div>
        </section>
      </div>
    } @else {
      @if (api.activeClan(); as clan) {
        <section class="clan-hero">
          <div>
            <div class="clan-title">
              <span class="tag">[{{ clan.tag }}]</span>
              <h2>{{ clan.name }}</h2>
              @if (clan.gggGuildName || clan.gggGuildTag) {
                <span class="guild-pill" title="Referência à Guilda do PoE 2 (100% passivo)">
                  Guilda PoE 2: {{ clan.gggGuildTag ? '[' + clan.gggGuildTag + '] ' : '' }}{{ clan.gggGuildName }}
                </span>
              }
            </div>
            <p class="muted">{{ api.members().length }} membros · Seus dados sincronizam automaticamente pelo Client.txt (zero leitura de memória).</p>
          </div>
          <div class="hero-actions">
            <button class="btn" (click)="showJoinOrCreate.set(!showJoinOrCreate())">
              <app-icon name="plus" [size]="15" /> Outro Clã
            </button>
            <button class="btn" (click)="api.loadClanDetail()">
              <app-icon name="refresh" [size]="15" /> Atualizar
            </button>
            <button class="btn danger-outline" (click)="leaveClan(clan.id)">
              <app-icon name="logout" [size]="15" /> {{ 'clan.leave' | t }}
            </button>
          </div>
        </section>

        @if (showJoinOrCreate()) {
          <div class="grid-2 compact-box">
            <div class="panel">
              <h4>Entrar em outro Clã</h4>
              <div class="inline-row">
                <input class="code-input small" [(ngModel)]="joinCode" placeholder="K7M9" maxlength="4" />
                <button class="btn primary" [disabled]="joinCode.trim().length < 4" (click)="joinClan()">Entrar</button>
              </div>
            </div>
            <div class="panel">
              <h4>Criar novo Clã</h4>
              <div class="inline-row">
                <input [(ngModel)]="newName" placeholder="Nome" />
                <input [(ngModel)]="newTag" placeholder="TAG" style="max-width:90px" maxlength="8" />
                <button class="btn primary" [disabled]="newName.trim().length < 2 || !newTag.trim()" (click)="createClan()">Criar</button>
              </div>
            </div>
          </div>
        }

        <section class="panel invites-bar">
          <div class="inv-head">
            <h3><app-icon name="key" [size]="17" /> {{ 'clan.invites.title' | t }}</h3>
            <button class="btn small" (click)="api.createInvite()">
              <app-icon name="plus" [size]="14" /> {{ 'clan.invites.new' | t }}
            </button>
          </div>
          <div class="invite-list">
            @for (inv of api.invites(); track inv.code) {
              <div class="inv-chip">
                <strong class="code-badge">{{ inv.code }}</strong>
                <span class="muted">{{ inv.usesCount }} usos</span>
                <button class="icon-btn" (click)="copy(inv.code, 'code-' + inv.code)" [title]="'clan.copyCode' | t">
                  <app-icon [name]="copiedId() === 'code-' + inv.code ? 'check' : 'copy'" [size]="14" />
                </button>
                <button class="icon-btn" (click)="copy(api.buildShareLink(inv.code), 'link-' + inv.code)" [title]="'clan.copyLink' | t">
                  <app-icon [name]="copiedId() === 'link-' + inv.code ? 'check' : 'link'" [size]="14" />
                </button>
                @if (clan.role === 'owner' || clan.role === 'officer') {
                  <button class="icon-btn danger" (click)="api.revokeInvite(inv.code)" [title]="'clan.invites.revoke' | t">
                    <app-icon name="trash" [size]="14" />
                  </button>
                }
              </div>
            }
          </div>
        </section>

        <section class="members-grid">
          @for (m of api.members(); track m.userId) {
            <article class="member-card" [class.me]="m.userId === api.user()?.id">
              <header class="m-head">
                <div>
                  <div class="m-name">
                    <strong>{{ m.displayName }}</strong>
                    @if (m.role === 'owner') {
                      <span class="role-badge">Líder</span>
                    }
                  </div>
                  <div class="muted small">
                    @if (m.character) {
                      {{ m.character.name }} · {{ m.character.className || 'Exile' }} Lv {{ m.character.level }} · {{ m.character.league }}
                    } @else {
                      Aguardando primeira sincronização
                    }
                  </div>
                </div>
                <span class="code-mini" title="Código pessoal">{{ m.shareCode }}</span>
              </header>

              <div class="stats-grid">
                <div class="stat"><span>Máx. Gold</span><strong>{{ fmtGold(m.metrics.maxGold) }}</strong></div>
                <div class="stat"><span>Tempo Total</span><strong>{{ fmtDur(m.metrics.playedSecsTotal) }}</strong></div>
                <div class="stat"><span>Últ. Sessão</span><strong>{{ fmtDur(m.metrics.lastSessionSecs) }}</strong></div>
                <div class="stat"><span>Mapas</span><strong>{{ m.metrics.mapsDone }}</strong></div>
                <div class="stat"><span>Mortes</span><strong class="danger-txt">{{ m.metrics.deathsTotal }}</strong></div>
                <div class="stat"><span>DPS Arma</span><strong class="copper-txt">{{ m.metrics.weaponDps || '—' }}</strong></div>
              </div>

              @if (m.gear?.slots?.['mainHand']; as wep) {
                <div class="wep-preview">
                  <app-icon name="sword" [size]="14" />
                  <span class="wep-name">{{ wep.name }}</span>
                  @if (wep.dps) {
                    <span class="wep-dps">{{ wep.dps.total }} DPS</span>
                  }
                </div>
              }

              <footer class="m-actions">
                <button class="btn small" (click)="inspecting.set(m)">
                  <app-icon name="shield" [size]="14" /> Ver Gear ({{ m.gear?.summary?.totalSlotsFilled ?? 0 }})
                </button>
                <button class="btn small primary-outline" (click)="compareMember.emit(m.userId)">
                  <app-icon name="scale" [size]="14" /> Comparar
                </button>
              </footer>
            </article>
          }
        </section>
      }
    }

    @if (inspecting(); as target) {
      <div class="modal-backdrop" (click)="inspecting.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <header class="modal-head">
            <div>
              <h3>Gear & Análise — {{ target.displayName }}</h3>
              <p class="muted small">
                @if (target.character) {
                  {{ target.character.name }} ({{ target.character.className }} Lv {{ target.character.level }}) · {{ target.character.league }}
                }
              </p>
            </div>
            <button class="icon-btn" (click)="inspecting.set(null)"><app-icon name="close" [size]="18" /></button>
          </header>
          <div class="modal-stats">
            <div><span>Máx. Gold</span><strong>{{ fmtGold(target.metrics.maxGold) }}</strong></div>
            <div><span>Tempo Total</span><strong>{{ fmtDur(target.metrics.playedSecsTotal) }}</strong></div>
            <div><span>Média Sessão</span><strong>{{ fmtDur(target.metrics.avgSessionSecs) }}</strong></div>
            <div><span>Mapas</span><strong>{{ target.metrics.mapsDone }}</strong></div>
            <div><span>Mortes</span><strong>{{ target.metrics.deathsTotal }}</strong></div>
            <div><span>DPS Arma</span><strong>{{ target.metrics.weaponDps || '—' }}</strong></div>
          </div>
          <div class="gear-modal-grid">
            @for (slot of slots; track slot.id) {
              @if (target.gear?.slots?.[slot.id]; as it) {
                <div class="slot-wrap">
                  <div class="slot-label">{{ slot.i18nKey | t }}</div>
                  <app-gear-item-card [item]="it" />
                </div>
              }
            }
            @if (!target.gear || target.gear.summary.totalSlotsFilled === 0) {
              <p class="muted">Este amigo ainda não capturou peças de gear.</p>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px; }
    .compact-box { margin-bottom: 18px; }
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 18px 20px; }
    h3, h4 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0 0 8px; }
    .sub { color: var(--muted); font-size: var(--fs-sm); margin: 0 0 14px; line-height: 1.45; }
    .form { display: flex; flex-direction: column; gap: 12px; }
    .form label { display: flex; flex-direction: column; gap: 5px; font-size: var(--fs-sm); color: var(--text-2); }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .inline-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .code-input { font-family: var(--font-title); font-size: var(--fs-xl); letter-spacing: 0.25em; text-transform: uppercase; text-align: center; max-width: 190px; color: var(--ember); }
    .code-input.small { font-size: var(--fs-md); max-width: 110px; padding: 7px 10px; }
    .clan-hero { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
    .clan-title { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .clan-title h2 { font-family: var(--font-title); color: var(--title); font-size: var(--fs-xl); }
    .tag { padding: 3px 9px; border-radius: 6px; background: rgba(201, 138, 82, 0.2); border: 1px solid var(--copper-dim); color: var(--copper-2); font-family: var(--font-title); font-weight: 700; }
    .guild-pill { padding: 3px 9px; border-radius: 99px; background: rgba(127, 209, 139, 0.12); border: 1px solid rgba(127, 209, 139, 0.35); color: var(--ok); font-size: var(--fs-xs); }
    .hero-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .invites-bar { margin-bottom: 18px; }
    .inv-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .invite-list { display: flex; flex-wrap: wrap; gap: 10px; }
    .inv-chip { display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 8px; background: var(--bg-2); border: 1px solid var(--line-2); }
    .code-badge { font-family: var(--font-title); letter-spacing: 0.2em; color: var(--ember); font-size: var(--fs-md); }
    .members-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px; }
    .member-card { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 15px; display: flex; flex-direction: column; gap: 12px; }
    .member-card.me { border-color: var(--copper-dim); box-shadow: inset 0 0 0 1px rgba(201, 138, 82, 0.18); }
    .m-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .m-name { display: flex; align-items: center; gap: 8px; font-size: var(--fs-md); color: var(--title); }
    .role-badge { font-size: 0.72rem; padding: 2px 6px; border-radius: 5px; background: rgba(201, 138, 82, 0.2); color: var(--copper-2); text-transform: uppercase; }
    .code-mini { font-family: var(--font-title); font-size: var(--fs-xs); letter-spacing: 0.14em; padding: 2px 7px; border-radius: 6px; background: var(--bg-2); color: var(--muted); border: 1px solid var(--line); }
    .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .stat { background: var(--bg-2); border-radius: 8px; padding: 7px 9px; display: flex; flex-direction: column; gap: 2px; }
    .stat span { font-size: 0.75rem; color: var(--muted); }
    .stat strong { font-size: var(--fs-sm); color: var(--text); font-variant-numeric: tabular-nums; }
    .danger-txt { color: var(--danger) !important; }
    .copper-txt { color: var(--copper-2) !important; }
    .wep-preview { display: flex; align-items: center; gap: 7px; padding: 6px 10px; border-radius: 7px; background: rgba(201, 138, 82, 0.09); border: 1px solid rgba(201, 138, 82, 0.22); font-size: var(--fs-xs); }
    .wep-name { color: var(--title); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .wep-dps { color: var(--ember); font-weight: 700; white-space: nowrap; }
    .m-actions { display: flex; gap: 8px; margin-top: auto; }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); cursor: pointer; font-size: var(--fs-sm); }
    .btn:hover:not(:disabled) { border-color: var(--copper-dim); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn.primary { background: linear-gradient(180deg, #d08c51, #a86430); border-color: #df9f64; color: #18130f; font-weight: 700; }
    .btn.primary-outline { border-color: var(--copper-dim); color: var(--copper-2); }
    .btn.danger-outline { border-color: rgba(236, 106, 90, 0.4); color: var(--danger); }
    .btn.small { padding: 6px 10px; font-size: var(--fs-xs); }
    .icon-btn { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--text-2); cursor: pointer; }
    .icon-btn:hover { background: rgba(255,255,255,0.08); color: var(--text); }
    .icon-btn.danger:hover { color: var(--danger); }
    .muted { color: var(--muted); }
    .small { font-size: var(--fs-xs); }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.72); display: grid; place-items: center; z-index: 50; padding: 24px; }
    .modal { width: min(980px, 100%); max-height: 88vh; overflow-y: auto; background: var(--bg); border: 1px solid var(--copper-dim); border-radius: 14px; padding: 22px; box-shadow: var(--shadow); }
    .modal-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }
    .modal-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 18px; }
    .modal-stats > div { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; }
    .modal-stats span { font-size: 0.75rem; color: var(--muted); }
    .modal-stats strong { font-size: var(--fs-md); color: var(--title); }
    .gear-modal-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
    .slot-label { font-size: 0.75rem; color: var(--copper-2); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
  `,
})
export class ClanMembersComponent {
  protected api = inject(SocialApiService);
  protected tracker = inject(SessionTrackerService);
  readonly compareMember = output<string>();

  protected readonly slots = GEAR_SLOTS;
  protected readonly inspecting = signal<MemberStatsView | null>(null);
  protected readonly copiedId = signal<string | null>(null);
  protected readonly showJoinOrCreate = signal(false);

  protected newName = '';
  protected newTag = '';
  protected newGuildName = '';
  protected newGuildTag = '';
  protected joinCode = '';

  protected fmtDur = formatDuration;
  protected fmtGold = formatGold;

  protected async createClan(): Promise<void> {
    const ok = await this.api.createClan({
      name: this.newName,
      tag: this.newTag,
      gggGuildName: this.newGuildName,
      gggGuildTag: this.newGuildTag || this.tracker.guildTag(),
    });
    if (ok) {
      this.newName = '';
      this.newTag = '';
      this.newGuildName = '';
      this.newGuildTag = '';
      this.showJoinOrCreate.set(false);
    }
  }

  protected async joinClan(): Promise<void> {
    const ok = await this.api.joinClan(this.joinCode);
    if (ok) {
      this.joinCode = '';
      this.showJoinOrCreate.set(false);
    }
  }

  protected async leaveClan(id: string): Promise<void> {
    if (!confirm('Deseja realmente sair deste clã?')) return;
    await this.api.leaveClan(id);
  }

  protected async copy(text: string, id: string): Promise<void> {
    await bridge.clipboard.write(text);
    this.copiedId.set(id);
    setTimeout(() => {
      if (this.copiedId() === id) this.copiedId.set(null);
    }, 1800);
  }
}
