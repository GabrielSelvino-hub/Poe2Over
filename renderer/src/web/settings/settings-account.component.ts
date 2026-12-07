// Olho O Poe Aee! — Settings › Account: generate a new recovery code for the Clan account.
import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SocialApiService } from '../clan/social-api.service';

@Component({
  selector: 'app-settings-account',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-account.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsAccountComponent implements OnDestroy {
  protected readonly social = inject(SocialApiService);

  // The plain code lives only in this signal while the section is open (leaving it clears the code).
  protected readonly rcStage = signal<'idle' | 'confirm' | 'busy' | 'shown'>('idle');
  protected readonly rcCode = signal<string | null>(null);
  protected readonly rcError = signal<string | null>(null);
  protected readonly rcCopied = signal(false);

  ngOnDestroy(): void {
    this.rcReset();
  }

  protected rcAsk(): void {
    this.rcError.set(null);
    this.rcStage.set('confirm');
  }

  protected rcReset(): void {
    this.rcStage.set('idle');
    this.rcCode.set(null);
    this.rcError.set(null);
    this.rcCopied.set(false);
  }

  protected async rcGenerate(): Promise<void> {
    if (this.rcStage() === 'busy') return;
    this.rcStage.set('busy');
    this.rcError.set(null);
    const r = await this.social.regenerateRecoveryCode();
    if (!r.ok) {
      this.rcError.set(r.error);
      this.rcStage.set('idle');
      return;
    }
    this.rcCode.set(r.code);
    this.rcStage.set('shown');
  }

  protected async rcCopy(): Promise<void> {
    const code = this.rcCode();
    if (!code) return;
    await bridge.clipboard.write(code);
    this.rcCopied.set(true);
    setTimeout(() => this.rcCopied.set(false), 2000);
  }
}
