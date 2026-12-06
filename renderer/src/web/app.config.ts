import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { ConfigService } from './background/config.service';
import { DataService } from './background/data.service';
import { GuideEngine } from './leveling/guide-engine.service';
import { LogWatcherService } from './background/log-watcher.service';
import { ObsAppViewService } from './background/obs-app-view.service';
import { PersistedStateService } from './leveling/persisted-state.service';
import { TimerService } from './leveling/timer.service';
import { UpdateService } from './background/update.service';

/**
 * Overlay windows (HUD, item info, PoB2 card...) only display data; the state lives in the main window.
 * They must skip the full start (log watcher, timer, updates): it would run twice, and in OBS it breaks the page.
 */
const isHudWindow = () => /^#\/(hud|item|compare|macros|price|widget|regex-quick)/.test(location.hash);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation()),
    provideAppInitializer(async () => {
      const data = inject(DataService);
      const config = inject(ConfigService);
      const state = inject(PersistedStateService);
      const guide = inject(GuideEngine);
      const timer = inject(TimerService);
      const log = inject(LogWatcherService);
      const updates = inject(UpdateService);
      const obsView = inject(ObsAppViewService);
      await Promise.all([data.load(), config.load()]);
      // Every window of the app goes to OBS by itself (it records its own page while OBS asks); only the app has
      // sensitive fields (Settings), so only it hides what is typed.
      obsView.start(!isHudWindow());
      if (isHudWindow()) return; // the HUD only displays the snapshot sent by the main window
      await state.load();
      guide.init();
      timer.init();
      log.start();
      updates.start();
    }),
  ],
};
