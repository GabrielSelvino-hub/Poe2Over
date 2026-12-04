// Page header used inside a tab: optional title, underlined sub-tabs and an actions slot on the right.
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TPipe } from '../i18n/i18n';

export interface PageHeadTab {
  id: string;
  /** i18n key of the tab label. */
  label: string;
  /** Label already translated (game names); used instead of `label`. */
  text?: string;
  /** Sits apart at the right end of the tab row (e.g. History). */
  end?: boolean;
}

@Component({
  selector: 'app-page-head',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './page-head.component.html',
  styleUrl: './page-head.component.scss',
})
export class PageHeadComponent {
  /** Title already translated (it may carry game terms); empty when the top menu already names the page. */
  readonly title = input('');
  readonly tabs = input<readonly PageHeadTab[]>([]);
  readonly active = input<string>('');
  readonly select = output<string>();
}
