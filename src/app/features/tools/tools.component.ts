import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { NAV_SETTINGS_PATH, NavVisibilityService } from '../../core/nav-visibility.service';
import { TPipe } from '../../core/i18n/i18n';
import { CraftDataService } from '../craft/craft-data.service';
import { ToolsService } from './tools.service';
import { IconComponent } from '../../shared/icon.component';
import { ComingSoonComponent } from './coming-soon.component';
import { MacrosComponent } from '../macros/macros.component';
import { AlarmsComponent } from '../alarms/alarms.component';
import { CraftComponent } from '../craft/craft.component';
import { NotesComponent } from '../notes/notes.component';
import { TradesComponent } from './trades.component';

type Tab = 'alarm' | 'notes' | 'trades' | 'macros' | 'craft' | 'profit';
const TAB_IDS: Tab[] = ['macros', 'craft', 'profit', 'alarm', 'notes', 'trades'];

/** Tools tab: side menu (as in Settings) with Macros, Craft, Profit Calculator, Alarms, Notes and Trades. Opens on one of them with ?tab=alarm etc. */
@Component({
  selector: 'app-tools',
  imports: [
    TPipe,
    IconComponent,
    AlarmsComponent,
    CraftComponent,
    NotesComponent,
    TradesComponent,
    MacrosComponent,
    ComingSoonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tools.component.html',
  styleUrl: './tools.component.scss',
})
export class ToolsComponent {
  /** Instantiates the service here too so the alarms show on the tab card. */
  protected tools = inject(ToolsService);

  private readonly visibility = inject(NavVisibilityService);
  private readonly router = inject(Router);
  protected readonly settingsPath = NAV_SETTINGS_PATH;

  /** Sub-tab asked for (click or ?tab=); it may be hidden, so `tab` is what is actually shown. */
  private readonly requested = signal<Tab>('macros');
  protected readonly tabs = computed(() =>
    this.visibility
      .visibleTools()
      .map((t) => ({ id: t.id as Tab, icon: t.icon as string, title: t.label as string })),
  );
  /** Requested sub-tab if visible, otherwise the first visible one; null = all hidden (empty state). */
  protected readonly tab = computed<Tab | null>(() => {
    const list = this.tabs();
    return list.find((t) => t.id === this.requested())?.id ?? list[0]?.id ?? null;
  });

  protected select(id: Tab): void {
    this.requested.set(id);
  }

  protected openSettings(): void {
    void this.router.navigateByUrl(this.settingsPath);
  }

  constructor() {
    // Craft icons and prices start arriving as soon as the Tools tab opens (Craft is usually the next tab).
    inject(CraftDataService).loadPrices();
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const t = p.get('tab') as Tab | null;
        if (t && TAB_IDS.includes(t)) this.requested.set(t);
      });
  }
}
