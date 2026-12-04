import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { OverlaySizeKind } from '../background/models';
import { ConfigService, OVERLAY_SCALE_MAX, OVERLAY_SCALE_MIN, clampOverlayScale } from '../background/config.service';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';
import { ToolsService } from '../tools/tools.service';

const SIZE_MIN = 0.6;
const SIZE_MAX = 1.6;

@Component({
  selector: 'app-settings-overlays',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-overlays.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsOverlaysComponent {
  protected readonly state = inject(SettingsState);
  private cfg = inject(ConfigService);
  /** Alarm overlay switch (Tools › Alarms keeps it in its own storage; sound and volume stay in the Alarms tab). */
  protected readonly tools = inject(ToolsService);
  private router = inject(Router);

  protected readonly scaleMin = OVERLAY_SCALE_MIN;
  protected readonly scaleMax = OVERLAY_SCALE_MAX;
  protected readonly sizeKinds: readonly OverlaySizeKind[] = ['hud', 'alarm', 'note', 'price'];
  protected readonly sizeMin = SIZE_MIN;
  protected readonly sizeMax = SIZE_MAX;

  protected openPobTab(): void {
    void this.router.navigate(['/ferramentas'], { queryParams: { tab: 'pob' } });
  }

  protected setAlarmOverlay(ev: Event): void {
    this.tools.overlay.set((ev.target as HTMLInputElement).checked);
    this.tools.overlayClosed.set(false);
  }

  protected size(kind: OverlaySizeKind): number {
    return this.state.c().hud.sizes?.[kind] ?? 1;
  }

  /** Own size of one overlay, on top of the general size (kept between 60% and 160%). */
  protected setSize(kind: OverlaySizeKind, v: number | string): void {
    const value = Math.max(SIZE_MIN, Math.min(SIZE_MAX, Number(v) || 1));
    const sizes = { ...this.state.c().hud.sizes, [kind]: value };
    this.cfg.patch('hud', { sizes });
  }

  protected setHudScale(v: number | string): void {
    this.cfg.patch('hud', { scale: clampOverlayScale(Number(v)) });
  }
}
