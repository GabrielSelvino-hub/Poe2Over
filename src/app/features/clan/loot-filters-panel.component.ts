import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge, type FilterErrorCode, type LocalFilterFile } from '../../core/bridge';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import {
  emptyDraft,
  filterErrorKey,
  formatBytes,
  latestRevision,
  sharedRevisionNumber,
  shareState,
  suggestTitle,
  validateDraft,
  type DraftIssue,
  type FilterDraft,
  type LootFilterRevision,
  type OwnLootFilter,
} from './loot-filters';
import { SessionTrackerService } from './session-tracker.service';
import { SocialApiService } from './social-api.service';
import type { ClanInfo } from './social-models';

/**
 * "Meu perfil > Filtros": lists the .filter files of the PoE 2 folder (the main process finds the folder), lets the
 * player pick one, save it to a private library and share it with a clan only on an explicit click.
 * Nothing is uploaded automatically and no path is handled here: the main process only returns names and text.
 */
@Component({
  selector: 'app-loot-filters-panel',
  imports: [FormsModule, TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel" aria-labelledby="lf-title">
      <h3 id="lf-title"><app-icon name="filter" [size]="17" /> {{ 'clan.filters.title' | t }}</h3>
      <p class="sub">{{ 'clan.filters.intro' | t }}</p>

      <div class="block">
        <div class="row head">
          <strong>{{ 'clan.filters.local.title' | t }}</strong>
          <span class="spacer"></span>
          <button class="btn small" type="button" (click)="refreshLocal()" [disabled]="localState() === 'loading'">
            <app-icon name="refresh" [size]="14" /> {{ 'clan.filters.local.refresh' | t }}
          </button>
          <button class="btn small" type="button" (click)="pickFile()">
            <app-icon name="folder" [size]="14" /> {{ 'clan.filters.local.pick' | t }}
          </button>
        </div>
        @if (localFolder(); as folder) {
          <p class="note folder" [title]="folder">{{ 'clan.filters.local.folder' | t: { folder: folder } }}</p>
        }
        @switch (localState()) {
          @case ('loading') {
            <p class="note" role="status">{{ 'clan.filters.local.loading' | t }}</p>
          }
          @case ('error') {
            <p class="note error" role="alert">{{ errorText(localError()) }}</p>
            @if (localError() === 'folder-missing' || localError() === 'no-permission') {
              <button class="btn small" type="button" (click)="chooseFolder()">
                {{ 'clan.filters.local.chooseFolder' | t }}
              </button>
            }
          }
          @case ('ok') {
            @if (localFiles().length === 0) {
              <p class="note" role="status">{{ 'clan.filters.local.empty' | t }}</p>
            } @else {
              <ul class="files">
                @for (f of localFiles(); track f.name) {
                  <li>
                    <span class="fname" [title]="f.name">{{ f.name }}</span>
                    <span class="note">{{ size(f.size) }}</span>
                    <button class="btn small primary-outline" type="button" (click)="useLocal(f.name)">
                      {{ 'clan.filters.local.use' | t }}
                    </button>
                  </li>
                }
              </ul>
            }
          }
        }
        @if (pickError(); as pe) {
          <p class="note error" role="alert">{{ pe }}</p>
        }
      </div>

      @if (draftOpen() && draft) {
        <form class="block form" (ngSubmit)="save(false)" aria-labelledby="lf-form-title">
          <strong id="lf-form-title">{{
            'clan.filters.form.file' | t: { name: draft.sourceName, size: size(draftBytes()) }
          }}</strong>

          @if (api.ownFilters().length > 0) {
            <label class="fld">
              <span>{{ 'clan.filters.form.target' | t }}</span>
              <select name="target" [ngModel]="targetFilterId()" (ngModelChange)="selectTarget($event)">
                <option value="">{{ 'clan.filters.form.targetNew' | t }}</option>
                @for (f of api.ownFilters(); track f.id) {
                  <option [value]="f.id">{{ 'clan.filters.form.targetRevision' | t: { title: f.title } }}</option>
                }
              </select>
            </label>
          }
          <label class="fld">
            <span>{{ 'clan.filters.form.title' | t }}</span>
            <input name="title" maxlength="80" [(ngModel)]="draft.title" [disabled]="targetFilterId() !== ''" />
          </label>
          <div class="two">
            <label class="fld">
              <span>{{ 'clan.filters.form.version' | t }}</span>
              <input name="version" maxlength="32" [(ngModel)]="draft.filterVersion" />
            </label>
            <label class="fld">
              <span>{{ 'clan.filters.form.patch' | t }}</span>
              <input name="patch" maxlength="32" [(ngModel)]="draft.patch" />
            </label>
          </div>
          <p class="note">{{ 'clan.filters.form.versionHint' | t }}</p>
          <div class="two">
            <label class="fld">
              <span>{{ 'clan.filters.form.league' | t }}</span>
              <input
                name="league"
                maxlength="64"
                list="lf-leagues"
                [(ngModel)]="draft.league"
                [disabled]="draft.allLeagues"
              />
              <datalist id="lf-leagues">
                @for (l of leagueOptions(); track l) {
                  <option [value]="l"></option>
                }
              </datalist>
            </label>
            <label class="chk">
              <input type="checkbox" name="all" [(ngModel)]="draft.allLeagues" />
              <span>{{ 'clan.filters.form.allLeagues' | t }}</span>
            </label>
          </div>
          <label class="fld">
            <span>{{ 'clan.filters.form.description' | t }}</span>
            <input name="desc" maxlength="300" [(ngModel)]="draft.description" [disabled]="targetFilterId() !== ''" />
          </label>
          <label class="chk">
            <input type="checkbox" name="third" [(ngModel)]="draft.thirdParty" />
            <span>{{ 'clan.filters.form.thirdParty' | t }}</span>
          </label>
          <label class="fld">
            <span>{{ 'clan.filters.form.credits' | t }}</span>
            <input name="credits" maxlength="200" [(ngModel)]="draft.credits" />
          </label>
          @if (draft.thirdParty) {
            <label class="chk">
              <input type="checkbox" name="redistribute" [(ngModel)]="draft.redistributionConfirmed" />
              <span>{{ 'clan.filters.form.redistribute' | t }}</span>
            </label>
          }
          @if (issues().length > 0) {
            <ul class="issues" role="alert">
              @for (i of issues(); track i) {
                <li>{{ 'clan.filters.issue.' + i | t }}</li>
              }
            </ul>
          }
          @if (formError(); as fe) {
            <p class="note error" role="alert">{{ fe }}</p>
          }
          <div class="row">
            <button class="btn small primary" type="submit" [disabled]="busy()">
              {{ 'clan.filters.form.savePrivate' | t }}
            </button>
            @if (api.activeClan(); as clan) {
              <button class="btn small primary-outline" type="button" [disabled]="busy()" (click)="save(true)">
                {{ 'clan.filters.form.saveShare' | t: { clan: clanLabel(clan) } }}
              </button>
            }
            <button class="btn small" type="button" (click)="cancelDraft()">
              {{ 'clan.filters.form.cancel' | t }}
            </button>
          </div>
        </form>
      }

      @if (notice(); as n) {
        <p class="note ok" role="status">{{ n }}</p>
      }
      @if (libError(); as le) {
        <p class="note error" role="alert">{{ le }}</p>
      }

      <div class="block">
        <strong>{{ 'clan.filters.lib.title' | t }}</strong>
        @if (api.ownFilters().length === 0) {
          <p class="note" role="status">{{ 'clan.filters.lib.empty' | t }}</p>
        }
        <ul class="lib">
          @for (f of api.ownFilters(); track f.id) {
            <li>
              <div class="row head">
                <strong>{{ f.title }}</strong>
                <span class="spacer"></span>
                <button class="btn small danger-outline" type="button" (click)="remove(f)">
                  <app-icon name="trash" [size]="13" /> {{ 'clan.filters.lib.delete' | t }}
                </button>
              </div>
              @if (latest(f); as r) {
                <p class="note">{{ revisionText(r) }}</p>
              }
              @for (c of api.clans(); track c.id) {
                <div class="row clan-row">
                  @switch (shareState(f, c.id)) {
                    @case ('none') {
                      <span class="note">{{ 'clan.filters.lib.private' | t: { clan: clanLabel(c) } }}</span>
                      <button class="btn small primary-outline" type="button" (click)="share(f, c)">
                        {{ 'clan.filters.lib.share' | t: { clan: clanLabel(c) } }}
                      </button>
                    }
                    @default {
                      <span class="note ok">{{
                        'clan.filters.lib.shared'
                          | t: { clan: clanLabel(c), revision: sharedRevisionNumber(f, c.id) ?? 0 }
                      }}</span>
                      @if (shareState(f, c.id) === 'older' && latest(f); as r) {
                        <button class="btn small primary-outline" type="button" (click)="share(f, c)">
                          {{ 'clan.filters.lib.publishLatest' | t: { revision: r.revision } }}
                        </button>
                      }
                      <button class="btn small" type="button" (click)="unshare(f, c)">
                        {{ 'clan.filters.lib.unshare' | t }}
                      </button>
                    }
                  }
                </div>
              } @empty {
                <p class="note">{{ 'clan.filters.lib.noClan' | t }}</p>
              }
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
    .panel {
      background: var(--panel);
      border: 1px solid var(--line-2);
      border-radius: 12px;
      padding: 18px 20px;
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
    .block {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px 0;
      border-top: 1px solid var(--line-2);
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .row.head {
      justify-content: space-between;
    }
    .spacer {
      flex: 1;
    }
    .note {
      margin: 0;
      font-size: var(--fs-xs);
      color: var(--text-2);
      line-height: 1.4;
    }
    .note.error {
      color: var(--danger);
    }
    .note.ok {
      color: var(--ok);
    }
    .note.folder {
      overflow-wrap: anywhere;
    }
    .files,
    .lib {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .files li {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border: 1px solid var(--line-2);
      border-radius: 8px;
    }
    .fname {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--fs-sm);
    }
    .lib li {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px;
      border: 1px solid var(--line-2);
      border-radius: 10px;
      background: var(--panel-2);
    }
    .clan-row {
      justify-content: space-between;
    }
    .form {
      border: 1px solid var(--copper-dim);
      border-radius: 10px;
      padding: 12px;
    }
    .fld {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: var(--fs-xs);
      color: var(--text-2);
      flex: 1;
      min-width: 140px;
    }
    .fld input,
    .fld select {
      padding: 6px 9px;
      font-size: var(--fs-sm);
    }
    .two {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      align-items: flex-end;
    }
    .chk {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
      color: var(--text-2);
      cursor: pointer;
    }
    .issues {
      margin: 0;
      padding-left: 18px;
      font-size: var(--fs-xs);
      color: var(--danger);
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
    .btn.danger-outline {
      border-color: rgba(236, 106, 90, 0.4);
      color: var(--danger);
    }
    .btn[disabled] {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn:focus-visible,
    select:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--copper-2);
      outline-offset: 2px;
    }
  `,
})
export class LootFiltersPanelComponent {
  protected api = inject(SocialApiService);
  private tracker = inject(SessionTrackerService);
  private i18n = inject(I18n);

  protected readonly localState = signal<'idle' | 'loading' | 'ok' | 'error'>('idle');
  protected readonly localFiles = signal<LocalFilterFile[]>([]);
  protected readonly localFolder = signal<string | null>(null);
  protected readonly localError = signal<FilterErrorCode | null>(null);
  /** Error of reading/choosing a file (kept apart from the folder listing state). */
  protected readonly pickError = signal<string | null>(null);

  protected draft: FilterDraft | null = null;
  protected readonly draftOpen = signal(false);
  protected readonly draftBytes = signal(0);
  protected readonly targetFilterId = signal('');
  protected readonly issues = signal<DraftIssue[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly notice = signal<string | null>(null);
  protected readonly libError = signal<string | null>(null);

  protected readonly shareState = shareState;
  protected readonly sharedRevisionNumber = sharedRevisionNumber;

  protected readonly leagueOptions = computed(() => {
    const set = new Set<string>([this.tracker.league(), ...this.api.leagues()]);
    set.delete('');
    set.delete('all');
    return [...set];
  });

  constructor() {
    void this.refreshLocal();
    void this.api.loadOwnFilters();
  }

  protected size(n: number): string {
    return formatBytes(n);
  }

  protected latest(f: OwnLootFilter): LootFilterRevision | null {
    return latestRevision(f);
  }

  protected clanLabel(c: ClanInfo): string {
    return c.tag ? `[${c.tag}] ${c.name}` : c.name;
  }

  protected errorText(code: FilterErrorCode | null): string {
    return this.i18n.t(filterErrorKey(code ?? 'io'));
  }

  protected revisionText(r: LootFilterRevision): string {
    const base = this.i18n.t('clan.filters.lib.latest', {
      version: r.filterVersion,
      revision: r.revision,
      league: r.league || this.i18n.t('clan.filters.lib.allLeagues'),
      size: formatBytes(r.sizeBytes),
    });
    return r.patch ? `${base} · ${this.i18n.t('clan.filters.lib.patch', { patch: r.patch })}` : base;
  }

  protected async refreshLocal(): Promise<void> {
    this.localState.set('loading');
    this.localError.set(null);
    const r = await bridge.filters.list();
    if (r.ok) {
      this.localFiles.set(r.files);
      this.localFolder.set(r.folder);
      this.localState.set('ok');
    } else {
      this.localFiles.set([]);
      this.localFolder.set(r.folder ?? null);
      this.localError.set(r.code);
      this.localState.set('error');
    }
  }

  protected async chooseFolder(): Promise<void> {
    this.pickError.set(null);
    const r = await bridge.filters.chooseFolder();
    if (r.ok) {
      await this.refreshLocal();
    } else if (r.code !== 'canceled') {
      this.pickError.set(this.errorText(r.code));
    }
  }

  protected async useLocal(name: string): Promise<void> {
    this.pickError.set(null);
    const r = await bridge.filters.read(name);
    if (r.ok) this.openDraft(r.name, r.content, r.sizeBytes);
    else this.pickError.set(this.errorText(r.code));
  }

  protected async pickFile(): Promise<void> {
    this.pickError.set(null);
    const r = await bridge.filters.pick();
    if (r.ok) this.openDraft(r.name, r.content, r.sizeBytes);
    else if (r.code !== 'canceled') this.pickError.set(this.errorText(r.code));
  }

  private openDraft(name: string, content: string, bytes: number): void {
    this.draft = {
      ...emptyDraft(this.tracker.league()),
      title: suggestTitle(name),
      content,
      sourceName: name,
    };
    this.draftBytes.set(bytes);
    this.targetFilterId.set('');
    this.issues.set([]);
    this.formError.set(null);
    this.notice.set(null);
    this.libError.set(null);
    this.draftOpen.set(true);
  }

  protected cancelDraft(): void {
    this.draft = null;
    this.draftOpen.set(false);
    this.issues.set([]);
    this.formError.set(null);
  }

  /** Choosing an existing filter makes this file a new revision of it; its details are pre-filled. */
  protected selectTarget(id: string): void {
    this.targetFilterId.set(id);
    const d = this.draft;
    const f = this.api.ownFilters().find((x) => x.id === id);
    if (!d || !f) return;
    d.title = f.title;
    d.description = f.description;
    const r = latestRevision(f);
    if (r) {
      d.league = r.league;
      d.allLeagues = r.league === '';
      d.patch = r.patch;
      d.credits = r.credits;
      d.thirdParty = r.thirdParty;
    }
  }

  protected async save(share: boolean): Promise<void> {
    const d = this.draft;
    if (!d || this.busy()) return;
    const problems = validateDraft(d, share ? 'share' : 'private');
    this.issues.set(problems);
    this.formError.set(null);
    if (problems.length) return;
    const clan = share ? this.api.activeClan() : null;
    if (share && !clan) return;

    this.busy.set(true);
    try {
      const target = this.targetFilterId() || null;
      const saved = await this.api.saveFilter(d, target);
      if (!saved.ok) {
        this.formError.set(saved.error);
        return;
      }
      const confirmed = d.redistributionConfirmed;
      this.cancelDraft();
      this.libError.set(null);
      if (!clan) {
        this.notice.set(this.i18n.t(target ? 'clan.filters.saved.revision' : 'clan.filters.saved.private'));
        return;
      }
      const shared = await this.api.shareFilter(saved.data.id, clan.id, confirmed);
      if (shared.ok) {
        this.notice.set(this.i18n.t('clan.filters.saved.shared', { clan: this.clanLabel(clan) }));
      } else {
        // The filter is already safe in the private library; only the sharing failed.
        this.notice.set(this.i18n.t(target ? 'clan.filters.saved.revision' : 'clan.filters.saved.private'));
        this.libError.set(shared.error);
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async share(f: OwnLootFilter, clan: ClanInfo): Promise<void> {
    this.notice.set(null);
    this.libError.set(null);
    const rev = latestRevision(f);
    let confirmed = false;
    if (rev?.thirdParty) {
      if (!confirm(this.i18n.t('clan.filters.lib.redistributeAsk'))) return;
      confirmed = true;
    }
    const r = await this.api.shareFilter(f.id, clan.id, confirmed);
    if (r.ok) this.notice.set(this.i18n.t('clan.filters.lib.sharedDone', { clan: this.clanLabel(clan) }));
    else this.libError.set(r.error);
  }

  protected async unshare(f: OwnLootFilter, clan: ClanInfo): Promise<void> {
    this.notice.set(null);
    this.libError.set(null);
    const r = await this.api.unshareFilter(f.id, clan.id);
    if (r.ok) this.notice.set(this.i18n.t('clan.filters.lib.unsharedDone', { clan: this.clanLabel(clan) }));
    else this.libError.set(r.error);
  }

  protected async remove(f: OwnLootFilter): Promise<void> {
    if (!confirm(this.i18n.t('clan.filters.lib.deleteAsk'))) return;
    this.notice.set(null);
    this.libError.set(null);
    const r = await this.api.deleteFilter(f.id);
    if (r.ok) this.notice.set(this.i18n.t('clan.filters.lib.deletedDone'));
    else this.libError.set(r.error);
  }
}
