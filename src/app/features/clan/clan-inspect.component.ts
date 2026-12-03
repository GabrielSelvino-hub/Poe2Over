import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from './format-utils';
import { GEAR_SLOTS } from './gear-capture';
import { GearItemCardComponent } from './item-card.component';
import { SocialApiService } from './social-api.service';

@Component({
  selector: 'app-clan-inspect',
  imports: [FormsModule, TPipe, IconComponent, GearItemCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel search-box">
      <h3><app-icon name="search" [size]="18" /> Abrir Código de 4 caracteres (Perfil ou Convite de Clã)</h3>
      <p class="sub">Cole o código de 4 letras/números enviado por um amigo para ver o gear/estatísticas dele ou entrar no clã dele.</p>
      <div class="row">
        <input class="code-input" [(ngModel)]="code" maxlength="4" placeholder="A4X2" (keyup.enter)="lookup()" />
        <button class="btn primary" [disabled]="code.trim().length < 4" (click)="lookup()">Buscar Código</button>
      </div>
    </section>

    @if (api.inspectedCode(); as res) {
      @if (res.kind === 'clan' && res.clan) {
        <section class="panel clan-invite-card">
          <div class="inv-info">
            <span class="tag">[{{ res.clan.tag }}]</span>
            <div>
              <h2>{{ res.clan.name }}</h2>
              <p class="muted">{{ res.clan.memberCount }} membros no clã · Código {{ res.code }}</p>
            </div>
          </div>
          <button class="btn primary" (click)="join(res.code)">
            <app-icon name="users" [size]="16" /> Entrar neste Clã agora
          </button>
        </section>
      } @else if (res.kind === 'profile' && res.profile; as p) {
        <section class="panel profile-view">
          <header class="pv-head">
            <div>
              <h2>{{ p.displayName }}</h2>
              <p class="muted">
                @if (p.character) {
                  {{ p.character.name }} · {{ p.character.className }} Lv {{ p.character.level }} · {{ p.character.league }}
                } @else {
                  Sem personagem sincronizado ainda
                }
              </p>
            </div>
            <button class="btn primary-outline" (click)="compareProfile.emit(p.userId)">
              <app-icon name="scale" [size]="15" /> Comparar comigo
            </button>
          </header>

          <div class="kpi-strip">
            <div class="kpi"><span>Máximo Gold</span><strong>{{ fmtGold(p.metrics.maxGold) }}</strong></div>
            <div class="kpi"><span>Tempo Total</span><strong>{{ fmtDur(p.metrics.playedSecsTotal) }}</strong></div>
            <div class="kpi"><span>Média Sessão</span><strong>{{ fmtDur(p.metrics.avgSessionSecs) }}</strong></div>
            <div class="kpi"><span>Mapas Feitos</span><strong>{{ p.metrics.mapsDone }}</strong></div>
            <div class="kpi"><span>Mortes</span><strong class="danger">{{ p.metrics.deathsTotal }}</strong></div>
            <div class="kpi"><span>DPS Arma</span><strong class="copper">{{ p.metrics.weaponDps || '—' }}</strong></div>
          </div>

          <div class="gear-grid">
            @for (s of slots; track s.id) {
              @if (p.gear?.slots?.[s.id]; as it) {
                <div>
                  <div class="slot-label">{{ s.i18nKey | t }}</div>
                  <app-gear-item-card [item]="it" />
                </div>
              }
            }
            @if (!p.gear || p.gear.summary.totalSlotsFilled === 0) {
              <p class="muted">Nenhum equipamento capturado ainda.</p>
            }
          </div>
        </section>
      }
    }
  `,
  styles: `
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; }
    h3 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0 0 6px; }
    h2 { font-family: var(--font-title); color: var(--title); margin: 0; }
    .sub { color: var(--muted); font-size: var(--fs-sm); margin: 0 0 12px; }
    .row { display: flex; gap: 10px; align-items: center; }
    .code-input { font-family: var(--font-title); font-size: var(--fs-xl); letter-spacing: 0.25em; text-transform: uppercase; text-align: center; max-width: 170px; color: var(--ember); }
    .clan-invite-card { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
    .inv-info { display: flex; align-items: center; gap: 12px; }
    .tag { padding: 5px 11px; border-radius: 8px; background: rgba(201, 138, 82, 0.2); border: 1px solid var(--copper-dim); color: var(--copper-2); font-family: var(--font-title); font-weight: 700; font-size: var(--fs-lg); }
    .pv-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 10px; }
    .kpi-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .kpi { background: var(--bg-2); border: 1px solid var(--line); border-radius: 9px; padding: 9px 11px; display: flex; flex-direction: column; }
    .kpi span { font-size: 0.74rem; color: var(--muted); }
    .kpi strong { font-size: var(--fs-md); color: var(--title); }
    .kpi strong.danger { color: var(--danger); }
    .kpi strong.copper { color: var(--copper-2); }
    .gear-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 12px; }
    .slot-label { font-size: 0.74rem; color: var(--copper-2); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); cursor: pointer; font-size: var(--fs-sm); }
    .btn.primary { background: linear-gradient(180deg, #d08c51, #a86430); border-color: #df9f64; color: #18130f; font-weight: 700; }
    .btn.primary-outline { border-color: var(--copper-dim); color: var(--copper-2); }
    .muted { color: var(--muted); }
  `,
})
export class ClanInspectComponent {
  protected api = inject(SocialApiService);
  readonly initialCode = input<string | null>(null);
  readonly compareProfile = output<string>();
  readonly joinedClan = output<void>();

  protected readonly slots = GEAR_SLOTS;
  protected code = '';
  protected fmtDur = formatDuration;
  protected fmtGold = formatGold;

  constructor() {
    effect(() => {
      const c = this.initialCode();
      if (c && c !== this.code) {
        this.code = c;
        void this.api.lookupCode(c);
      }
    });
  }

  protected async lookup(): Promise<void> {
    await this.api.lookupCode(this.code);
  }

  protected async join(c: string): Promise<void> {
    const ok = await this.api.joinClan(c);
    if (ok) this.joinedClan.emit();
  }
}
