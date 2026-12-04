// Settings screen (the only place with settings; the other tabs have none): the sections menu and the open section. Each section is its own part (settings-*.component);
// what they share lives in settings.state.ts and the common look in settings-sections.scss.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { ItemSettingsComponent } from '../item-check/item-settings.component';
import { CampaignSettingsComponent } from '../leveling/campaign-settings.component';
import { MapsSettingsComponent } from '../map-check/maps-settings.component';
import { RegexSettingsComponent } from '../stash-search/regex-settings.component';
import { SECTIONS, SUPPORT_SECTION, type Section, SettingsState } from './settings.state';
import { SettingsAppearanceComponent } from './settings-appearance.component';
import { SettingsGameComponent } from './settings-game.component';
import { SettingsHotkeysComponent } from './settings-hotkeys.component';
import { SettingsOverlaysComponent } from './settings-overlays.component';
import { SettingsPriceComponent } from './settings-price.component';
import { SettingsPobComponent } from './settings-pob.component';
import { SettingsObsComponent } from './settings-obs.component';
import { SettingsBehaviorComponent } from './settings-behavior.component';
import { SettingsVersionComponent } from './settings-version.component';
import { SettingsAboutComponent } from './settings-about.component';
import { SettingsSupportComponent } from './settings-support.component';

@Component({
  selector: 'app-settings',
  imports: [
    TPipe,
    IconComponent,
    ItemSettingsComponent,
    CampaignSettingsComponent,
    RegexSettingsComponent,
    MapsSettingsComponent,
    SettingsAppearanceComponent,
    SettingsGameComponent,
    SettingsHotkeysComponent,
    SettingsOverlaysComponent,
    SettingsPriceComponent,
    SettingsPobComponent,
    SettingsObsComponent,
    SettingsBehaviorComponent,
    SettingsVersionComponent,
    SettingsAboutComponent,
    SettingsSupportComponent,
  ],
  providers: [SettingsState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  protected readonly state = inject(SettingsState);
  protected readonly sections = SECTIONS;
  protected readonly support = SUPPORT_SECTION;
  private router = inject(Router);

  constructor() {
    // Links like the red (!) button (?s=hotkeys) or the PoB2 tab (?s=pob) open their section, even with Settings already open.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      const s = /[?&]s=([a-z]+)/.exec(location.hash)?.[1];
      if (s && SECTIONS.some((x) => x.id === s)) this.state.section.set(s as Section);
    });
  }
}
