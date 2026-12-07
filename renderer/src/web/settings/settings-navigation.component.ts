// Olho O Poe Aee! — Settings › Navigation: which top tabs, Tools sub-tabs and Clan sub-tabs are shown.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { CLAN_TABS, NAV_TABS, TOOL_TABS, NavVisibilityService, type ClanTabId, type NavTabId, type ToolTabId } from '../background/nav-visibility.service';

@Component({
  selector: 'app-settings-navigation',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-navigation.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsNavigationComponent {
  protected readonly navVis = inject(NavVisibilityService);
  protected readonly navTabs = NAV_TABS;
  protected readonly toolTabs = TOOL_TABS;
  protected readonly clanTabs = CLAN_TABS;

  protected setNavTab(id: NavTabId, ev: Event): void {
    this.navVis.setTab(id, (ev.target as HTMLInputElement).checked);
  }

  protected setNavTool(id: ToolTabId, ev: Event): void {
    this.navVis.setTool(id, (ev.target as HTMLInputElement).checked);
  }

  protected setNavClan(id: ClanTabId, ev: Event): void {
    this.navVis.setClan(id, (ev.target as HTMLInputElement).checked);
  }
}
