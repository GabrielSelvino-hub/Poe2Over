import { Injectable } from '@angular/core';
import { bridge } from './bridge';

/** Only counts while the window changes: an idle window sends nothing. */
const FULL_FRAME_EVERY_MS = 10 * 60 * 1000;

/**
 * Shows this window in OBS without images: while OBS is connected and the window is on screen, records the page itself
 * (DOM + styles + changes, via rrweb) and sends the events; the OBS page replays them live. Every window of the app
 * runs it, so any screen shows up in OBS exactly as it is. Only turns on on demand (the main process says so).
 */
@Injectable({ providedIn: 'root' })
export class ObsAppViewService {
  private stop: (() => void) | undefined;
  /** Current OBS intent (on/off): it counts even if it arrives while rrweb is loading. */
  private wanted = false;
  private rr: typeof import('rrweb') | null = null;
  private maskInputs = true;

  /** `maskInputs`: typed text shows as dots in OBS (the app window, which has Settings). */
  start(maskInputs: boolean): void {
    this.maskInputs = maskInputs;
    bridge.obs.onAppView((on) => {
      this.wanted = on;
      void (on ? this.begin() : this.end());
    });
    // Only while recording: rrweb throws when asked for a full frame while stopped.
    bridge.obs.onAppSnapshot(() => {
      if (this.stop) this.rr?.record.takeFullSnapshot(true);
    });
  }

  private async begin(): Promise<void> {
    if (this.stop) return;
    this.rr ??= await import('rrweb');
    if (this.stop || !this.wanted) return;
    this.stop = this.rr.record({
      emit: (event) => bridge.obs.appEvent({ base: document.baseURI, event }),
      maskAllInputs: this.maskInputs,
      recordCanvas: false,
      collectFonts: false,
      // A window that keeps changing sends a new full frame now and then, so OBS can drop everything older.
      checkoutEveryNms: FULL_FRAME_EVERY_MS,
      sampling: { mousemove: false, mouseInteraction: false, scroll: 80, input: 'last' },
    });
  }

  private end(): void {
    this.stop?.();
    this.stop = undefined;
  }
}
