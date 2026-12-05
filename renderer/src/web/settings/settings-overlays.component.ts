import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { OverlaySizeKind } from '../background/models';
import { bridge } from '../background/bridge';
import { ConfigService, OVERLAY_SCALE_MAX, OVERLAY_SCALE_MIN, clampOverlayScale } from '../background/config.service';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { I18n, TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';
import { ToolsService } from '../tools/tools.service';

const SIZE_MIN = 0.6;
const SIZE_MAX = 1.6;
const RESTORED_MS = 1800;

/** Settings › Overlays: everything shown over the game, one block per overlay (on/off, size, position and its look). */
@Component({
  selector: 'app-settings-overlays',
  imports: [TPipe, IconComponent, SelectComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-overlays.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsOverlaysComponent {
  protected readonly state = inject(SettingsState);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  /** Alarm overlay switch (Tools › Alarms keeps it in its own storage; sound and volume stay in the Alarms tab). */
  protected readonly tools = inject(ToolsService);

  protected readonly scaleMin = OVERLAY_SCALE_MIN;
  protected readonly scaleMax = OVERLAY_SCALE_MAX;
  protected readonly sizeMin = SIZE_MIN;
  protected readonly sizeMax = SIZE_MAX;

  /** Overlay whose Restore button shows the confirmation for a moment. */
  protected readonly restored = signal<string>('');

  protected readonly posOptions = computed<SelectOption[]>(() => [
    { value: 'cursor', label: this.i18n.t('set.ov.comparePos.cursor') },
    { value: 'side', label: this.i18n.t('set.ov.comparePos.side') },
  ]);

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

  protected setOpacity(v: number | string): void {
    this.cfg.patch('hud', { opacity: Math.max(0.4, Math.min(1, Number(v))) });
  }

  protected setComparePos(overlayPosition: 'cursor' | 'side'): void {
    this.cfg.patch('pob', { overlayPosition });
  }

  /** Puts the HUD, the alarm or the note back where it starts. */
  protected resetPosition(kind: 'hud' | 'alarm' | 'note'): void {
    if (kind === 'hud') bridge.hud.resetPosition();
    else bridge.widgets.resetPosition(kind);
    this.restored.set(kind);
    setTimeout(() => this.restored.update((k) => (k === kind ? '' : k)), RESTORED_MS);
  }
}
