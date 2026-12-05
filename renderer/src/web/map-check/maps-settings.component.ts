// Settings › Regex and maps: putting the map criteria back to the default (the waystone overlay switch is in Settings › Overlays).
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { SETTINGS_PANEL_STYLES } from '../ui/settings-panel.styles';
import { MapInfoService } from './map-info.service';

@Component({
  selector: 'app-maps-settings',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-settings.component.html',
  styles: SETTINGS_PANEL_STYLES,
})
export class MapsSettingsComponent {
  protected maps = inject(MapInfoService);
  private i18n = inject(I18n);

  protected reset(): void {
    if (confirm(this.i18n.t('map.resetConfirm'))) this.maps.resetAll();
  }
}
