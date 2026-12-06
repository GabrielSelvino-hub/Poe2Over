import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { HudLayout, OverlaySizeKind } from '../background/models';
import { bridge } from '../background/bridge';
import { ConfigService, OVERLAY_SCALE_MAX, OVERLAY_SCALE_MIN, clampOverlayScale } from '../background/config.service';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { I18n, TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';
import { ToolsService } from '../tools/tools.service';
import { SettingsAppearanceComponent } from './settings-appearance.component';
import { SettingsBehaviorComponent } from './settings-behavior.component';

/** Overlay blocks that open and close (one per overlay shown over the game). */
type BlockId = 'hud' | 'item' | 'map' | 'compare' | 'price' | 'alarm' | 'note';
interface Block {
  id: BlockId;
  icon: string;
  title: string;
}

const SIZE_MIN = 0.6;
const SIZE_MAX = 1.6;
const RESTORED_MS = 1800;

/** Settings › General and interface: language and scale, app behavior, then everything shown over the game in one expandable block per overlay. */
@Component({
  selector: 'app-settings-overlays',
  imports: [TPipe, IconComponent, SelectComponent, NgTemplateOutlet, SettingsAppearanceComponent, SettingsBehaviorComponent],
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

  protected readonly blocks: Record<BlockId, Block> = {
    hud: { id: 'hud', icon: 'map', title: 'set.ov.hud' },
    item: { id: 'item', icon: 'info', title: 'set.ov.item' },
    map: { id: 'map', icon: 'compass', title: 'set.ov.map' },
    compare: { id: 'compare', icon: 'swords', title: 'set.ov.compare' },
    price: { id: 'price', icon: 'coins', title: 'set.ovSize.price' },
    alarm: { id: 'alarm', icon: 'bell', title: 'set.ovAlarm' },
    note: { id: 'note', icon: 'scroll', title: 'set.ovSize.note' },
  };
  /** Open blocks (all start closed; the player opens the ones they want to change). */
  private readonly open = signal<ReadonlySet<BlockId>>(new Set());

  protected isOpen(id: BlockId): boolean {
    // While searching every block is open, so its rows can be found.
    return this.state.searching() || this.open().has(id);
  }

  protected toggle(id: BlockId): void {
    this.open.update((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Key that opens a quick menu (Settings › Hotkeys), or a dash when it is turned off. */
  protected keyName(k: 'regexMenu' | 'macroMenu'): string {
    return this.state.c().hotkeys[k] || '—';
  }

  /** Overlay whose Restore button shows the confirmation for a moment. */
  protected readonly restored = signal<string>('');

  protected readonly posOptions = computed<SelectOption[]>(() => [
    { value: 'cursor', label: this.i18n.t('set.ov.comparePos.cursor') },
    { value: 'side', label: this.i18n.t('set.ov.comparePos.side') },
  ]);

  protected readonly layoutOptions = computed<SelectOption[]>(() => [
    { value: 'panel', label: this.i18n.t('settings.hudLayout.panel') },
    { value: 'bar', label: this.i18n.t('settings.hudLayout.bar') },
  ]);

  /** Act tracker look: the tall panel or the horizontal bar (the main process resizes the window). */
  protected setLayout(layout: HudLayout): void {
    this.cfg.patch('hud', { layout: layout === 'bar' ? 'bar' : 'panel' });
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
