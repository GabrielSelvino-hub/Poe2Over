import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';
import { GITHUB_URL } from '../background/channel.service';

@Component({
  selector: 'app-settings-about',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-about.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsAboutComponent {
  protected readonly state = inject(SettingsState);
  protected readonly repoUrl = GITHUB_URL;
  /** Third-party credits and licenses live only in NOTICE.md. */
  protected readonly noticeUrl = `${GITHUB_URL}/blob/main/NOTICE.md`;
  /** What the app never does (one line each). */
  protected readonly safetyItems = ['about.no.memory', 'about.no.inject', 'about.no.screen', 'about.no.automation'];
}
