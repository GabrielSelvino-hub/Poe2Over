import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { bridge } from '../../core/bridge';
import { TPipe } from '../../core/i18n/i18n';
import { CLAN_TABS, NAV_SETTINGS_PATH, NavVisibilityService, type ClanTabId } from '../../core/nav-visibility.service';
import { IconComponent } from '../../shared/icon.component';
import { ClanCompareComponent } from './clan-compare.component';
import { ClanInspectComponent } from './clan-inspect.component';
import { ClanLoansComponent } from './clan-loans.component';
import { ClanMembersComponent } from './clan-members.component';
import { ClanProfileComponent } from './clan-profile.component';
import { GuildStashComponent } from './guild-stash.component';
import { SocialApiService } from './social-api.service';

@Component({
  selector: 'app-clan',
  imports: [
    FormsModule,
    RouterLink,
    TPipe,
    IconComponent,
    ClanMembersComponent,
    ClanProfileComponent,
    ClanCompareComponent,
    GuildStashComponent,
    ClanLoansComponent,
    ClanInspectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './clan.component.html',
  styleUrl: './clan.component.scss',
})
export class ClanComponent {
  protected api = inject(SocialApiService);

  protected readonly visibility = inject(NavVisibilityService);
  protected readonly settingsPath = inject(Router).parseUrl(NAV_SETTINGS_PATH);
  protected readonly tabs = this.visibility.visibleClan;
  protected readonly selectedTab = signal<ClanTabId>('members');
  protected readonly tab = computed(() =>
    this.visibility.clanVisible(this.selectedTab()) ? this.selectedTab() : this.tabs()[0]?.id,
  );
  protected readonly compareTargetId = signal<string | null>(null);
  protected readonly inspectInitialCode = signal<string | null>(null);
  protected readonly copiedRecovery = signal(false);

  protected regName = '';
  protected regAccount = '';
  protected recoverInput = '';

  constructor() {
    void this.api.init();

    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const requested = CLAN_TABS.find((t) => t.id === p.get('tab'));
        const code = p.get('code');
        this.inspectInitialCode.set(code?.toUpperCase() ?? null);
        this.selectedTab.set(code ? 'inspect' : requested?.id ?? 'members');
      });
  }

  protected async register(): Promise<void> {
    if (this.regName.trim().length < 2) return;
    await this.api.register(this.regName, this.regAccount);
  }

  protected async recover(): Promise<void> {
    if (!this.recoverInput.trim()) return;
    const ok = await this.api.recover(this.recoverInput);
    if (ok) this.recoverInput = '';
  }

  protected openCompareWith(userId: string): void {
    if (!this.visibility.clanVisible('compare')) return;
    this.compareTargetId.set(userId);
    this.selectedTab.set('compare');
  }

  protected async copyRecovery(code: string): Promise<void> {
    await bridge.clipboard.write(code);
    this.copiedRecovery.set(true);
    setTimeout(() => this.copiedRecovery.set(false), 2000);
  }
}
