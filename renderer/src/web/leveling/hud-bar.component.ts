import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { GuideTextComponent, RewardLineComponent } from '../ui/guide-text.component';
import type { HudSnapshot } from '../background/models';
import { HudBonusComponent } from './hud-bonus.component';
import { hudKindIcon, hudTitleParts } from './hud-text';

export type HudCommand = 'prev' | 'next' | 'openRoute' | 'close';

/**
 * Act tracker as a wide, short bar (Settings › Overlays › HUD › Layout): act and area on the left, the objective
 * and bonuses on the first row, rewards, optionals, notes and destination on the second, timer and step arrows on the right.
 */
@Component({
  selector: 'app-hud-bar',
  imports: [TPipe, IconComponent, GuideTextComponent, RewardLineComponent, HudBonusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hud-bar.component.html',
  styleUrl: './hud-bar.component.scss',
})
export class HudBarComponent {
  readonly snap = input.required<HudSnapshot>();
  readonly cmd = output<HudCommand>();

  protected readonly titleParts = hudTitleParts;
  protected readonly kindIcon = hudKindIcon;
}
