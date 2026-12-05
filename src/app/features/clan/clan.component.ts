import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { bridge } from '../../core/bridge';
import { NavVisibilityService } from '../../core/nav-visibility.service';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { ClanCompareComponent } from './clan-compare.component';
import { ClanInspectComponent } from './clan-inspect.component';
import { ClanLoansComponent } from './clan-loans.component';
import { ClanMembersComponent } from './clan-members.component';
import { ClanProfileComponent } from './clan-profile.component';
import { GuildStashComponent } from './guild-stash.component';
import { SocialApiService } from './social-api.service';

type ClanTab = 'members' | 'profile' | 'compare' | 'stash' | 'loans' | 'inspect';
const TAB_IDS: ClanTab[] = ['members', 'profile', 'compare', 'stash', 'loans', 'inspect'];

@Component({
  selector: 'app-clan',
  imports: [
    FormsModule,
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
  protected navVis = inject(NavVisibilityService);

  protected readonly tab = signal<ClanTab>('members');
  protected readonly compareTargetId = signal<string | null>(null);
  protected readonly inspectInitialCode = signal<string | null>(null);
  protected readonly copiedRecovery = signal(false);

  protected regName = '';
  protected regAccount = '';
  protected recoverInput = '';

  protected readonly tabs: { id: ClanTab; icon: string; title: string }[] = [
    { id: 'members', icon: 'users', title: 'clan.tab.members' },
    { id: 'profile', icon: 'shield', title: 'clan.tab.profile' },
    { id: 'compare', icon: 'scale', title: 'clan.tab.compare' },
    { id: 'stash', icon: 'chest', title: 'clan.tab.stash' },
    { id: 'loans', icon: 'handshake', title: 'clan.tab.loans' },
    { id: 'inspect', icon: 'key', title: 'clan.tab.inspect' },
  ];

  protected readonly visibleTabs = computed(() =>
    this.tabs.filter((t) => this.navVis.clanVisible(t.id)),
  );

  constructor() {
    void this.api.init();

    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const t = p.get('tab') as ClanTab | null;
        if (t && TAB_IDS.includes(t)) this.tab.set(t);
        const code = p.get('code');
        if (code) {
          this.inspectInitialCode.set(code.toUpperCase());
          this.tab.set('inspect');
        }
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
    this.compareTargetId.set(userId);
    this.tab.set('compare');
  }

  protected async copyRecovery(code: string): Promise<void> {
    await bridge.clipboard.write(code);
    this.copiedRecovery.set(true);
    setTimeout(() => this.copiedRecovery.set(false), 2000);
  }
}
