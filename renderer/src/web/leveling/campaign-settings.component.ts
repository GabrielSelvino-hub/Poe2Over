import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { LogWatcherService } from '../background/log-watcher.service';
import { SETTINGS_PANEL_STYLES } from '../ui/settings-panel.styles';

/** Campaign settings: guide and timer (the HUD is in Settings › Overlays, the hotkeys in Settings › Hotkeys). */
@Component({
  selector: 'app-campaign-settings',
  imports: [TPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: SETTINGS_PANEL_STYLES,
  template: `
    <div class="panel">
      <h3 class="set-group">{{ 'settings.guide' | t }}</h3>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.showOptionals' | t }}</span>
          <span class="d">{{ 'fs.showOptionals.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().guide.showOptionals" (change)="bool('guide', 'showOptionals', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.autoAdvance' | t }}</span>
          <span class="d">{{ 'fs.autoAdvance.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().guide.autoAdvance" (change)="bool('guide', 'autoAdvance', $event)" /></div>
      </label>

      <h3 class="set-group gap">{{ 'settings.timer' | t }}</h3>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.timerEnabled' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.enabled" (change)="bool('timer', 'enabled', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.autoStart' | t }}</span>
          <span class="d">{{ 'fs.autoStart.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.autoStart" (change)="bool('timer', 'autoStart', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseFocus' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseOnFocusLoss" (change)="bool('timer', 'pauseOnFocusLoss', $event)" /></div>
      </label>
      @if (isElectron && !log.env().focusDetection) {
        <p class="set-note warn">{{ 'settings.focusUnavailable' | t }}</p>
      }
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseAfk' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseAfk" (change)="bool('timer', 'pauseAfk', $event)" /></div>
      </label>
      <div class="set-row" [class.off]="!c().timer.pauseAfk">
        <div class="set-label">
          <span class="t">{{ 'settings.afkSeconds' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="number" min="5" max="600" class="num" [ngModel]="c().timer.afkSeconds" (change)="setAfk($any($event.target))" /></div>
      </div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseHideout' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseInHideout" (change)="bool('timer', 'pauseInHideout', $event)" /></div>
      </label>
    </div>
  `,
})
export class CampaignSettingsComponent {
  protected cfg = inject(ConfigService);
  protected log = inject(LogWatcherService);
  protected readonly isElectron = bridge.isElectron;

  protected c() {
    return this.cfg.config();
  }

  protected bool(section: 'guide' | 'timer', key: string, ev: Event): void {
    this.cfg.patch(section, { [key]: (ev.target as HTMLInputElement).checked } as never);
  }

  protected setAfk(input: HTMLInputElement): void {
    const current = this.c().timer.afkSeconds;
    const typed = input.value.trim() === '' ? NaN : Number(input.value);
    const afkSeconds = Number.isFinite(typed) ? Math.max(5, Math.min(600, Math.round(typed))) : current;
    this.cfg.patch('timer', { afkSeconds });
    // Empty or invalid text keeps the saved value: show it again (ngModel does not refresh when nothing changed).
    input.value = String(afkSeconds);
  }
}
