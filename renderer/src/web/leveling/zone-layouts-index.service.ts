import { Injectable, signal } from '@angular/core';
import type { AreaLayouts, LayoutIndex } from './zone-layouts';

/** Index of the zone layout drawings (public/data/zone-layouts.json), fetched once and shared by every screen. */
@Injectable({ providedIn: 'root' })
export class ZoneLayoutsIndexService {
  /** null while loading; an empty index when the file is missing or broken. */
  readonly index = signal<LayoutIndex | null>(null);
  private started = false;

  load(): void {
    if (this.started) return;
    this.started = true;
    fetch('data/zone-layouts.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: LayoutIndex | null) => this.index.set(j && j.areas ? j : { areas: {} }))
      .catch(() => this.index.set({ areas: {} }));
  }

  /** Layouts of an already normalized area id (own keys only: an odd id like "constructor" must not hit inherited members). */
  of(areaId: string): AreaLayouts | null {
    const areas = this.index()?.areas;
    return areas && areaId && Object.hasOwn(areas, areaId) ? areas[areaId] : null;
  }
}
