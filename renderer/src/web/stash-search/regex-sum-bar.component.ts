// Search summary bar at the bottom of every Create page (vendor, tablets, relics, bases): chosen items, the search, copy and save.
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';

/** One chosen item shown as a removable tag. */
export interface SumChip {
  id: string;
  /** Text already translated. */
  name: string;
  /** Equipment/type tag (stronger color). */
  eq?: boolean;
}

export type SumDone = '' | 'copy' | 'save' | 'star';

@Component({
  selector: 'app-regex-sum-bar',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-sum-bar.component.html',
  styleUrls: ['./regex-common.scss', './regex-sum-bar.component.scss'],
})
export class RegexSumBarComponent {
  /** "1 equipment · 2 modifiers" (already translated). */
  readonly count = input.required<string>();
  readonly chips = input.required<readonly SumChip[]>();
  readonly text = input.required<string>();
  readonly over = input(false);
  readonly limit = input.required<number>();
  /** How the modifiers combine (shown in Details). */
  readonly hint = input('');
  /** Extra warning shown under the bar (empty = none). */
  readonly warn = input('');
  readonly name = input('');
  readonly namePlaceholder = input('');
  readonly done = input<SumDone>('');

  readonly remove = output<string>();
  readonly nameChange = output<string>();
  readonly copy = output<void>();
  readonly save = output<boolean>();

  /** "Details": search name and how the modifiers combine. */
  protected readonly details = signal(false);
}
