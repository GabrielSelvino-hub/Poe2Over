// Side menu of a tab (Regex, Tools, Economy): title and items with icons.
// It can be collapsed to icons only; the choice is shared by every tab and remembered.
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from './icon.component';

export interface SideNavItem {
  id: string;
  /** i18n key of the label. */
  label: string;
  icon: string;
  /** Small number on the right (e.g. how many favorites). */
  count?: number;
}

const COLLAPSED_KEY = 'gde.sidenav.collapsed';

function savedCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** One choice for every side menu (Regex, Tools, Economy). */
const collapsedState = signal(savedCollapsed());

@Component({
  selector: 'app-side-nav',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './side-nav.component.html',
  styleUrl: './side-nav.component.scss',
  host: { '[class.collapsed]': 'collapsed()' },
})
export class SideNavComponent {
  /** i18n key of the small title on top. */
  readonly title = input.required<string>();
  readonly items = input.required<readonly SideNavItem[]>();
  readonly active = input<string>('');
  readonly select = output<string>();

  protected readonly collapsed = collapsedState.asReadonly();

  protected toggle(): void {
    collapsedState.update((v) => !v);
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsedState() ? '1' : '0');
    } catch {
      /* no storage: it just does not remember */
    }
  }
}
