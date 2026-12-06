import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CraftDataService } from '../craft/craft-data.service';
import { ToolsService } from './tools.service';
import { SideNavComponent, SideNavItem } from '../ui/side-nav.component';
import { ComingSoonComponent } from './coming-soon.component';
import { MacrosComponent } from '../macros/macros.component';
import { AlarmsComponent } from '../alarms/alarms.component';
import { CraftComponent } from '../craft/craft.component';
import { NotesComponent } from '../notes/notes.component';
import { TradesComponent } from './trades.component';
// --- slot: anoints --- (import the Anoints tab component here and add it to `imports`)
import { AnointsComponent } from '../anoints/anoints.component';

// --- slot: anoints --- (add 'anoints' to Tab and TAB_IDS)
type Tab = 'alarm' | 'notes' | 'trades' | 'macros' | 'craft' | 'anoints' | 'profit';
const TAB_IDS: Tab[] = ['macros', 'craft', 'anoints', 'profit', 'alarm', 'notes', 'trades'];

/** Tools tab: side menu (shared app-side-nav) with Macros, Craft, Profit Calculator, Alarms, Notes and Trades. Opens on one of them with ?tab=alarm etc. */
@Component({
  selector: 'app-tools',
  imports: [SideNavComponent, AlarmsComponent, CraftComponent, NotesComponent, TradesComponent, MacrosComponent, ComingSoonComponent, AnointsComponent],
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
    // --- slot: anoints --- ({ id: 'anoints', icon: ..., label: 'anoints.title' })
    { id: 'anoints', icon: 'drop', label: 'anoints.title' },
    { id: 'profit', icon: 'spark', label: 'tools.tab.profit' },
    { id: 'alarm', icon: 'timer', label: 'tools.tab.alarm' },
    { id: 'notes', icon: 'book', label: 'tools.tab.notes' },
    { id: 'trades', icon: 'swap', label: 'tools.tab.trades' },
  ];

  protected open(id: string): void {
    if (TAB_IDS.includes(id as Tab)) this.tab.set(id as Tab);
  }

  constructor() {
    const router = inject(Router);
    // Craft icons and prices start arriving as soon as the Tools tab opens (Craft is usually the next tab).
    inject(CraftDataService).loadPrices();
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const t = p.get('tab');
        // The PoB2 Upgrader is its own top tab now; old links (?tab=pob) go there, keeping the page (?sub=).
        if (t === 'pob') {
          const sub = p.get('sub');
          void router.navigate(['/upgrader'], { queryParams: sub ? { sub } : {}, replaceUrl: true });
          return;
        }
        if (t && TAB_IDS.includes(t as Tab)) this.tab.set(t as Tab);
      });
  }
}
