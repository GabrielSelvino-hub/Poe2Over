import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../../core/bridge';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { formatDuration, formatGold } from './format-utils';
import { GEAR_SLOTS } from './gear-capture';
import { GearPaperdollComponent } from './gear-paperdoll.component';
import { LootFiltersPanelComponent } from './loot-filters-panel.component';
import { resolveOwnGear } from './own-gear';
import type { GearItemData } from './social-models';
import { SessionTrackerService } from './session-tracker.service';
import { CurrencyWealthService } from './currency-wealth.service';
import { SocialApiService } from './social-api.service';

@Component({
  selector: 'app-clan-profile',
  imports: [FormsModule, TPipe, IconComponent, GearPaperdollComponent, LootFiltersPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (api.user(); as u) {
      <div class="profile-bar">
        <button
          #codeBtn
          class="btn small"
          type="button"
          aria-haspopup="dialog"
          (click)="openCode()"
        >
          <app-icon name="key" [size]="14" /> {{ 'clan.profile.myCode' | t }}
        </button>
        <label class="toggle-line">
          <input
            type="checkbox"
            [ngModel]="u.shareEnabled"
            (ngModelChange)="api.updateProfile({ shareEnabled: $event })"
          />
          <span>{{ 'clan.profile.shareToggle' | t }}</span>
        </label>
        <button class="btn small" type="button" (click)="api.syncNow()" [disabled]="api.busy()">
          <app-icon name="refresh" [size]="14" />
          {{ (api.busy() ? 'clan.syncing' : 'clan.sync') | t }}
        </button>
      </div>

      <dialog
        #codeDlg
        class="code-dlg"
        aria-labelledby="my-code-title"
        (close)="onCodeClosed()"
        (click)="onDlgClick($event)"
      >
        @if (codeOpen()) {
          <header class="dlg-head">
            <h3 id="my-code-title">
              <app-icon name="key" [size]="17" /> {{ 'clan.profile.codeTitle' | t }}
            </h3>
            <button
              class="icon-btn"
              type="button"
              [attr.aria-label]="'clan.profile.codeClose' | t"
              (click)="closeCode()"
            >
              ×
            </button>
          </header>
          <p class="sub">{{ 'clan.profile.codeHelp' | t }}</p>
          <div class="share-row">
            <span class="big-code">{{ u.shareCode }}</span>
            <button class="btn small" type="button" (click)="copy(u.shareCode, 'code')">
              <app-icon [name]="copied() === 'code' ? 'check' : 'copy'" [size]="14" />
              {{ (copied() === 'code' ? 'clan.copied' : 'clan.copyCode') | t }}
            </button>
            <button
              class="btn small primary-outline"
              type="button"
              (click)="copy(api.buildShareLink(u.shareCode), 'link')"
            >
              <app-icon [name]="copied() === 'link' ? 'check' : 'link'" [size]="14" />
              {{ (copied() === 'link' ? 'clan.copied' : 'clan.copyLink') | t }}
            </button>
          </div>
          @if (confirmRegen()) {
            <div class="regen-ask" role="group" aria-describedby="regen-msg">
              <p id="regen-msg">{{ 'clan.profile.codeRegenAsk' | t }}</p>
              <button class="btn small danger-outline" type="button" (click)="regenerate()">
                {{ 'clan.profile.codeRegenYes' | t }}
              </button>
              <button class="btn small" type="button" (click)="confirmRegen.set(false)">
                {{ 'clan.profile.codeRegenNo' | t }}
              </button>
            </div>
          } @else {
            <button class="btn small" type="button" (click)="confirmRegen.set(true)">
              {{ 'clan.profile.codeRegen' | t }}
            </button>
          }
          <p class="sr-note" role="status">
            {{ regenDone() ? ('clan.profile.codeRegenDone' | t) : '' }}
          </p>
        }
      </dialog>

      <section class="kpi-strip">
        <div class="kpi">
          <span>Tempo Total</span><strong>{{ fmtDur(tracker.totalPlayedSecs()) }}</strong>
        </div>
        <div class="kpi">
          <span>Sessão Atual</span
          ><strong>{{ fmtDur(tracker.activeSession()?.activeSecs ?? 0) }}</strong>
        </div>
        <div class="kpi">
          <span>Média Sessão</span><strong>{{ fmtDur(tracker.avgSessionSecs()) }}</strong>
        </div>
        <div class="kpi">
          <span>Maior Sessão</span><strong>{{ fmtDur(tracker.bestSessionSecs()) }}</strong>
        </div>
        <div class="kpi">
          <span>Mapas Feitos</span><strong>{{ tracker.mapSummary().count }}</strong>
        </div>
        <div class="kpi">
          <span>Mortes Totais</span><strong class="danger">{{ tracker.totalDeaths() }}</strong>
        </div>
      </section>
      <section class="panel gear-section">
        <section class="char-profiles" aria-labelledby="gear-profile-label">
          <label
            id="gear-profile-label"
            class="pf-label"
            for="gear-profile-select"
            [title]="'clan.gear.profileHint' | t"
          >
            {{ 'clan.gear.profiles' | t }}
          </label>
          @if (tracker.gearProfiles().length > 0) {
            <div class="pf-row">
              <select
                id="gear-profile-select"
                [ngModel]="tracker.activeGearProfile()?.id"
                (ngModelChange)="selectProfile($event)"
              >
                @for (p of tracker.gearProfiles(); track p.id) {
                  <option [value]="p.id">
                    {{ p.name || ('clan.gear.profileLegacy' | t) }}
                  </option>
                }
              </select>
              <button class="btn small" type="button" (click)="startRename()">
                {{ 'clan.gear.profileRename' | t }}
              </button>
              <button
                class="btn small danger-outline"
                type="button"
                (click)="confirmRemoveProfile.set(true)"
              >
                {{ 'clan.gear.profileRemove' | t }}
              </button>
            </div>
          } @else {
            <p class="state-note" role="status">{{ 'clan.gear.profileNone' | t }}</p>
          }
          @if (renaming()) {
            <div class="pf-row">
              <input
                [(ngModel)]="renameValue"
                [placeholder]="'clan.gear.profileNamePh' | t"
                [attr.aria-label]="'clan.gear.profileRename' | t"
                maxlength="64"
                (keyup.enter)="saveRename()"
                (keyup.escape)="renaming.set(false)"
              />
              <button class="btn small primary" type="button" (click)="saveRename()">
                {{ 'clan.gear.profileSave' | t }}
              </button>
              <button class="btn small" type="button" (click)="renaming.set(false)">
                {{ 'clan.gear.profileCancel' | t }}
              </button>
            </div>
          }
          @if (confirmRemoveProfile()) {
            <div class="pf-row" role="group" aria-describedby="pf-remove-msg">
              <span id="pf-remove-msg" class="state-note">{{
                'clan.gear.profileRemoveAsk' | t
              }}</span>
              <button class="btn small danger-outline" type="button" (click)="removeProfile()">
                {{ 'clan.gear.profileRemove' | t }}
              </button>
              <button class="btn small" type="button" (click)="confirmRemoveProfile.set(false)">
                {{ 'clan.gear.profileCancel' | t }}
              </button>
            </div>
          }
          <div class="pf-row">
            <input
              [(ngModel)]="newProfileName"
              [placeholder]="'clan.gear.profileNamePh' | t"
              [attr.aria-label]="'clan.gear.profileNew' | t"
              maxlength="64"
              (keyup.enter)="addProfile()"
            />
            <button
              class="btn small primary-outline"
              type="button"
              [disabled]="!newProfileName.trim()"
              (click)="addProfile()"
            >
              <app-icon name="plus" [size]="14" /> {{ 'clan.gear.profileAdd' | t }}
            </button>
          </div>
          @if (profileError(); as pe) {
            <p class="state-note error" role="alert">{{ pe }}</p>
          }
        </section>
        <div class="gear-layout">
          <div class="doll-wrap">
            <app-gear-paperdoll
              [slots]="shownSlots()"
              [editable]="own().status !== 'cloud'"
              [(weaponSet)]="tracker.weaponSet"
              (remove)="tracker.removeGearSlot($event)"
            />
            <span class="info-tip">
              <button
                class="info-btn"
                type="button"
                aria-label="Como capturar o gear"
                aria-describedby="gear-info-pop"
              >
                <app-icon name="help" [size]="16" />
              </button>
              <span id="gear-info-pop" class="info-pop" role="tooltip">
                <p>
                  Ative a captura e aperte <strong>Ctrl+Alt+C</strong> (ou sua Omnikey) com o mouse
                  sobre cada peça equipada no PoE 2. O app só lê o texto que o próprio jogo copia
                  nessa hora: não lê memória nem tela, e é uma ação por tecla. Armas vão para o
                  conjunto (I ou II) que estiver aberto ao lado.
                </p>
              </span>
            </span>
          </div>
          <div class="gear-side">
            @switch (own().status) {
              @case ('loading') {
                <p class="state-note" role="status">{{ 'clan.gear.loading' | t }}</p>
              }
              @case ('error') {
                <p class="state-note error" role="alert">{{ 'clan.gear.loadError' | t }}</p>
                <button class="btn small" type="button" (click)="api.loadClanDetail()">
                  {{ 'clan.gear.retry' | t }}
                </button>
              }
              @case ('empty') {
                <p class="state-note" role="status">
                  {{ 'clan.gear.empty' | t }}
                  @if (!api.activeClan()) {
                    {{ 'clan.gear.emptyNoClan' | t }}
                  }
                </p>
              }
              @case ('choose') {
                @if (own().cloud; as c) {
                  <p class="state-note" role="status">
                    {{
                      'clan.gear.chooseBanner'
                        | t: { character: c.character, league: c.league, current: currentLabel() }
                    }}
                  </p>
                  <button class="btn small" type="button" (click)="explicitCloud.set(true)">
                    {{ 'clan.gear.chooseBtn' | t: { character: c.character } }}
                  </button>
                }
              }
              @case ('cloud') {
                @if (own().cloud; as c) {
                  <p class="state-note" role="status">
                    {{
                      'clan.gear.cloudBanner'
                        | t
                          : {
                              character: c.character,
                              league: c.league,
                              date: fmtDate(c.newestCapturedAt),
                            }
                    }}
                  </p>
                  <p class="state-note warn">{{ 'clan.gear.cloudWarn' | t }}</p>
                  <button
                    class="btn small primary-outline"
                    type="button"
                    (click)="importCloud(c.slots)"
                  >
                    {{ 'clan.gear.cloudImport' | t }}
                  </button>
                }
              }
            }
            @if (importedMsg(); as msg) {
              <p class="state-note" role="status">{{ msg }}</p>
            }
            <div class="coin-block">
              <h3><app-icon name="coins" [size]="17" /> Moedas & Personagem</h3>
              <div class="gold-row">
                <div class="cur-inputs">
                  <label
                    ><span>Divinos</span
                    ><input
                      type="number"
                      min="0"
                      [(ngModel)]="curDivine"
                      [placeholder]="tracker.currency().divine.toString()"
                  /></label>
                  <label
                    ><span>Exaltados</span
                    ><input
                      type="number"
                      min="0"
                      [(ngModel)]="curExalted"
                      [placeholder]="tracker.currency().exalted.toString()"
                  /></label>
                  <label
                    ><span>Caos</span
                    ><input
                      type="number"
                      min="0"
                      [(ngModel)]="curChaos"
                      [placeholder]="tracker.currency().chaos.toString()"
                  /></label>
                </div>
                <div class="gold-record" [title]="wealth.parts(tracker.currency())">
                  <span>Patrimônio</span>
                  <strong>{{ wealth.format(tracker.currency()) }}</strong>
                </div>
              </div>
              <button class="btn primary small save-cur" (click)="saveCurrency()">
                Salvar moedas
              </button>
              <p class="sub">
                Quantos Divinos, Exaltados e Caos você tem. O total é convertido com os preços da
                aba Economia e aparece para o clã.
              </p>

              <div class="char-edit">
                <input [(ngModel)]="charName" [placeholder]="tracker.character()" />
                <input [(ngModel)]="charClass" [placeholder]="tracker.className() || 'Classe'" />
                <input
                  type="number"
                  min="1"
                  max="100"
                  [(ngModel)]="charLevel"
                  style="max-width:74px"
                  [placeholder]="tracker.level().toString()"
                />
                <input [(ngModel)]="charLeague" [placeholder]="tracker.league()" />
                <button class="btn small" (click)="saveChar()">Atualizar</button>
              </div>
              <p class="tip">
                Dica: use <code>/played</code> e <code>/deaths</code> no chat do PoE 2 (ou pela aba
                Macros) — o app lê a resposta do <code>Client.txt</code> automaticamente!
              </p>
            </div>
          </div>
        </div>
        <div class="gear-tools">
            <button
              class="btn capture-btn"
              [class.capture-on]="api.captureMode() === 'gear'"
              (click)="toggleCapture()"
            >
              <app-icon name="spark" [size]="15" />
              {{
                (api.captureMode() === 'gear' ? 'clan.gear.captureOn' : 'clan.gear.captureOff') | t
              }}
            </button>
            <details class="paste-box">
              <summary>{{ 'clan.gear.pasteBtn' | t }}</summary>
              <textarea
                rows="2"
                [(ngModel)]="pasteText"
                [placeholder]="'clan.gear.pastePlaceholder' | t"
              ></textarea>
              <div class="paste-actions">
                <select [(ngModel)]="pasteSlot">
                  <option value="">Slot automático</option>
                  @for (s of slots; track s.id) {
                    <option [value]="s.id">{{ s.i18nKey | t }}</option>
                  }
                </select>
                <button
                  class="btn primary small"
                  [disabled]="!pasteText.trim()"
                  (click)="pasteItem()"
                >
                  <app-icon name="plus" [size]="14" /> {{ 'clan.gear.pasteBtn' | t }}
                </button>
              </div>
            </details>
        </div>
      </section>

      <app-loot-filters-panel />
    }
  `,
  styles: `
    .panel {
      background: var(--panel);
      border: 1px solid var(--line-2);
      border-radius: 12px;
      padding: 18px 20px;
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    h3 {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--title);
      margin: 0 0 6px;
    }
    .sub {
      color: var(--muted);
      font-size: var(--fs-sm);
      margin: 0 0 12px;
      line-height: 1.4;
    }
    .share-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .big-code {
      font-family: var(--font-title);
      font-size: var(--fs-2xl);
      letter-spacing: 0.25em;
      color: var(--ember);
      background: var(--bg-2);
      border: 1px solid var(--copper-dim);
      border-radius: 8px;
      padding: 4px 12px 4px 16px;
    }
    .toggle-line {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
      color: var(--text-2);
      cursor: pointer;
    }
    .profile-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .profile-bar .btn:last-child {
      margin-left: auto;
    }
    .code-dlg {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--copper-dim);
      border-radius: 14px;
      padding: 18px 20px;
      width: min(460px, 92vw);
      box-shadow: var(--shadow);
    }
    .code-dlg::backdrop {
      background: rgba(0, 0, 0, 0.72);
    }
    .dlg-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .dlg-head h3 {
      margin: 0;
    }
    .regen-ask {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .regen-ask p {
      flex-basis: 100%;
      margin: 0;
      font-size: var(--fs-xs);
      color: var(--text-2);
    }
    .sr-note {
      margin: 0;
      min-height: 0;
      font-size: var(--fs-xs);
      color: var(--ok);
    }
    .state-note {
      margin: 0;
      font-size: var(--fs-xs);
      color: var(--text-2);
      line-height: 1.4;
    }
    .state-note.error {
      color: var(--danger);
    }
    .state-note.warn {
      color: var(--muted);
    }
    .btn.danger-outline {
      border-color: rgba(236, 106, 90, 0.4);
      color: var(--danger);
    }
    .btn:focus-visible,
    .icon-btn:focus-visible {
      outline: 2px solid var(--copper-2);
      outline-offset: 2px;
    }
    .gold-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .gold-row label {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: var(--fs-xs);
      color: var(--text-2);
      flex: 1;
    }
    .inline {
      display: flex;
      gap: 8px;
    }
    .cur-inputs {
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-wrap: wrap;
      flex: 1;
    }
    .cur-inputs label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: var(--fs-xs);
      color: var(--text-2);
    }
    .cur-inputs input {
      width: 92px;
    }
    .gold-record {
      background: var(--bg-2);
      border: 1px solid var(--copper-dim);
      border-radius: 8px;
      padding: 8px 14px;
      text-align: right;
    }
    .gold-record span {
      display: block;
      font-size: 0.72rem;
      color: var(--muted);
    }
    .gold-record strong {
      font-size: var(--fs-lg);
      color: var(--ember);
    }
    .char-edit {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .char-edit input {
      flex: 1;
      min-width: 110px;
      padding: 6px 9px;
      font-size: var(--fs-xs);
    }
    .tip {
      margin: 0;
      font-size: var(--fs-xs);
      color: var(--muted);
    }
    .tip code {
      background: var(--bg-2);
      padding: 1px 5px;
      border-radius: 4px;
      color: var(--copper-2);
    }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .kpi span {
      font-size: 0.75rem;
      color: var(--muted);
    }
    .kpi strong {
      font-size: var(--fs-lg);
      color: var(--title);
      font-variant-numeric: tabular-nums;
    }
    .kpi strong.danger {
      color: var(--danger);
    }
    .kpi strong.copper {
      color: var(--copper-2);
    }
    .gear-section {
      margin-bottom: 16px;
    }
    .gear-layout {
      display: flex;
      gap: 22px;
      align-items: flex-start;
      flex-wrap: nowrap;
    }
    .gear-side {
      flex: 1 1 0;
      min-width: 240px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .doll-wrap {
      position: relative;
      flex: 0 1 auto;
      min-width: 0;
      max-width: 100%;
    }
    .info-tip {
      position: absolute;
      top: 10px;
      right: 12px;
      z-index: 5;
    }
    .info-btn {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 1px solid var(--copper-dim);
      background: rgba(0, 0, 0, 0.45);
      color: var(--copper-2);
      cursor: help;
    }
    .info-btn:hover,
    .info-btn:focus-visible {
      color: var(--text);
      border-color: var(--copper-2);
      outline: none;
    }
    /* Notification-style popover: opens on hover or keyboard focus, never blocks the paper doll when closed. */
    .info-pop {
      position: absolute;
      top: 36px;
      right: 0;
      width: min(340px, 72vw);
      padding: 10px 12px;
      border: 1px solid var(--copper-dim);
      border-radius: 10px;
      background: var(--panel);
      box-shadow: var(--shadow);
      color: var(--text-2);
      font-size: var(--fs-xs);
      line-height: 1.5;
      visibility: hidden;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.12s;
    }
    .info-pop p {
      margin: 0;
    }
    .info-tip:hover .info-pop,
    .info-tip:focus-within .info-pop {
      visibility: visible;
      opacity: 1;
    }
    .coin-block {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 4px;
      padding-top: 12px;
      border-top: 1px solid var(--line-2);
    }
    .coin-block h3 {
      margin: 0;
    }
    .coin-block .gold-row {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      margin-bottom: 0;
    }
    .coin-block .cur-inputs {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .coin-block .cur-inputs input {
      width: 100%;
      min-width: 0;
    }
    .coin-block .gold-record {
      display: flex;
      justify-content: space-between;
      align-items: center;
      text-align: left;
    }
    .coin-block .save-cur {
      align-self: flex-end;
    }
    .coin-block .char-edit {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 0;
    }
    .coin-block .char-edit input {
      min-width: 0;
      max-width: none !important;
      width: 100%;
    }
    .coin-block .char-edit button {
      grid-column: 1 / -1;
      justify-self: end;
    }
    .gear-side .sub {
      margin: 0;
    }
    .gear-tools {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 14px;
    }
    .capture-btn {
      align-self: flex-start;
    }
    /* One compact toolbar above the paper doll: label, character picker and the new-character field on one row. */
    .char-profiles {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      margin-bottom: 12px;
      padding: 6px 10px;
      border: 1px solid var(--line-2);
      border-radius: 8px;
    }
    .char-profiles > .state-note {
      flex-basis: 100%;
      margin: 0;
    }
    .pf-label {
      font-size: var(--fs-xs);
      color: var(--text-2);
    }
    .pf-row {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
    }
    .char-profiles .pf-row {
      flex-wrap: nowrap;
    }
    .char-profiles .btn {
      white-space: nowrap;
    }
    .pf-row select,
    .pf-row input {
      flex: 0 1 170px;
      min-width: 110px;
      padding: 6px 9px;
      font-size: var(--fs-xs);
    }
    select:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--copper-2);
      outline-offset: 2px;
    }
    .paste-box {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .paste-box summary {
      cursor: pointer;
      font-size: var(--fs-xs);
      color: var(--text-2);
      margin-bottom: 8px;
    }
    .paste-box textarea {
      width: 100%;
      resize: vertical;
      font-size: var(--fs-xs);
    }
    .paste-actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 12px;
    }
    .slot-card {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .slot-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .slot-name {
      font-size: 0.75rem;
      color: var(--copper-2);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .empty-slot {
      border: 1px dashed var(--line-2);
      border-radius: 10px;
      padding: 18px;
      text-align: center;
      color: var(--muted);
      font-size: var(--fs-xs);
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 13px;
      border-radius: 8px;
      border: 1px solid var(--line-2);
      background: var(--panel-2);
      color: var(--text);
      cursor: pointer;
      font-size: var(--fs-sm);
    }
    .btn.small {
      padding: 6px 10px;
      font-size: var(--fs-xs);
    }
    .btn.primary {
      background: linear-gradient(180deg, #d08c51, #a86430);
      border-color: #df9f64;
      color: #18130f;
      font-weight: 700;
    }
    .btn.primary-outline {
      border-color: var(--copper-dim);
      color: var(--copper-2);
    }
    .btn.capture-on {
      background: rgba(127, 209, 139, 0.2);
      border-color: var(--ok);
      color: var(--ok);
      font-weight: 600;
    }
    .icon-btn {
      border: none;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      padding: 2px;
    }
    .icon-btn:hover {
      color: var(--danger);
    }
  `,
})
export class ClanProfileComponent {
  protected api = inject(SocialApiService);
  protected wealth = inject(CurrencyWealthService);
  protected tracker = inject(SessionTrackerService);

  private i18n = inject(I18n);
  private readonly codeDlg = viewChild<ElementRef<HTMLDialogElement>>('codeDlg');
  private readonly codeBtn = viewChild<ElementRef<HTMLButtonElement>>('codeBtn');

  protected readonly slots = GEAR_SLOTS;
  protected readonly copied = signal<string | null>(null);
  protected readonly codeOpen = signal(false);
  protected readonly confirmRegen = signal(false);
  protected readonly regenDone = signal(false);
  protected readonly explicitCloud = signal(false);
  protected readonly importedMsg = signal('');

  /** Where the profile gear comes from: local capture first, otherwise the same cloud snapshot Members shows. */
  protected readonly own = computed(() =>
    resolveOwnGear({
      localSlots: this.tracker.gearSlots(),
      cloudState: this.api.clanDetailState(),
      userId: this.api.user()?.id ?? null,
      members: this.api.members(),
      // The selected profile decides which cloud character may be offered, so profiles never borrow each other's gear.
      knownCharacter: this.tracker.activeGearProfile()?.name || this.tracker.knownCharacter(),
      league: this.tracker.league(),
      explicitCloud: this.explicitCloud(),
    }),
  );
  protected readonly renaming = signal(false);
  protected readonly confirmRemoveProfile = signal(false);
  protected readonly profileError = signal('');
  protected renameValue = '';
  protected newProfileName = '';

  protected selectProfile(id: string): void {
    this.profileError.set('');
    this.explicitCloud.set(false);
    this.importedMsg.set('');
    this.tracker.selectGearProfile(id);
  }

  protected addProfile(): void {
    const name = this.newProfileName.trim();
    if (!name) return;
    this.profileError.set('');
    this.tracker.createGearProfile(name);
    this.explicitCloud.set(false);
    this.newProfileName = '';
  }

  protected startRename(): void {
    this.renameValue = this.tracker.activeGearProfile()?.name ?? '';
    this.profileError.set('');
    this.renaming.set(true);
  }

  protected saveRename(): void {
    const cur = this.tracker.activeGearProfile();
    if (!cur) return;
    if (this.tracker.renameGearProfile(cur.id, this.renameValue)) {
      this.renaming.set(false);
      this.profileError.set('');
      void this.api.syncNow(true);
    } else {
      this.profileError.set(this.i18n.t('clan.gear.profileTaken'));
    }
  }

  protected removeProfile(): void {
    const cur = this.tracker.activeGearProfile();
    this.confirmRemoveProfile.set(false);
    if (cur) this.tracker.deleteGearProfile(cur.id);
  }
  protected readonly shownSlots = computed(() => {
    const o = this.own();
    return o.status === 'cloud' && o.cloud ? o.cloud.slots : this.tracker.gearSlots();
  });
  protected readonly shownCount = computed(() => Object.keys(this.shownSlots()).length);
  protected readonly currentLabel = computed(() => {
    const name = this.tracker.knownCharacter();
    return name ? `${name} (${this.tracker.league()})` : this.i18n.t('clan.gear.unknownChar');
  });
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

  protected fmtDate(iso: string): string {
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? '—' : new Date(ms).toLocaleString(this.i18n.locale());
  }

  protected importCloud(slots: Record<string, GearItemData>): void {
    const n = this.tracker.importGearSlots(slots);
    this.importedMsg.set(this.i18n.t('clan.gear.cloudImported', { n }));
  }

  protected openCode(): void {
    this.confirmRegen.set(false);
    this.regenDone.set(false);
    this.codeOpen.set(true);
    // showModal() traps focus, closes on ESC and puts focus back on the opener button when closed.
    this.codeDlg()?.nativeElement.showModal();
  }

  protected closeCode(): void {
    this.codeDlg()?.nativeElement.close();
  }

  protected onCodeClosed(): void {
    this.codeOpen.set(false);
    this.confirmRegen.set(false);
    this.copied.set(null);
    this.codeBtn()?.nativeElement.focus();
  }

  protected onDlgClick(ev: MouseEvent): void {
    if (ev.target === ev.currentTarget) this.closeCode();
  }

  protected async regenerate(): Promise<void> {
    this.confirmRegen.set(false);
    const ok = await this.api.updateProfile({ regenerateShareCode: true });
    this.regenDone.set(ok);
  }

  protected saveCurrency(): void {
    this.tracker.updateCurrency({
      divine: this.curDivine,
      exalted: this.curExalted,
      chaos: this.curChaos,
    });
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
    const saved = await this.tracker.captureGearFromText(
      this.pasteText,
      this.pasteSlot || undefined,
    );
    if (saved) {
      this.pasteText = '';
      void this.api.syncNow(true);
    } else {
      this.api.error.set(
        'Texto não reconhecido como item de PoE 2. Copie o item no jogo com Ctrl+C ou Ctrl+Alt+C.',
      );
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
