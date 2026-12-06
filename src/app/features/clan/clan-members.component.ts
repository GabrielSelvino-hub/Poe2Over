import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  inject,
  output,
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
import { MemberFiltersDialogComponent } from './member-filters-dialog.component';
import { SessionTrackerService } from './session-tracker.service';
import { CurrencyWealthService } from './currency-wealth.service';
import { SocialApiService } from './social-api.service';
import type { CharacterSummary, GearSnapshot, MemberStatsView } from './social-models';

@Component({
  selector: 'app-clan-members',
  imports: [
    FormsModule,
    TPipe,
    IconComponent,
    GearPaperdollComponent,
    MemberFiltersDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!api.activeClan()) {
      <div class="grid-2">
        <section class="panel">
          <h3><app-icon name="users" [size]="18" /> {{ 'clan.create.title' | t }}</h3>
          <p class="sub">
            Crie o espaço do seu clã e receba um <strong>código de 4 caracteres</strong> para enviar
            aos amigos.
          </p>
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
                <input
                  [(ngModel)]="newGuildTag"
                  [placeholder]="tracker.guildTag() || 'Tag no PoE 2'"
                  maxlength="12"
                />
              </label>
            </div>
            <label>
              <span>{{ 'clan.create.guildName' | t }}</span>
              <input
                [(ngModel)]="newGuildName"
                placeholder="Opcional: nome da sua guilda no jogo"
                maxlength="64"
              />
            </label>
            <button
              class="btn primary"
              [disabled]="api.busy() || newName.trim().length < 2 || !newTag.trim()"
              (click)="createClan()"
            >
              <app-icon name="plus" [size]="16" /> {{ 'clan.create.btn' | t }}
            </button>
          </div>
        </section>

        <section class="panel">
          <h3><app-icon name="key" [size]="18" /> {{ 'clan.join.title' | t }}</h3>
          <p class="sub">
            Recebeu um código de 4 letras/números de um amigo? Digite abaixo para entrar no clã
            imediatamente.
          </p>
          <div class="form">
            <label>
              <span>Código de Convite (4 caracteres)</span>
              <input
                class="code-input"
                [(ngModel)]="joinCode"
                [placeholder]="'clan.join.placeholder' | t"
                maxlength="4"
                (keyup.enter)="joinClan()"
              />
            </label>
            <button
              class="btn primary"
              [disabled]="api.busy() || joinCode.trim().length < 4"
              (click)="joinClan()"
            >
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
                  Guilda PoE 2: {{ clan.gggGuildTag ? '[' + clan.gggGuildTag + '] ' : ''
                  }}{{ clan.gggGuildName }}
                </span>
              }
            </div>
            <p class="muted">{{ api.members().length }} membros</p>
          </div>
          <div class="hero-actions">
            @if (clan.role === 'owner' || clan.role === 'officer' || clan.inviteVisibleToMembers) {
              <button
                class="btn"
                type="button"
                [attr.aria-expanded]="invitesShown()"
                (click)="invitesShown.set(!invitesShown())"
              >
                <app-icon [name]="invitesShown() ? 'eyeOff' : 'eye'" [size]="15" />
                {{ (invitesShown() ? 'clan.invites.hide' : 'clan.invites.reveal') | t }}
              </button>
            }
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
                <input
                  class="code-input small"
                  [(ngModel)]="joinCode"
                  placeholder="K7M9"
                  maxlength="4"
                />
                <button
                  class="btn primary"
                  [disabled]="joinCode.trim().length < 4"
                  (click)="joinClan()"
                >
                  Entrar
                </button>
              </div>
            </div>
            <div class="panel">
              <h4>Criar novo Clã</h4>
              <div class="inline-row">
                <input [(ngModel)]="newName" placeholder="Nome" />
                <input
                  [(ngModel)]="newTag"
                  placeholder="TAG"
                  style="max-width:90px"
                  maxlength="8"
                />
                <button
                  class="btn primary"
                  [disabled]="newName.trim().length < 2 || !newTag.trim()"
                  (click)="createClan()"
                >
                  Criar
                </button>
              </div>
            </div>
          </div>
        }

        <!-- Clan invite: hidden from plain members unless the owner turned the option on (the server enforces it too). -->
        @if (
          invitesShown() &&
          (clan.role === 'owner' ||
            clan.role === 'officer' ||
            (clan.inviteVisibleToMembers && api.invites().length > 0))
        ) {
          <section class="panel invites-bar" aria-labelledby="inv-title">
            <div class="inv-head">
              <h3 id="inv-title">
                <app-icon name="key" [size]="17" /> {{ 'clan.invites.title' | t }}
              </h3>
              <div class="inv-actions">
                @if (invitesShown() && (clan.role === 'owner' || clan.role === 'officer')) {
                  <button class="btn small" type="button" (click)="api.createInvite()">
                    <app-icon name="plus" [size]="14" /> {{ 'clan.invites.new' | t }}
                  </button>
                }
              </div>
            </div>
              <p class="muted small inv-note">{{ 'clan.invites.distinct' | t }}</p>
              @if (clan.role === 'owner') {
                <label class="toggle-line">
                  <input
                    type="checkbox"
                    [checked]="!!clan.inviteVisibleToMembers"
                    (change)="api.setInviteVisibility($any($event.target).checked)"
                  />
                  <span>{{ 'clan.invites.showMembers' | t }}</span>
                </label>
                <p class="muted small inv-note">{{ 'clan.invites.showMembersHelp' | t }}</p>
              } @else if (clan.role === 'officer') {
                <p class="muted small inv-note">{{ 'clan.invites.officerNote' | t }}</p>
              }
              <div class="invite-list">
                @for (inv of api.invites(); track inv.code) {
                  <div class="inv-chip">
                    <strong class="code-badge">{{ inv.code }}</strong>
                    <span class="muted">{{ 'clan.invites.uses' | t: { n: inv.usesCount } }}</span>
                    <button
                      class="icon-btn"
                      type="button"
                      (click)="copy(inv.code, 'code-' + inv.code)"
                      [title]="'clan.copyCode' | t"
                      [attr.aria-label]="'clan.copyCode' | t"
                    >
                      <app-icon
                        [name]="copiedId() === 'code-' + inv.code ? 'check' : 'copy'"
                        [size]="14"
                      />
                    </button>
                    <button
                      class="icon-btn"
                      type="button"
                      (click)="copy(api.buildShareLink(inv.code), 'link-' + inv.code)"
                      [title]="'clan.copyLink' | t"
                      [attr.aria-label]="'clan.copyLink' | t"
                    >
                      <app-icon
                        [name]="copiedId() === 'link-' + inv.code ? 'check' : 'link'"
                        [size]="14"
                      />
                    </button>
                    @if (clan.role === 'owner') {
                      <button
                        class="icon-btn"
                        type="button"
                        (click)="rotateInvite(inv.code)"
                        [title]="'clan.invites.rotate' | t"
                        [attr.aria-label]="'clan.invites.rotate' | t"
                      >
                        <app-icon name="refresh" [size]="14" />
                      </button>
                      <button
                        class="icon-btn danger"
                        type="button"
                        (click)="revokeInvite(inv.code)"
                        [title]="'clan.invites.revoke' | t"
                        [attr.aria-label]="'clan.invites.revoke' | t"
                      >
                        <app-icon name="trash" [size]="14" />
                      </button>
                    }
                  </div>
                } @empty {
                  <span class="muted small">{{ 'clan.invites.empty' | t }}</span>
                }
              </div>
          </section>
        }

        <section class="members-grid">
          @for (m of api.members(); track m.userId) {
            <article class="member-card" [class.me]="m.userId === api.user()?.id">
              <header class="m-head">
                <div>
                  <div class="m-name">
                    <strong>{{ m.displayName }}</strong>
                    @if (m.role === 'owner') {
                      <span class="role-badge">{{ 'clan.role.owner' | t }}</span>
                    } @else if (m.role === 'officer') {
                      <span class="role-badge">{{ 'clan.role.officer' | t }}</span>
                    }
                  </div>
                  <div class="muted small">
                    @if (m.character) {
                      {{ m.character.name }} · {{ m.character.className || 'Exile' }} Lv
                      {{ m.character.level }} · {{ m.character.league }}
                    } @else {
                      Aguardando primeira sincronização
                    }
                  </div>
                </div>
                <span class="code-mini" title="Código pessoal">{{ m.shareCode }}</span>
              </header>

              <div class="stats-grid">
                <div class="stat">
                  <span>Patrimônio</span
                  ><strong class="copper-txt" [title]="wealth.parts(m.metrics.currency)">{{
                    wealth.format(m.metrics.currency)
                  }}</strong>
                </div>
                <div class="stat">
                  <span>Tempo Total</span><strong>{{ fmtDur(m.metrics.playedSecsTotal) }}</strong>
                </div>
                <div class="stat">
                  <span>Últ. Sessão</span><strong>{{ fmtDur(m.metrics.lastSessionSecs) }}</strong>
                </div>
                <div class="stat">
                  <span>Mapas</span><strong>{{ m.metrics.mapsDone }}</strong>
                </div>
                <div class="stat">
                  <span>Mortes</span><strong class="danger-txt">{{ m.metrics.deathsTotal }}</strong>
                </div>
                <div class="stat">
                  <span>DPS Arma</span
                  ><strong class="copper-txt">{{ m.metrics.weaponDps || '—' }}</strong>
                </div>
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
                <button class="btn small" type="button" (click)="openGear(m, $event)">
                  <app-icon name="shield" [size]="14" /> Ver Gear ({{
                    m.gear?.summary?.totalSlotsFilled ?? 0
                  }})
                </button>
                <button class="btn small" type="button" (click)="openFilters(m, $event)">
                  <app-icon name="filter" [size]="14" /> {{ 'clan.filters.member.button' | t }}
                </button>
                @if (allowCompare()) {
                  <button
                    class="btn small primary-outline"
                    type="button"
                    (click)="compareMember.emit(m.userId)"
                  >
                    <app-icon name="scale" [size]="14" /> Comparar
                  </button>
                }
                @if (api.activeClan()?.role === 'owner' && m.role !== 'owner') {
                  <button
                    class="btn small"
                    type="button"
                    (click)="
                      api.setMemberRole(m.userId, m.role === 'officer' ? 'member' : 'officer')
                    "
                  >
                    {{
                      (m.role === 'officer'
                        ? 'clan.members.removeOfficer'
                        : 'clan.members.makeOfficer'
                      ) | t
                    }}
                  </button>
                }
              </footer>
            </article>
          }
        </section>
      }
    }

    <!-- Filters a member published in this clan (own native dialog). -->
    <app-member-filters-dialog #filtersDlg />

    <!-- View Gear: native modal dialog (focus trap, Esc closes, focus returns to the opener button). -->
    <dialog
      #gearDlg
      class="gear-dlg"
      aria-labelledby="gear-dlg-title"
      (close)="onGearClosed()"
      (pointerdown)="onGearPointerDown($event)"
      (click)="onGearBackdrop($event)"
    >
      @if (inspecting(); as target) {
        <header class="dlg-head">
          <div>
            <h3 id="gear-dlg-title">
              {{ 'clan.members.gearTitle' | t: { name: target.displayName } }}
            </h3>
            @if (selectedChar(); as sel) {
              <p class="muted small">
                {{ sel.character.name }} ({{ sel.character.className }} Lv
                {{ sel.character.level }}) · {{ sel.character.league }}
              </p>
            }
          </div>
          <button
            class="icon-btn dlg-close"
            type="button"
            [attr.aria-label]="'clan.members.close' | t"
            [title]="'clan.members.close' | t"
            (click)="closeGear()"
          >
            <app-icon name="close" [size]="20" />
          </button>
        </header>
        <div class="gear-dlg-body">
          <div class="modal-stats">
            <div>
              <span>Patrimônio</span
              ><strong [title]="wealth.parts(target.metrics.currency)">{{
                wealth.format(target.metrics.currency)
              }}</strong>
            </div>
            <div>
              <span>Tempo Total</span><strong>{{ fmtDur(target.metrics.playedSecsTotal) }}</strong>
            </div>
            <div>
              <span>Média Sessão</span><strong>{{ fmtDur(target.metrics.avgSessionSecs) }}</strong>
            </div>
            <div>
              <span>Mapas</span><strong>{{ target.metrics.mapsDone }}</strong>
            </div>
            <div>
              <span>Mortes</span><strong>{{ target.metrics.deathsTotal }}</strong>
            </div>
            <div>
              <span>DPS Arma</span><strong>{{ target.metrics.weaponDps || '—' }}</strong>
            </div>
          </div>
          @if (inspectedChars().length > 1) {
            <label class="char-pick">
              <span>{{ 'clan.members.character' | t }}</span>
              <select [ngModel]="selectedCharId()" (ngModelChange)="selectedCharId.set($event)">
                @for (c of inspectedChars(); track c.character.id) {
                  <option [value]="c.character.id">
                    {{ c.character.name }} · {{ c.character.className || 'Exile' }} Lv
                    {{ c.character.level }} · {{ c.character.league }}
                  </option>
                }
              </select>
            </label>
          }
          @if (selectedChar(); as sel) {
            @if (sel.gear.summary.totalSlotsFilled === 0) {
              <p class="muted">{{ 'clan.members.gearNone' | t }}</p>
            } @else {
              <div class="paper-wrap">
                <app-gear-paperdoll [slots]="sel.gear.slots" />
              </div>
            }
          } @else {
            <p class="muted">{{ 'clan.members.gearNone' | t }}</p>
          }
          <p class="muted small">{{ 'clan.members.gearHint' | t }}</p>
        </div>
      }
    </dialog>
  `,
  styles: `
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 18px;
    }
    .compact-box {
      margin-bottom: 18px;
    }
    .panel {
      background: var(--panel);
      border: 1px solid var(--line-2);
      border-radius: 12px;
      padding: 18px 20px;
    }
    h3,
    h4 {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--title);
      margin: 0 0 8px;
    }
    .sub {
      color: var(--muted);
      font-size: var(--fs-sm);
      margin: 0 0 14px;
      line-height: 1.45;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .form label {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: var(--fs-sm);
      color: var(--text-2);
    }
    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .inline-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .code-input {
      font-family: var(--font-title);
      font-size: var(--fs-xl);
      letter-spacing: 0.25em;
      text-transform: uppercase;
      text-align: center;
      max-width: 190px;
      color: var(--ember);
    }
    .code-input.small {
      font-size: var(--fs-md);
      max-width: 110px;
      padding: 7px 10px;
    }
    .clan-hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .clan-title {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .clan-title h2 {
      font-family: var(--font-title);
      color: var(--title);
      font-size: var(--fs-xl);
    }
    .tag {
      padding: 3px 9px;
      border-radius: 6px;
      background: rgba(201, 138, 82, 0.2);
      border: 1px solid var(--copper-dim);
      color: var(--copper-2);
      font-family: var(--font-title);
      font-weight: 700;
    }
    .guild-pill {
      padding: 3px 9px;
      border-radius: 99px;
      background: rgba(127, 209, 139, 0.12);
      border: 1px solid rgba(127, 209, 139, 0.35);
      color: var(--ok);
      font-size: var(--fs-xs);
    }
    .hero-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .invites-bar {
      margin-bottom: 18px;
    }
    .inv-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .inv-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .invite-list {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .inv-chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--bg-2);
      border: 1px solid var(--line-2);
    }
    .code-badge {
      font-family: var(--font-title);
      letter-spacing: 0.2em;
      color: var(--ember);
      font-size: var(--fs-md);
    }
    .members-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 14px;
    }
    .member-card {
      background: var(--panel);
      border: 1px solid var(--line-2);
      border-radius: 12px;
      padding: 15px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .member-card.me {
      border-color: var(--copper-dim);
      box-shadow: inset 0 0 0 1px rgba(201, 138, 82, 0.18);
    }
    .m-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .m-name {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-md);
      color: var(--title);
    }
    .role-badge {
      font-size: 0.72rem;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(201, 138, 82, 0.2);
      color: var(--copper-2);
      text-transform: uppercase;
    }
    .code-mini {
      font-family: var(--font-title);
      font-size: var(--fs-xs);
      letter-spacing: 0.14em;
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--bg-2);
      color: var(--muted);
      border: 1px solid var(--line);
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .stat {
      background: var(--bg-2);
      border-radius: 8px;
      padding: 7px 9px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .stat span {
      font-size: 0.75rem;
      color: var(--muted);
    }
    .stat strong {
      font-size: var(--fs-sm);
      color: var(--text);
      font-variant-numeric: tabular-nums;
    }
    .danger-txt {
      color: var(--danger) !important;
    }
    .copper-txt {
      color: var(--copper-2) !important;
    }
    .wep-preview {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 10px;
      border-radius: 7px;
      background: rgba(201, 138, 82, 0.09);
      border: 1px solid rgba(201, 138, 82, 0.22);
      font-size: var(--fs-xs);
    }
    .wep-name {
      color: var(--title);
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }
    .wep-dps {
      color: var(--ember);
      font-weight: 700;
      white-space: nowrap;
    }
    .m-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: auto;
    }
    /* Each action keeps its text on one line and shares the row; a button that does not fit drops to the next row. */
    .m-actions .btn {
      flex: 1 1 108px;
      justify-content: center;
      white-space: nowrap;
      min-height: 36px;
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
    .btn:hover:not(:disabled) {
      border-color: var(--copper-dim);
    }
    .btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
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
    .btn.danger-outline {
      border-color: rgba(236, 106, 90, 0.4);
      color: var(--danger);
    }
    .btn.small {
      padding: 6px 10px;
      font-size: var(--fs-xs);
    }
    .icon-btn {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-2);
      cursor: pointer;
    }
    .icon-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      color: var(--text);
    }
    .icon-btn.danger:hover {
      color: var(--danger);
    }
    .muted {
      color: var(--muted);
    }
    .small {
      font-size: var(--fs-xs);
    }
    /* Compact modal: about half the screen on desktop, almost full width on small screens; the body scrolls. */
    .gear-dlg {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--copper-dim);
      border-radius: 14px;
      padding: 0;
      box-shadow: var(--shadow);
      width: clamp(340px, 50vw, 760px);
      max-width: 96vw;
      max-height: 92vh;
      overflow: hidden;
    }
    .gear-dlg[open] {
      display: flex;
      flex-direction: column;
    }
    .gear-dlg::backdrop {
      background: rgba(0, 0, 0, 0.72);
    }
    .dlg-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      padding: 14px 16px 8px;
    }
    .dlg-head h3 {
      margin: 0 0 2px;
    }
    /* Close button: a 40px target in the corner, easy to hit. */
    .icon-btn.dlg-close {
      flex: none;
      width: 40px;
      height: 40px;
      margin: -6px -8px 0 0;
      border-radius: 10px;
      border: 1px solid var(--line);
      color: var(--text-2);
    }
    .icon-btn.dlg-close:hover {
      background: rgba(255, 255, 255, 0.1);
      border-color: var(--copper-dim);
      color: var(--text);
    }
    .gear-dlg-body {
      overflow: auto;
      padding: 4px 16px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: 0;
    }
    .paper-wrap {
      overflow-x: auto;
      padding-bottom: 4px;
    }
    .char-pick {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: var(--fs-xs);
      color: var(--text-2);
    }
    .toggle-line {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
      color: var(--text-2);
      cursor: pointer;
      margin-bottom: 4px;
    }
    .inv-note {
      margin: 0 0 6px;
    }
    .btn:focus-visible,
    .icon-btn:focus-visible,
    select:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--copper-2);
      outline-offset: 2px;
    }
    .modal-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
      gap: 6px;
    }
    .modal-stats > div {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
    }
    .modal-stats span {
      font-size: 0.75rem;
      color: var(--muted);
    }
    .modal-stats strong {
      font-size: var(--fs-md);
      color: var(--title);
    }
    .gear-modal-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
    }
    .slot-label {
      font-size: 0.75rem;
      color: var(--copper-2);
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 4px;
    }
  `,
})
export class ClanMembersComponent {
  protected api = inject(SocialApiService);
  protected wealth = inject(CurrencyWealthService);
  protected tracker = inject(SessionTrackerService);
  readonly allowCompare = input(true);
  readonly initialJoinCode = input<string | null>(null);
  readonly compareMember = output<string>();

  protected readonly slots = GEAR_SLOTS;
  protected readonly inspecting = signal<MemberStatsView | null>(null);
  protected readonly selectedCharId = signal('');
  private readonly i18n = inject(I18n);
  private readonly gearDlg = viewChild<ElementRef<HTMLDialogElement>>('gearDlg');
  private readonly filtersDlg = viewChild<MemberFiltersDialogComponent>('filtersDlg');
  private gearOpener: HTMLElement | null = null;

  /** Characters of the inspected player that already have gear shared with the clan (old servers: just the one). */
  protected readonly inspectedChars = computed<
    { character: CharacterSummary; gear: GearSnapshot }[]
  >(() => {
    const t = this.inspecting();
    if (!t) return [];
    if (t.characters?.length) return t.characters;
    return t.character && t.gear ? [{ character: t.character, gear: t.gear }] : [];
  });
  protected readonly selectedChar = computed(() => {
    const list = this.inspectedChars();
    return list.find((c) => c.character.id === this.selectedCharId()) ?? list[0] ?? null;
  });
  /** Invite codes stay hidden until the player asks to see them (every time this tab is opened). */
  protected readonly invitesShown = signal(false);
  protected readonly copiedId = signal<string | null>(null);
  protected readonly showJoinOrCreate = signal(false);

  protected newName = '';
  protected newTag = '';
  protected newGuildName = '';
  protected newGuildTag = '';
  protected joinCode = '';

  protected fmtDur = formatDuration;
  protected fmtGold = formatGold;

  constructor() {
    effect(() => {
      const code = this.initialJoinCode();
      if (code) {
        this.joinCode = code;
        this.showJoinOrCreate.set(true);
      }
    });
  }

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

  protected openGear(m: MemberStatsView, ev: Event): void {
    this.gearOpener = ev.currentTarget as HTMLElement | null;
    this.selectedCharId.set(m.characters?.[0]?.character.id ?? m.character?.id ?? '');
    this.inspecting.set(m);
    // showModal() traps focus and makes Esc close the dialog.
    this.gearDlg()?.nativeElement.showModal();
  }

  protected closeGear(): void {
    this.gearDlg()?.nativeElement.close();
  }

  protected openFilters(m: MemberStatsView, ev: Event): void {
    this.filtersDlg()?.open(
      { userId: m.userId, displayName: m.displayName },
      ev.currentTarget as HTMLElement | null,
    );
  }

  protected onGearClosed(): void {
    this.inspecting.set(null);
    // Return focus to the "Ver Gear" button that opened the dialog (if it is still on screen).
    this.gearOpener?.focus();
    this.gearOpener = null;
  }

  /** Whether the pointer went down outside the dialog box (on the dark backdrop). */
  private downOutsideGear = false;

  protected onGearPointerDown(ev: PointerEvent): void {
    this.downOutsideGear = this.isOutsideGear(ev);
  }

  /**
   * A click on the backdrop closes the dialog. Compares the click position with the dialog box, because a click
   * on the ::backdrop reaches the dialog element itself. Both press and release must be outside, so selecting
   * text inside and releasing the mouse outside does not close it.
   */
  protected onGearBackdrop(ev: MouseEvent): void {
    const outside = this.downOutsideGear && this.isOutsideGear(ev);
    this.downOutsideGear = false;
    if (outside) this.closeGear();
  }

  private isOutsideGear(ev: MouseEvent): boolean {
    const dlg = this.gearDlg()?.nativeElement;
    if (!dlg || ev.target !== dlg) return false;
    const r = dlg.getBoundingClientRect();
    return (
      ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom
    );
  }

  protected async rotateInvite(code: string): Promise<void> {
    if (!confirm(this.i18n.t('clan.invites.rotateAsk'))) return;
    await this.api.rotateInvite(code);
  }

  protected async revokeInvite(code: string): Promise<void> {
    if (!confirm(this.i18n.t('clan.invites.revokeAsk'))) return;
    await this.api.revokeInvite(code);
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
