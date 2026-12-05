import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ConfigService } from '../core/config.service';
import { NavVisibilityService } from '../core/nav-visibility.service';
import { bridge } from '../core/bridge';
import { HelpService } from '../core/help.service';
import { HudSyncService } from '../features/campaign/hud-sync.service';
import { I18n, TPipe } from '../core/i18n/i18n';
import { LevelService } from '../features/campaign/level.service';
import { LogWatcherService } from '../core/log-watcher.service';
import { TimerService } from '../features/campaign/timer.service';
import { MapTrackerService } from '../features/maps/map-tracker.service';
import { SessionTrackerService } from '../features/clan/session-tracker.service';
import { SocialApiService } from '../features/clan/social-api.service';
import { ToolsService } from '../features/tools/tools.service';
import { UpdateService } from '../core/update.service';
import { WidgetSyncService } from '../features/tools/widget-sync.service';
import { IconComponent } from '../shared/icon.component';
import { EmblemComponent } from '../shared/emblem.component';
import { HelpDialogComponent } from '../shared/help-dialog.component';
import { IntroComponent } from '../shared/intro.component';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TPipe,
    IconComponent,
    EmblemComponent,
    IntroComponent,
    HelpDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  protected log = inject(LogWatcherService);
  protected timer = inject(TimerService);
  protected level = inject(LevelService);
  protected updates = inject(UpdateService);
  protected i18n = inject(I18n);
  protected help = inject(HelpService);
  private router = inject(Router);

  /** Text key of the red warning (!) next to help; empty = no problem (the button disappears). */
  protected readonly problem = computed(() => {
    const e = this.log.env();
    if (e.gameElevated) return 'alert.admin';
    if (e.hotkeyConflicts?.length) return 'alert.hotkeys';
    if (e.gameMissing) return 'alert.nogame';
    return '';
  });

  protected openProblem(): void {
    void this.router.navigateByUrl('/configuracoes?s=hotkeys');
  }
  /** Instantiated here so the alarms keep counting (and ringing) even without opening the tab. */
  private readonly tools = inject(ToolsService);
  /** Publishes the alarms and pinned notes to the overlays over the game. */
  private readonly widgetSync = inject(WidgetSyncService);
  /** Records the map runs (Atlas) all the time, even without opening the tab. */
  private readonly mapTracker = inject(MapTrackerService);
  /** Records play sessions, global deaths, /played and /deaths all the time. */
  private readonly sessionTracker = inject(SessionTrackerService);
  /** Connects cloud sync and olhoopoeaee:// deep links at startup. */
  private readonly socialApi = inject(SocialApiService);

  private readonly visibility = inject(NavVisibilityService);
  private readonly config = inject(ConfigService);
  private readonly url = signal(this.router.url);

  /** Visible top-bar tabs (Settings and Help are separate buttons and always visible). */
  protected readonly nav = this.visibility.visibleTabs;

  constructor() {
    inject(HudSyncService).init(() => void this.router.navigateByUrl('/campanha'));
    void this.socialApi.init();
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.url.set(this.router.url));
    // If the current screen gets hidden (or a deep link points to a hidden tab): next visible tab or Settings.
    // The target is always visible or Settings (never hidden), so this cannot loop.
    effect(() => {
      if (!this.config.loaded()) return;
      const to = this.visibility.redirectFor(this.url());
      if (to) void this.router.navigateByUrl(to, { replaceUrl: true });
    });
  }

  protected openRelease(url?: string): void {
    if (url) void bridge.files.openExternal(url);
  }

  protected timerReason(): string {
    const r = this.timer.pauseReason();
    return r ? this.i18n.t('timer.reason.' + r) : '';
  }
}
