// Top bar of the price check window: league, size (+/-), pin and close. Also the place to drag the window.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bridge } from '../../background/bridge';
import { ConfigService, OVERLAY_SIZE_MAX, OVERLAY_SIZE_MIN } from '../../background/config.service';
import { TPipe } from '../../i18n/i18n';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';

@Component({
  selector: 'app-price-topbar',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './price-topbar.component.html',
  styleUrl: './price-topbar.component.scss',
})
export class PriceTopbarComponent {
  protected state = inject(PriceCheckState);
  protected svc = inject(PriceService);

  private cfg = inject(ConfigService);

  protected readonly leagueMenu = signal(false);
  protected readonly sizeMin = OVERLAY_SIZE_MIN;
  protected readonly sizeMax = OVERLAY_SIZE_MAX;
  /** Own size of the price window (same value as Settings -> Overlays). */
  protected readonly size = computed(() => this.cfg.config().hud.sizes?.price ?? 1);

  /** Olho O Poe Aee!: grows/shrinks the window and its text in steps of 10%, without opening Settings. */
  protected resize(delta: number): void {
    const next = Math.round((this.size() + delta) * 10) / 10;
    const value = Math.max(OVERLAY_SIZE_MIN, Math.min(OVERLAY_SIZE_MAX, next));
    if (value === this.size()) return;
    const sizes = { ...this.cfg.config().hud.sizes, price: value };
    this.cfg.patch('hud', { sizes });
  }

  /** Opens/closes the league selector (the window does not steal focus: own list, no <select>). */
  protected toggleLeagueMenu(): void {
    const open = !this.leagueMenu();
    this.leagueMenu.set(open);
    if (open) void this.svc.loadLeagues();
  }

  protected chooseLeague(id: string): void {
    this.leagueMenu.set(false);
    this.state.changeLeague(id);
  }

  protected togglePin(): void {
    this.state.pinned.update((v) => !v);
    bridge.price.pin(this.state.pinned());
  }

  protected close(): void {
    bridge.price.close();
  }

  /** Drag the window by the top bar (pinned or not). A click without moving is still a click. */
  protected barDown(e: MouseEvent): void {
    const t = e.target as HTMLElement | null;
    if (e.button !== 0 || t?.closest('.pin, .x, .lg-menu, .zoom-controls')) return;
    const sx = e.screenX;
    const sy = e.screenY;
    let moved = false;
    const onMove = (m: MouseEvent) => {
      if (!moved && Math.hypot(m.screenX - sx, m.screenY - sy) > 4) moved = true;
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
      bridge.price.dragEnd();
      if (!moved) return;
      // Releasing after a drag must not count as a click on the league button.
      const eat = (c: Event) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eat, true), 0);
    };
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
    bridge.price.dragStart();
  }
}
