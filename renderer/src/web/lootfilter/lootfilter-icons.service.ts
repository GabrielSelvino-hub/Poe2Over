// Item pictures for the Loot Filter tab, all stored inside the app (no internet): currencies, runes, essences... from the
// IconsService, then item bases from data/base-icons.json (made from the Craft data by `npm run icons:bases`).
import { Injectable, inject, signal } from '@angular/core';
import { IconsService } from '../background/icons.service';

@Injectable({ providedIn: 'root' })
export class LootfilterIconsService {
  private readonly icons = inject(IconsService);
  private readonly bases = signal<Record<string, string>>({});
  private started: Promise<void> | null = null;

  /** Loads both maps once (small JSON files); a failed load is tried again next time. */
  load(): Promise<void> {
    this.started ??= Promise.all([
      this.icons.load(),
      fetch('data/base-icons.json')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j: { names?: Record<string, string> }) => this.bases.set(j.names ?? {})),
    ])
      .then(() => undefined)
      .catch(() => {
        this.started = null;
      });
    return this.started;
  }

  /** Picture of an item by its English name, or '' (the tab then shows the icon of the item class). */
  get(name: string): string {
    return this.icons.get(name) || this.bases()[name.toLowerCase()] || '';
  }
}
