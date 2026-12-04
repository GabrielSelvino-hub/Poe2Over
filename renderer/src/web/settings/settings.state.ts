// Shared state of the Settings screen: the open section and what every section uses.
import { Injectable, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';

export type Section = 'appearance' | 'game' | 'hotkeys' | 'overlays' | 'campaign' | 'regex' | 'item' | 'price' | 'pob' | 'obs' | 'behavior' | 'version' | 'about' | 'support';
const SECTION_KEY = 'gde.settings.section';

export const SECTIONS: { id: Section; icon: string }[] = [
  { id: 'appearance', icon: 'globe' },
  { id: 'game', icon: 'gamepad' },
  { id: 'hotkeys', icon: 'keyboard' },
  { id: 'overlays', icon: 'layers' },
  { id: 'campaign', icon: 'route' },
  { id: 'regex', icon: 'code' },
  { id: 'item', icon: 'copy' },
  { id: 'price', icon: 'diamond' },
  { id: 'pob', icon: 'swords' },
  { id: 'obs', icon: 'broadcast' },
  { id: 'behavior', icon: 'window' },
  { id: 'version', icon: 'download' },
  { id: 'about', icon: 'info' },
];

/** "Support the project" sits apart from the other sections, at the bottom of the menu. */
export const SUPPORT_SECTION: { id: Section; icon: string } = { id: 'support', icon: 'coffee' };

@Injectable()
export class SettingsState {
  private cfg = inject(ConfigService);

  readonly section = signal<Section>(this.savedSection());

  c() {
    return this.cfg.config();
  }

  patchBool(section: 'updates' | 'window' | 'hud' | 'itemInfo' | 'mapInfo' | 'price' | 'pob', key: string, ev: Event): void {
    this.cfg.patch(section, { [key]: (ev.target as HTMLInputElement).checked } as never);
  }

  go(id: Section): void {
    this.section.set(id);
    try {
      localStorage.setItem(SECTION_KEY, id);
    } catch {
      /* no storage: it just does not remember the section */
    }
  }

  openUrl(url: string): void {
    void bridge.files.openExternal(url);
  }

  private savedSection(): Section {
    try {
      const v = (/[?&]s=([a-z]+)/.exec(location.hash)?.[1] ?? localStorage.getItem(SECTION_KEY)) as Section | null;
      if (v && (v === SUPPORT_SECTION.id || SECTIONS.some((s) => s.id === v))) return v;
    } catch {
      /* ignore */
    }
    return 'appearance';
  }
}
