import { Injectable, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { CurrencyHoldings } from './social-models';

export const EMPTY_CURRENCY: CurrencyHoldings = { divine: 0, exalted: 0, chaos: 0 };

/**
 * A player's currency (Divine, Exalted and Chaos the player typed in the profile) converted with the prices of
 * the Economy tab (poe.ninja, same league). Only the amounts are synced; each viewer converts with today's prices.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyWealthService {
  private readonly cfg = inject(ConfigService);
  /** Exalted per Divine (0 while the prices are not loaded). */
  readonly exPerDiv = signal(0);
  /** Price of one Chaos in Divine. */
  readonly chaosDiv = signal(0);
  private loading: Promise<void> | null = null;

  constructor() {
    this.load();
  }

  load(): void {
    this.loading ??= (async () => {
      const l = await bridge.price.leagues();
      if (!l.ok || !l.data) throw new Error('no leagues');
      const wanted = this.cfg.config().price.league;
      const league = wanted && l.data.list.some((x) => x.id === wanted) ? wanted : l.data.suggested;
      const r = await bridge.price.ninja(league, 'Currency');
      if (!r.ok || !r.data) throw new Error('no prices');
      this.exPerDiv.set(r.data.rates['exalted'] ?? 0);
      this.chaosDiv.set(r.data.lines['chaos']?.value ?? 0);
    })().catch(() => {
      this.loading = null;
    });
  }

  /** Total in Divine, or null while there are no prices. */
  toDiv(h: CurrencyHoldings | null | undefined): number | null {
    const c = { ...EMPTY_CURRENCY, ...(h ?? {}) };
    const ex = this.exPerDiv();
    if (!ex) return null;
    return c.divine + c.exalted / ex + c.chaos * this.chaosDiv();
  }

  /** Value for sorting and bars: Divine when there are prices, else the raw amounts weighted roughly. */
  score(h: CurrencyHoldings | null | undefined): number {
    const d = this.toDiv(h);
    if (d !== null) return d;
    const c = { ...EMPTY_CURRENCY, ...(h ?? {}) };
    return c.divine + c.exalted / 400 + c.chaos / 4000;
  }

  /** "12,4 div" (or "350 ex" under one Divine); without prices, the amounts of each currency. */
  format(h: CurrencyHoldings | null | undefined): string {
    const c = { ...EMPTY_CURRENCY, ...(h ?? {}) };
    if (!c.divine && !c.exalted && !c.chaos) return '—';
    const d = this.toDiv(c);
    if (d === null) return this.parts(c);
    if (d >= 1) return `${this.num(d)} div`;
    return `${this.num(d * this.exPerDiv())} ex`;
  }

  /** "3 div · 40 ex · 120 c". */
  parts(h: CurrencyHoldings | null | undefined): string {
    const c = { ...EMPTY_CURRENCY, ...(h ?? {}) };
    const out: string[] = [];
    if (c.divine) out.push(`${this.num(c.divine)} div`);
    if (c.exalted) out.push(`${this.num(c.exalted)} ex`);
    if (c.chaos) out.push(`${this.num(c.chaos)} c`);
    return out.join(' · ') || '—';
  }

  private num(v: number): string {
    return v.toLocaleString('pt-BR', { maximumFractionDigits: v >= 100 ? 0 : 1 });
  }
}
