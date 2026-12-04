import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { CraftDataService } from '../craft/craft-data.service';
import { ToolsService } from './tools.service';
import { SideNavComponent, SideNavItem } from '../ui/side-nav.component';
import { ComingSoonComponent } from './coming-soon.component';
import { MacrosComponent } from '../macros/macros.component';
import { AlarmsComponent } from '../alarms/alarms.component';
import { CraftComponent } from '../craft/craft.component';
import { NotesComponent } from '../notes/notes.component';
import { PobBuildsComponent } from './pob-builds.component';
import { TradesComponent } from './trades.component';

type Tab = 'alarm' | 'notes' | 'trades' | 'macros' | 'craft' | 'profit' | 'pob';
const TAB_IDS: Tab[] = ['macros', 'craft', 'profit', 'pob', 'alarm', 'notes', 'trades'];

/** Tools tab: side menu (shared app-side-nav) with Macros, Craft, Profit Calculator, PoB2 comparison, Alarms, Notes and Trades. Opens on one of them with ?tab=alarm etc. */
@Component({
  selector: 'app-tools',
  imports: [SideNavComponent, AlarmsComponent, CraftComponent, NotesComponent, TradesComponent, MacrosComponent, ComingSoonComponent, PobBuildsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tools.component.html',
  styleUrl: './tools.component.scss',
})
export class ToolsComponent {
  /** Instantiates the service here too so the alarms show on the tab card. */
  protected tools = inject(ToolsService);

  protected readonly tab = signal<Tab>('macros');
  protected readonly tabs: readonly (SideNavItem & { id: Tab })[] = [
    { id: 'macros', icon: 'chat', label: 'tools.tab.macros' },
    { id: 'craft', icon: 'hammer', label: 'tools.tab.craft' },
    { id: 'profit', icon: 'spark', label: 'tools.tab.profit' },
    { id: 'pob', icon: 'swords', label: 'tools.tab.pob' },
    { id: 'alarm', icon: 'timer', label: 'tools.tab.alarm' },
    { id: 'notes', icon: 'book', label: 'tools.tab.notes' },
    { id: 'trades', icon: 'swap', label: 'tools.tab.trades' },
  ];

  protected open(id: string): void {
    if (TAB_IDS.includes(id as Tab)) this.tab.set(id as Tab);
  }

  constructor() {
    // Craft icons and prices start arriving as soon as the Tools tab opens (Craft is usually the next tab).
    inject(CraftDataService).loadPrices();
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const t = p.get('tab') as Tab | null;
        if (t && TAB_IDS.includes(t)) this.tab.set(t);
      });
  }
}
