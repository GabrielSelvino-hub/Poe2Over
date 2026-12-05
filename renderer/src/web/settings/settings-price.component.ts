import { ChangeDetectionStrategy, Component, inject, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge, type TradeAuthState } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { AppConfig } from '../background/models';
import { PriceDataService } from '../price-check/trade/price-data.service';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { I18n, TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

/** Private league names on the trade site, e.g. "My League (PL12345)". */
const PRIVATE_LEAGUE = /\(PL\d+\)\s*$/;

@Component({
  selector: 'app-settings-price',
  imports: [TPipe, FormsModule, SelectComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-price.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsPriceComponent {
  protected readonly state = inject(SettingsState);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);

  protected readonly leagues = signal<{ id: string; text: string }[]>([]);
  protected readonly leaguesError = signal('');
  protected readonly listingModes = ['securable', 'available', 'online', 'any'] as const;
  protected readonly leagueOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('set.price.league.auto') },
    ...this.leagues().map((l) => ({ value: l.id, label: l.text })),
  ]);
  protected readonly listingOptions = computed<SelectOption[]>(() => this.listingModes.map((m) => ({ value: m, label: this.i18n.t('price.listing.' + m) })));
  private priceData = inject(PriceDataService);
  /** Low-price currency, with the game's own icon once the trade data is loaded. */
  protected readonly coreOptions = computed<SelectOption[]>(() => {
    this.priceData.loaded();
    return [
      { value: 'exalted', label: 'Exalted Orb', image: this.priceData.currency('exalted')?.image || undefined },
      { value: 'chaos', label: 'Chaos Orb', image: this.priceData.currency('chaos')?.image || undefined },
    ];
  });
  /**
   * The private league field shows a league typed by hand, never one picked from the list above: once the trade leagues
   * are loaded, anything not in that list; before that (or offline), only names in the private format "(PL12345)".
   */
  protected readonly privateLeague = computed(() => {
    const league = this.state.c().price.league;
    if (!league) return '';
    const listed = this.leagues();
    return listed.length ? (listed.some((l) => l.id === league) ? '' : league) : PRIVATE_LEAGUE.test(league) ? league : '';
  });

  /** Trade site login (official page in a window of the app). null = not known yet. */
  protected readonly auth = signal<TradeAuthState | null>(null);
  protected readonly authBusy = signal(false);
  protected readonly authError = signal('');

  constructor() {
    void this.loadLeagues();
    void this.loadAuth();
    // Currency icons come from the trade site data: only fetched while the price check is on (also when turned on here).
    effect(() => {
      if (this.state.c().price.enabled) void this.priceData.load();
    });
  }

  protected async loadAuth(): Promise<void> {
    const r = await bridge.price.authStatus();
    if (r.ok) this.auth.set(r.data);
  }

  protected async login(): Promise<void> {
    this.authBusy.set(true);
    this.authError.set('');
    const r = await bridge.price.login();
    this.authBusy.set(false);
    if (r.ok) this.auth.set(r.data);
    else this.authError.set(r.error);
  }

  protected async logout(): Promise<void> {
    this.authBusy.set(true);
    this.authError.set('');
    const r = await bridge.price.logout();
    this.authBusy.set(false);
    if (r.ok) this.auth.set(r.data);
    else this.authError.set(r.error);
  }

  /** Trade site leagues (to choose in Price). */
  protected async loadLeagues(): Promise<void> {
    const r = await bridge.price.leagues();
    if (r.ok) {
      this.leagues.set(r.data.list);
      this.leaguesError.set('');
    } else this.leaguesError.set(r.error);
  }

  protected patchPrice(values: Partial<AppConfig['price']>): void {
    this.cfg.patch('price', values);
  }
}
