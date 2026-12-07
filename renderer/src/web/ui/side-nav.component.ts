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
  /** i18n key of a small section title shown above the first item of each section (optional). */
  section?: string;
  /** Picture shown instead of the icon (e.g. a game item); optional. */
  image?: string;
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
  host: { '[class.collapsed]': 'collapsed()', '[class.one-line]': 'oneLine() && !collapsed()' },
})
export class SideNavComponent {
  /** i18n key of the small title on top. */
  readonly title = input.required<string>();
  readonly items = input.required<readonly SideNavItem[]>();
  readonly active = input<string>('');
  /** Labels on one line, cut with "…" (full name on hover); off = long labels wrap (Regex, Tools, Economy). */
  readonly oneLine = input(false);
  readonly select = output<string>();

  /** The item starts a new section (its title is shown above it). */
  protected startsSection(index: number): boolean {
    const list = this.items();
    const section = list[index]?.section;
    return !!section && section !== list[index - 1]?.section;
  }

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
