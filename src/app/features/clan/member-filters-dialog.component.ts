import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { bridge, type FilterErrorCode, type FilterInstallRequest } from '../../core/bridge';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import {
  canOfferFallback,
  filterErrorKey,
  formatBytes,
  gameListName,
  type ClanLootFilter,
} from './loot-filters';
import { SocialApiService } from './social-api.service';

type InstallState =
  | { kind: 'busy' }
  | { kind: 'done'; text: string }
  | { kind: 'error'; text: string; fallback: boolean };

/**
 * "Filtros" of a clan member: only what that player published in the ACTIVE clan (the server checks membership).
 * "Baixar e instalar" downloads the revision and hands it to the main process, which copies it to the PoE 2 folder
 * as a NEW file. Nothing is overwritten or activated: the player still selects the filter inside the game.
 */
@Component({
  selector: 'app-member-filters-dialog',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="flt-dlg"
      aria-labelledby="flt-dlg-title"
      (close)="onClosed()"
      (pointerdown)="onPointerDown($event)"
      (click)="onBackdrop($event)"
    >
      <header class="dlg-head">
        <div>
          <h3 id="flt-dlg-title">{{ 'clan.filters.member.title' | t: { name: memberName() } }}</h3>
          <p class="muted small">{{ 'clan.filters.member.hint' | t }}</p>
        </div>
        <button
          class="icon-btn dlg-close"
          type="button"
          [attr.aria-label]="'clan.members.close' | t"
          [title]="'clan.members.close' | t"
          (click)="close()"
        >
          <app-icon name="close" [size]="20" />
        </button>
      </header>

      <div class="dlg-body">
        @switch (loadState()) {
          @case ('loading') {
            <p class="muted" role="status">{{ 'clan.filters.member.loading' | t }}</p>
          }
          @case ('error') {
            <p class="muted" role="status">{{ 'clan.filters.member.loadError' | t }}</p>
          }
          @default {
            @if (filters().length === 0) {
              <p class="muted" role="status">{{ 'clan.filters.member.empty' | t }}</p>
            }
            <ul class="list">
              @for (f of filters(); track f.filterId) {
                <li class="item">
                  <div class="row">
                    <strong class="ftitle">{{ f.title }}</strong>
                    <span class="spacer"></span>
                    <button
                      class="btn small primary"
                      type="button"
                      [disabled]="stateOf(f.filterId)?.kind === 'busy'"
                      (click)="install(f)"
                    >
                      <app-icon name="download" [size]="14" />
                      {{
                        (stateOf(f.filterId)?.kind === 'busy'
                          ? 'clan.filters.member.installing'
                          : 'clan.filters.member.install'
                        ) | t
                      }}
                    </button>
                  </div>
                  <p class="muted small">{{ metaText(f) }}</p>
                  @if (f.description) {
                    <p class="small">{{ f.description }}</p>
                  }
                  @if (f.revision.credits) {
                    <p class="muted small">
                      {{ 'clan.filters.member.credits' | t: { credits: f.revision.credits } }}
                    </p>
                  }
                  <p class="muted small">
                    {{ 'clan.filters.member.published' | t: { date: dateText(f.publishedAt) } }}
                  </p>

                  @if (stateOf(f.filterId); as st) {
                    @if (st.kind === 'done') {
                      <p class="ok" role="status">{{ st.text }}</p>
                    } @else if (st.kind === 'error') {
                      <p class="err" role="alert">{{ st.text }}</p>
                      @if (st.fallback) {
                        <p class="muted small">{{ 'clan.filters.install.fallback' | t }}</p>
                        <div class="row">
                          <button class="btn small" type="button" (click)="chooseFolderAndRetry(f)">
                            <app-icon name="folder" [size]="14" />
                            {{ 'clan.filters.install.chooseFolder' | t }}
                          </button>
                          <button class="btn small" type="button" (click)="saveAs(f)">
                            {{ 'clan.filters.install.saveAs' | t }}
                          </button>
                        </div>
                      }
                    }
                  }
                </li>
              }
            </ul>
          }
        }
      </div>
    </dialog>
  `,
  styles: `
    .flt-dlg {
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
    .flt-dlg[open] {
      display: flex;
      flex-direction: column;
    }
    .flt-dlg::backdrop {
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
    .dlg-head p {
      margin: 0;
    }
    .dlg-body {
      overflow: auto;
      padding: 4px 16px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: 0;
    }
    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 12px;
      border: 1px solid var(--line-2);
      border-radius: 10px;
      background: var(--panel-2);
    }
    .item p {
      margin: 0;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .spacer {
      flex: 1;
    }
    .ftitle {
      overflow-wrap: anywhere;
    }
    .muted {
      color: var(--muted);
    }
    .small {
      font-size: var(--fs-xs);
      line-height: 1.4;
    }
    .ok {
      color: var(--ok);
      font-size: var(--fs-xs);
      line-height: 1.4;
      margin: 0;
    }
    .err {
      color: var(--danger);
      font-size: var(--fs-xs);
      line-height: 1.4;
      margin: 0;
    }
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
    .btn[disabled] {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn:focus-visible,
    .icon-btn:focus-visible {
      outline: 2px solid var(--copper-2);
      outline-offset: 2px;
    }
  `,
})
export class MemberFiltersDialogComponent {
  private api = inject(SocialApiService);
  private i18n = inject(I18n);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly memberName = signal('');
  protected readonly loadState = signal<'loading' | 'ok' | 'error'>('loading');
  protected readonly filters = signal<ClanLootFilter[]>([]);
  private readonly states = signal<Record<string, InstallState>>({});
  /** Last downloaded revision per filter, kept so "choose folder" can retry without downloading again. */
  private readonly pending = new Map<string, FilterInstallRequest>();

  private opener: HTMLElement | null = null;
  private loadToken = 0;
  private downOutside = false;

  /** Opens the dialog for a member and loads what they published in the active clan. */
  open(member: { userId: string; displayName: string }, opener: HTMLElement | null): void {
    this.opener = opener;
    this.memberName.set(member.displayName);
    this.filters.set([]);
    this.states.set({});
    this.pending.clear();
    this.loadState.set('loading');
    this.dlg().nativeElement.showModal();
    void this.load(member.userId);
  }

  protected close(): void {
    this.dlg().nativeElement.close();
  }

  protected onClosed(): void {
    // Ignore a load that is still running for this member.
    this.loadToken++;
    this.pending.clear();
    this.opener?.focus();
    this.opener = null;
  }

  private async load(userId: string): Promise<void> {
    const token = ++this.loadToken;
    const r = await this.api.loadMemberFilters(userId);
    if (token !== this.loadToken) return;
    if (r.ok) {
      this.filters.set(r.data);
      this.loadState.set('ok');
    } else {
      this.loadState.set('error');
    }
  }

  protected stateOf(id: string): InstallState | undefined {
    return this.states()[id];
  }

  private setState(id: string, s: InstallState | null): void {
    this.states.update((m) => {
      const next = { ...m };
      if (s) next[id] = s;
      else delete next[id];
      return next;
    });
  }

  protected metaText(f: ClanLootFilter): string {
    const r = f.revision;
    const base = this.i18n.t('clan.filters.member.meta', {
      version: r.filterVersion,
      revision: r.revision,
      league: r.league || this.i18n.t('clan.filters.lib.allLeagues'),
      size: formatBytes(r.sizeBytes),
    });
    return r.patch
      ? `${base} · ${this.i18n.t('clan.filters.lib.patch', { patch: r.patch })}`
      : base;
  }

  protected dateText(iso: string): string {
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? '—' : new Date(ms).toLocaleDateString(this.i18n.locale());
  }

  private failText(code: FilterErrorCode | string): string {
    return this.i18n.t(filterErrorKey(code));
  }

  /** Downloads the published revision (the server re-checks membership) and installs it as a new file. */
  protected async install(f: ClanLootFilter): Promise<void> {
    if (this.stateOf(f.filterId)?.kind === 'busy') return;
    this.setState(f.filterId, { kind: 'busy' });
    const dl = await this.api.downloadFilter(f.filterId);
    if (!dl.ok) {
      this.setState(f.filterId, {
        kind: 'error',
        text: dl.error || this.failText('io'),
        fallback: false,
      });
      return;
    }
    const req: FilterInstallRequest = {
      title: dl.data.filter.title,
      version: dl.data.filter.revision.filterVersion,
      content: dl.data.content,
      sha256: dl.data.filter.revision.sha256,
    };
    this.pending.set(f.filterId, req);
    await this.runInstall(f.filterId, req, false);
  }

  private async runInstall(id: string, req: FilterInstallRequest, saveAs: boolean): Promise<void> {
    this.setState(id, { kind: 'busy' });
    const r = saveAs ? await bridge.filters.saveAs(req) : await bridge.filters.install(req);
    if (r.ok) {
      const name = gameListName(r.fileName);
      const key =
        r.status === 'already'
          ? 'clan.filters.install.already'
          : r.status === 'saved'
            ? 'clan.filters.install.saved'
            : 'clan.filters.install.ok';
      this.setState(id, { kind: 'done', text: this.i18n.t(key, { name }) });
      return;
    }
    if (r.code === 'canceled') {
      // The player closed a dialog: not an error, just go back to the idle button.
      this.setState(id, null);
      return;
    }
    this.setState(id, {
      kind: 'error',
      text: this.failText(r.code),
      fallback: canOfferFallback(r.code),
    });
  }

  /** The game's folder was not found or not writable: let the player pick it, then try again. */
  protected async chooseFolderAndRetry(f: ClanLootFilter): Promise<void> {
    const req = this.pending.get(f.filterId);
    if (!req) return this.install(f);
    const r = await bridge.filters.chooseFolder();
    if (r.ok) {
      await this.runInstall(f.filterId, req, false);
    } else if (r.code !== 'canceled') {
      this.setState(f.filterId, { kind: 'error', text: this.failText(r.code), fallback: true });
    }
  }

  protected async saveAs(f: ClanLootFilter): Promise<void> {
    const req = this.pending.get(f.filterId);
    if (!req) return this.install(f);
    await this.runInstall(f.filterId, req, true);
  }

  protected onPointerDown(ev: PointerEvent): void {
    this.downOutside = this.isOutside(ev);
  }

  /** Click on the dark backdrop (press and release outside the box) closes the dialog. */
  protected onBackdrop(ev: MouseEvent): void {
    const outside = this.downOutside && this.isOutside(ev);
    this.downOutside = false;
    if (outside) this.close();
  }

  private isOutside(ev: MouseEvent): boolean {
    const el = this.dlg().nativeElement;
    if (ev.target !== el) return false;
    const r = el.getBoundingClientRect();
    return (
      ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom
    );
  }
}
