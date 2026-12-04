import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfigService } from '../background/config.service';
import { pobInstallState, pobInstallText } from '../background/pob-install';
import { PobService } from '../background/pob.service';
import { I18n, TPipe } from '../i18n/i18n';
import { HotkeyFieldComponent } from '../ui/hotkey-field.component';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { SettingsState } from './settings.state';

/** Settings › PoB2 comparer: the in-game card, its hotkey and position, and where Path of Building 2 is installed. */
@Component({
  selector: 'app-settings-pob',
  imports: [TPipe, IconComponent, SelectComponent, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-pob.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsPobComponent {
  protected readonly state = inject(SettingsState);
  protected readonly pob = inject(PobService);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private router = inject(Router);

  protected readonly posOptions = computed<SelectOption[]>(() => [
    { value: 'cursor', label: this.i18n.t('set.ov.comparePos.cursor') },
    { value: 'side', label: this.i18n.t('set.ov.comparePos.side') },
  ]);

  protected readonly candidateOptions = computed<SelectOption[]>(() =>
    (this.pob.discovery()?.candidates ?? []).map((c) => ({ value: c.path, label: c.display })),
  );

  protected readonly installState = computed(() => pobInstallState(this.pob));
  protected readonly installText = computed(() => pobInstallText(this.pob, this.i18n));

  constructor() {
    if (this.pob.pobConfig().pobPath && !this.pob.validation()) void this.pob.validatePath();
  }

  protected setPosition(overlayPosition: 'cursor' | 'side'): void {
    this.cfg.patch('pob', { overlayPosition });
  }

  protected openTool(): void {
    void this.router.navigate(['/ferramentas'], { queryParams: { tab: 'pob' } });
  }
}
