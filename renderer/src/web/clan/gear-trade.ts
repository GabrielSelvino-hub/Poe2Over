// Olho O Poe Aee!: "Search on Trade" for an item of the Clan equipment (my profile and members' profiles).
// The saved item becomes the game's Ctrl+Alt+C text again and goes through the same reader and filters as the price
// check (Ctrl+D), so the trade site opens with the item's base, rarity and modifiers already filled in, in the same
// league the price check uses. Nothing is sent to the trade site from here: the browser opens the ready search
// (https://www.pathofexile.com/trade2/search/poe2/{league}?q={json}).
import { Injectable, inject } from '@angular/core';
import { parseItem } from '../../parser/item-parser';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { TRADE_SEARCH_BASE } from '../map-check/waystone-trade';
import { buildPlan } from '../price-check/filters/create-plan';
import { buildSearchQuery } from '../price-check/trade/pathofexile-trade';
import { PriceDataService } from '../price-check/trade/price-data.service';
import { PriceService } from '../price-check/trade/price.service';
import type { GearItemData } from './social-models';

const SEP = '--------';

/** Modifier header of Ctrl+Alt+C for each kind saved by the Clan (one line per header). */
function header(m: GearItemData['mods'][number]): string {
  const name = m.name ? ` "${m.name.replace(/"/g, '')}"` : '';
  const tier = m.tier ? ` (Tier: ${m.tier})` : '';
  switch (m.kind) {
    case 'prefix':
      return `{ Prefix Modifier${name}${tier} }`;
    case 'suffix':
      return `{ Suffix Modifier${name}${tier} }`;
    case 'implicit':
      return '{ Implicit Modifier }';
    case 'unique':
      return '{ Unique Modifier }';
    case 'rune':
      return '{ Rune Modifier }';
    case 'enchant':
      return '{ Enhancement }';
    case 'desecrated':
      return '{ Desecrated Modifier }';
    default:
      return '{ Modifier }';
  }
}

/** Game text (Ctrl+Alt+C format, in English) of a saved Clan item. */
export function gearItemToText(it: GearItemData): string {
  const head = [`Item Class: ${it.itemClass || ''}`, `Rarity: ${it.rarity || 'Rare'}`, it.name || it.base];
  if (it.base && it.base !== it.name) head.push(it.base);
  const sections: string[][] = [head];
  const props: string[] = [];
  if (it.quality) props.push(`Quality: +${it.quality}%`);
  for (const p of it.properties ?? []) if (p.label && p.value) props.push(`${p.label}: ${p.value}`);
  if (props.length) sections.push(props);
  if (it.levelReq) sections.push([`Requires: Level ${it.levelReq}`]);
  if (it.sockets) sections.push([`Sockets: ${it.sockets}`]);
  if (it.itemLevel) sections.push([`Item Level: ${it.itemLevel}`]);
  const mods = (it.mods ?? []).filter((m) => m.text).flatMap((m) => [header(m), m.text]);
  if (mods.length) sections.push(mods);
  if (it.corrupted) sections.push(['Corrupted']);
  return sections.map((s) => s.join('\n')).join(`\n${SEP}\n`);
}

/** Trade site address for a league and a query (same format as the waystone search). */
export function tradeSearchUrl(league: string, query: unknown): string {
  return TRADE_SEARCH_BASE + encodeURIComponent(league.trim() || 'Standard') + '?q=' + encodeURIComponent(JSON.stringify(query));
}

@Injectable({ providedIn: 'root' })
export class GearTradeService {
  private cfg = inject(ConfigService);
  private data = inject(PriceDataService);
  private price = inject(PriceService);

  /** Opens the trade site with a search for items like this one. Returns an error message, or null. */
  async open(it: GearItemData): Promise<string | null> {
    this.price.syncLeague();
    const err = await this.price.prepare();
    const league = this.price.league() || this.cfg.config().price.league || 'Standard';
    const listing = this.cfg.config().price.listing;
    const parsed = parseItem(gearItemToText(it));
    if (err || !parsed) {
      // Without the site data the modifiers cannot be matched: searches at least for the same base (or unique).
      const unique = it.rarity === 'Unique';
      const query = { status: { option: listing }, ...(unique ? { name: it.name } : { type: it.base || it.name }) };
      void bridge.files.openExternal(tradeSearchUrl(league, { query, sort: { price: 'asc' } }));
      return err;
    }
    const plan = buildPlan(parsed, this.data, this.cfg.config().price.statRange);
    if (plan.mode !== 'search') {
      void bridge.files.openExternal(tradeSearchUrl(league, { query: { status: { option: listing }, type: it.base || it.name }, sort: { price: 'asc' } }));
      return null;
    }
    // Every modifier the site knows comes checked (the player unchecks on the site what does not matter).
    const all = plan.statsIgnored ? plan : { ...plan, stats: plan.stats.map((s) => (s.kind === 'stat' && !s.hidden && s.tradeId ? { ...s, enabled: true } : s)) };
    void bridge.files.openExternal(tradeSearchUrl(league, buildSearchQuery(all, listing)));
    return null;
  }
}
