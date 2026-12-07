// "Your online loot filter has a new version": known by the whole app (dot on the Loot Filter tab in the top menu).
// The main process checks when the game gets the focus back and says so only when the answer changes.
import { Injectable, signal } from '@angular/core';
import { bridge } from '../background/bridge';

@Injectable({ providedIn: 'root' })
export class LootfilterNoticeService {
  private readonly available = signal(false);
  /** The followed online filter changed after the last "Apply in game". */
  readonly updateAvailable = this.available.asReadonly();
  private started = false;

  /** Called once by the app shell: first answer from the current status, then the main process messages. */
  init(): void {
    if (this.started) return;
    this.started = true;
    bridge.lootfilter.onUpdate((s) => this.available.set(!!s?.updateAvailable));
    void bridge.lootfilter
      .status()
      .then((s) => this.set(!('error' in s) && s.updateAvailable))
      .catch(() => undefined);
  }

  /** The tab read a newer status itself (after Apply, Fetch update, Look again). */
  set(updateAvailable: boolean): void {
    this.available.set(updateAvailable);
  }
}
