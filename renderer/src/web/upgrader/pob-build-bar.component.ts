// Active build bar of the Upgrader PoB2: shared by My builds, Compare item and Find upgrades, so the player always sees
// which build is in use and whether damage is worked out for maps or bosses, and can switch build from any of them.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { PobContext } from '../background/models';
import { PobService } from '../background/pob.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { barStats } from './pob-sheet';

@Component({
  selector: 'app-pob-build-bar',
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pob-build-bar.component.html',
  styleUrl: './pob-build-bar.component.scss',
})
export class PobBuildBarComponent {
  protected readonly pob = inject(PobService);
  private readonly i18n = inject(I18n);

  protected readonly buildOptions = computed<SelectOption[]>(() => this.pob.profiles().map((p) => ({ value: p.id, label: p.name })));

  protected readonly stats = computed(() => barStats(this.pob.loadedBuild(), this.i18n));

  protected selectBuild(id: string): void {
    void this.pob.selectProfile(id);
  }

  protected setContext(context: PobContext): void {
    if (this.pob.activeProfile()?.context === context) return;
    void this.pob.updatePreset({ context });
  }
}
