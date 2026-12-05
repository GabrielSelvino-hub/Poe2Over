// Loot Filter tab: the English-only notice, finding the game folder and the followed online filter, the header actions
// (search, filter, fetch update, apply) and the side menu of groups; the lists are in their own components.
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { PageHeadComponent } from '../ui/page-head.component';
import { SelectComponent, SelectOption } from '../ui/select.component';
import { SideNavComponent, SideNavItem } from '../ui/side-nav.component';
import { LootfilterChangesComponent } from './lootfilter-changes.component';
import { LootfilterSearchComponent } from './lootfilter-search.component';
import { LootfilterTiersComponent } from './lootfilter-tiers.component';
import { FilterGroup } from './lootfilter-groups';
import { LootfilterHelpComponent } from './lootfilter-help.component';
import { CHANGES, HELP, LootfilterState } from './lootfilter.state';

@Component({
  selector: 'app-lootfilter',
  imports: [TPipe, IconComponent, PageHeadComponent, SelectComponent, SideNavComponent, LootfilterTiersComponent, LootfilterSearchComponent, LootfilterChangesComponent, LootfilterHelpComponent],
  providers: [LootfilterState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lootfilter.component.html',
  styleUrl: './lootfilter.component.scss',
})
export class LootfilterComponent implements OnInit {
  private i18n = inject(I18n);
  protected readonly state = inject(LootfilterState);
  protected readonly CHANGES = CHANGES;
  protected readonly HELP = HELP;

  /** "Your changes" on top, then the filter groups by section, each with the picture of one of its items. */
  protected readonly navItems = computed<SideNavItem[]>(() => [
    { id: HELP, icon: 'help', label: 'lf.howTo' },
    { id: CHANGES, icon: 'list', label: 'lf.changes', count: this.state.view()?.intents.length ?? 0 },
    ...this.state.groups().map((g) => ({
      id: g.id,
      icon: g.icon,
      label: g.label,
      count: g.tiers.length,
      section: g.section,
      image: this.groupImage(g),
    })),
  ]);

  /** Picture of the first item of the group that has one ('' = the group icon). */
  protected groupImage(g: FilterGroup): string {
    for (const t of g.tiers) for (const b of t.bases) {
      const src = this.state.icons.get(b);
      if (src) return src;
    }
    return '';
  }

  protected readonly filterOptions = computed<SelectOption[]>(() =>
    (this.state.status()?.online ?? []).map((f) => ({ value: f.file, label: f.version ? `${f.name} (${f.version})` : f.name })),
  );

  /** "applied at 14:32" or "not applied yet". */
  protected readonly appliedText = computed(() => {
    const at = this.state.status()?.appliedAt;
    if (!at) return this.i18n.t('lf.neverApplied');
    const time = new Date(at).toLocaleTimeString(this.i18n.locale(), { hour: '2-digit', minute: '2-digit' });
    return this.i18n.t('lf.appliedAt', { time });
  });

  ngOnInit(): void {
    void this.state.start();
  }

  protected openEntry(id: string): void {
    this.state.query.set('');
    this.state.open.set(id);
  }

  protected onSearch(value: string): void {
    this.state.query.set(value);
  }
}
