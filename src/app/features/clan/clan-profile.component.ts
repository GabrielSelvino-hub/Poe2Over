import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../../core/bridge';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from './format-utils';
import { GEAR_SLOTS } from './gear-capture';
import { GearPaperdollComponent } from './gear-paperdoll.component';
import { SessionTrackerService } from './session-tracker.service';
import { CurrencyWealthService } from './currency-wealth.service';
import { SocialApiService } from './social-api.service';

@Component({
  selector: 'app-clan-profile',
  imports: [FormsModule, TPipe, IconComponent, GearPaperdollComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (api.user(); as u) {
      <section class="panel gear-section">
        <div class="gear-layout">
          <app-gear-paperdoll [slots]="tracker.gearSlots()" [editable]="true" [(weaponSet)]="tracker.weaponSet" (remove)="tracker.removeGearSlot($event)" />
          <div class="gear-side">
            <h3><app-icon name="swords" [size]="18" /> Meu Gear & Armas ({{ tracker.gearSnapshot().summary.totalSlotsFilled }}/{{ slots.length }})</h3>
            <p class="sub">Ative a captura e aperte <strong>Ctrl+Alt+C</strong> (ou sua Omnikey) com o mouse sobre cada peça equipada no PoE 2. O app só lê o texto que o próprio jogo copia nessa hora: não lê memória nem tela, e é uma ação por tecla. Armas vão para o conjunto (I ou II) que estiver aberto ao lado.</p>
            <button class="btn capture-btn" [class.capture-on]="api.captureMode() === 'gear'" (click)="toggleCapture()">
              <app-icon name="spark" [size]="15" />
              {{ (api.captureMode() === 'gear' ? 'clan.gear.captureOn' : 'clan.gear.captureOff') | t }}
            </button>
            <div class="paste-box">
              <textarea rows="4" [(ngModel)]="pasteText" [placeholder]="'clan.gear.pastePlaceholder' | t"></textarea>
              <div class="paste-actions">
                <select [(ngModel)]="pasteSlot">
                  <option value="">Slot automático</option>
                  @for (s of slots; track s.id) {
                    <option [value]="s.id">{{ s.i18nKey | t }}</option>
                  }
                </select>
                <button class="btn primary small" [disabled]="!pasteText.trim()" (click)="pasteItem()">
                  <app-icon name="plus" [size]="14" /> {{ 'clan.gear.pasteBtn' | t }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="top-grid">
        <section class="panel">
          <div class="panel-head">
            <h3><app-icon name="key" [size]="17" /> Seu Código Pessoal (4 caracteres)</h3>
            <button class="btn small" (click)="api.syncNow()" [disabled]="api.busy()">
              <app-icon name="refresh" [size]="14" /> {{ (api.busy() ? 'clan.syncing' : 'clan.sync') | t }}
            </button>
          </div>
          <p class="sub">Envie seu código ou link direto para qualquer amigo abrir no <strong>Olho O Poe Aee!</strong> e ver seu gear e estatísticas.</p>
          <div class="share-row">
            <span class="big-code">{{ u.shareCode }}</span>
            <button class="btn small" (click)="copy(u.shareCode, 'code')">
              <app-icon [name]="copied() === 'code' ? 'check' : 'copy'" [size]="14" /> {{ (copied() === 'code' ? 'clan.copied' : 'clan.copyCode') | t }}
            </button>
            <button class="btn small primary-outline" (click)="copy(api.buildShareLink(u.shareCode), 'link')">
              <app-icon [name]="copied() === 'link' ? 'check' : 'link'" [size]="14" /> {{ (copied() === 'link' ? 'clan.copied' : 'clan.copyLink') | t }}
            </button>
            <button class="btn small" (click)="api.updateProfile({ regenerateShareCode: true })">Trocar código</button>
          </div>
          <label class="toggle-line">
            <input type="checkbox" [ngModel]="u.shareEnabled" (ngModelChange)="api.updateProfile({ shareEnabled: $event })" />
            <span>Permitir que amigos com este código vejam meu perfil e gear</span>
          </label>
        </section>

        <section class="panel">
          <h3><app-icon name="coins" [size]="17" /> Moedas & Personagem</h3>
          <div class="gold-row">
            <div class="cur-inputs">
              <label><span>Divinos</span><input type="number" min="0" [(ngModel)]="curDivine" [placeholder]="tracker.currency().divine.toString()" /></label>
              <label><span>Exaltados</span><input type="number" min="0" [(ngModel)]="curExalted" [placeholder]="tracker.currency().exalted.toString()" /></label>
              <label><span>Caos</span><input type="number" min="0" [(ngModel)]="curChaos" [placeholder]="tracker.currency().chaos.toString()" /></label>
              <button class="btn primary small" (click)="saveCurrency()">Salvar</button>
            </div>
            <div class="gold-record" [title]="wealth.parts(tracker.currency())">
              <span>Patrimônio</span>
              <strong>{{ wealth.format(tracker.currency()) }}</strong>
            </div>
          </div>
          <p class="sub">Quantos Divinos, Exaltados e Caos você tem. O total é convertido com os preços da aba Economia e aparece para o clã.</p>

          <div class="char-edit">
            <input [(ngModel)]="charName" [placeholder]="tracker.character()" />
            <input [(ngModel)]="charClass" [placeholder]="tracker.className() || 'Classe'" />
            <input type="number" min="1" max="100" [(ngModel)]="charLevel" style="max-width:74px" [placeholder]="tracker.level().toString()" />
            <input [(ngModel)]="charLeague" [placeholder]="tracker.league()" />
            <button class="btn small" (click)="saveChar()">Atualizar</button>
          </div>
          <p class="tip">Dica: use <code>/played</code> e <code>/deaths</code> no chat do PoE 2 (ou pela aba Macros) — o app lê a resposta do <code>Client.txt</code> automaticamente!</p>
        </section>
      </div>

      <section class="kpi-strip">
        <div class="kpi"><span>Tempo Total</span><strong>{{ fmtDur(tracker.totalPlayedSecs()) }}</strong></div>
        <div class="kpi"><span>Sessão Atual</span><strong>{{ fmtDur(tracker.activeSession()?.activeSecs ?? 0) }}</strong></div>
        <div class="kpi"><span>Média Sessão</span><strong>{{ fmtDur(tracker.avgSessionSecs()) }}</strong></div>
        <div class="kpi"><span>Maior Sessão</span><strong>{{ fmtDur(tracker.bestSessionSecs()) }}</strong></div>
        <div class="kpi"><span>Mapas Feitos</span><strong>{{ tracker.mapSummary().count }}</strong></div>
        <div class="kpi"><span>Mortes Totais</span><strong class="danger">{{ tracker.totalDeaths() }}</strong></div>
        <div class="kpi"><span>DPS Arma</span><strong class="copper">{{ tracker.gearSnapshot().summary.weaponDps || '—' }}</strong></div>
      </section>

    }
  `,
  styles: `
    .top-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; margin-bottom: 16px; }
    .panel { background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; padding: 18px 20px; }
    .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
    h3 { display: flex; align-items: center; gap: 8px; color: var(--title); margin: 0 0 6px; }
    .sub { color: var(--muted); font-size: var(--fs-sm); margin: 0 0 12px; line-height: 1.4; }
    .share-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    .big-code { font-family: var(--font-title); font-size: var(--fs-2xl); letter-spacing: 0.25em; color: var(--ember); background: var(--bg-2); border: 1px solid var(--copper-dim); border-radius: 8px; padding: 4px 12px 4px 16px; }
    .toggle-line { display: flex; align-items: center; gap: 8px; font-size: var(--fs-xs); color: var(--text-2); cursor: pointer; }
    .gold-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
    .gold-row label { display: flex; flex-direction: column; gap: 5px; font-size: var(--fs-xs); color: var(--text-2); flex: 1; }
    .inline { display: flex; gap: 8px; }
    .cur-inputs { display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; flex: 1; }
    .cur-inputs label { display: flex; flex-direction: column; gap: 4px; font-size: var(--fs-xs); color: var(--text-2); }
    .cur-inputs input { width: 92px; }
    .gold-record { background: var(--bg-2); border: 1px solid var(--copper-dim); border-radius: 8px; padding: 8px 14px; text-align: right; }
    .gold-record span { display: block; font-size: 0.72rem; color: var(--muted); }
    .gold-record strong { font-size: var(--fs-lg); color: var(--ember); }
    .char-edit { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
    .char-edit input { flex: 1; min-width: 110px; padding: 6px 9px; font-size: var(--fs-xs); }
    .tip { margin: 0; font-size: var(--fs-xs); color: var(--muted); }
    .tip code { background: var(--bg-2); padding: 1px 5px; border-radius: 4px; color: var(--copper-2); }
    .kpi-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .kpi { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
    .kpi span { font-size: 0.75rem; color: var(--muted); }
    .kpi strong { font-size: var(--fs-lg); color: var(--title); font-variant-numeric: tabular-nums; }
    .kpi strong.danger { color: var(--danger); }
    .kpi strong.copper { color: var(--copper-2); }
    .gear-section { margin-bottom: 16px; }
    .gear-layout { display: flex; gap: 22px; align-items: flex-start; flex-wrap: wrap; }
    .gear-side { flex: 1; min-width: 300px; display: flex; flex-direction: column; gap: 10px; }
    .gear-side .sub { margin: 0; }
    .capture-btn { align-self: flex-start; }
    .paste-box { display: flex; flex-direction: column; gap: 8px; }
    .paste-box textarea { width: 100%; resize: vertical; font-size: var(--fs-xs); }
    .paste-actions { display: flex; gap: 8px; align-items: center; }
    .slots-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
    .slot-card { display: flex; flex-direction: column; gap: 5px; }
    .slot-head { display: flex; justify-content: space-between; align-items: center; }
    .slot-name { font-size: 0.75rem; color: var(--copper-2); text-transform: uppercase; letter-spacing: 0.08em; }
    .empty-slot { border: 1px dashed var(--line-2); border-radius: 10px; padding: 18px; text-align: center; color: var(--muted); font-size: var(--fs-xs); }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); cursor: pointer; font-size: var(--fs-sm); }
    .btn.small { padding: 6px 10px; font-size: var(--fs-xs); }
    .btn.primary { background: linear-gradient(180deg, #d08c51, #a86430); border-color: #df9f64; color: #18130f; font-weight: 700; }
    .btn.primary-outline { border-color: var(--copper-dim); color: var(--copper-2); }
    .btn.capture-on { background: rgba(127, 209, 139, 0.2); border-color: var(--ok); color: var(--ok); font-weight: 600; }
    .icon-btn { border: none; background: transparent; color: var(--muted); cursor: pointer; padding: 2px; }
    .icon-btn:hover { color: var(--danger); }
  `,
})
export class ClanProfileComponent {
  protected api = inject(SocialApiService);
  protected wealth = inject(CurrencyWealthService);
  protected tracker = inject(SessionTrackerService);

  protected readonly slots = GEAR_SLOTS;
  protected readonly copied = signal<string | null>(null);
  protected goldInput: number | null = null;
  protected curDivine: number | null = null;
  protected curExalted: number | null = null;
  protected curChaos: number | null = null;
  protected charName = '';
  protected charClass = '';
  protected charLevel: number | null = null;
  protected charLeague = '';
  protected pasteText = '';
  protected pasteSlot = '';

  protected fmtDur = formatDuration;
  protected fmtGold = formatGold;

  protected saveCurrency(): void {
    this.tracker.updateCurrency({ divine: this.curDivine, exalted: this.curExalted, chaos: this.curChaos });
    this.curDivine = this.curExalted = this.curChaos = null;
    this.api.syncNow();
  }

  protected saveGold(): void {
    if (this.goldInput === null || this.goldInput < 0) return;
    this.tracker.updateGold(this.goldInput);
    this.goldInput = null;
    void this.api.syncNow(true);
  }

  protected saveChar(): void {
    this.tracker.updateCharacterManual(
      this.charName || this.tracker.character(),
      this.charClass || this.tracker.className(),
      this.charLevel ?? this.tracker.level(),
      this.charLeague || this.tracker.league(),
    );
    void this.api.syncNow();
  }

  protected toggleCapture(): void {
    this.api.setCaptureMode(this.api.captureMode() === 'gear' ? null : 'gear');
  }

  protected async pasteItem(): Promise<void> {
    const saved = await this.tracker.captureGearFromText(this.pasteText, this.pasteSlot || undefined);
    if (saved) {
      this.pasteText = '';
      void this.api.syncNow(true);
    } else {
      this.api.error.set('Texto não reconhecido como item de PoE 2. Copie o item no jogo com Ctrl+C ou Ctrl+Alt+C.');
    }
  }

  protected async copy(text: string, id: string): Promise<void> {
    await bridge.clipboard.write(text);
    this.copied.set(id);
    setTimeout(() => {
      if (this.copied() === id) this.copied.set(null);
    }, 1800);
  }
}
