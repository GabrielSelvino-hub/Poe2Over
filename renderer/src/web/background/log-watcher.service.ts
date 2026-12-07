import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { bridge } from './bridge';
import { ConfigService } from './config.service';
import type { EnvInfo, LogAreaEvent, LogDeathsTotalEvent, LogEvent, LogGuildEvent, LogLevelEvent, LogPlayedEvent } from './models';

/** Last character level seen in the log, remembered between sessions. */
const LEVEL_KEY = 'gde.lastLevel';

interface SavedLevel {
  character: string;
  className: string;
  level: number;
}

function readSavedLevel(): SavedLevel | null {
  try {
    const v = JSON.parse(localStorage.getItem(LEVEL_KEY) ?? 'null') as Partial<SavedLevel> | null;
    if (!v || typeof v.character !== 'string' || !v.character || typeof v.level !== 'number') return null;
    if (!Number.isInteger(v.level) || v.level < 1 || v.level > 100) return null;
    return { character: v.character, className: typeof v.className === 'string' ? v.className : '', level: v.level };
  } catch {
    return null;
  }
}

/**
 * Receives from the main process the Client.txt events (area, level, login, played, deaths, guild)
 * and the environment state (game focus, inactivity).
 */
@Injectable({ providedIn: 'root' })
export class LogWatcherService {
  readonly areaId = signal<string | null>(null);
  readonly areaLevel = signal<number | null>(null);
  readonly character = signal<string>('');
  readonly className = signal<string>('');
  readonly level = signal<number | null>(null);
  readonly playedCmdSecs = signal<number | null>(null);
  readonly deathsCmdTotal = signal<number | null>(null);
  readonly guildTag = signal<string>('');
  readonly onLoginScreen = signal(false);
  readonly file = signal<string | null>(null);
  readonly status = signal<'waiting' | 'ok' | 'not-found' | 'error'>('waiting');
  readonly env = signal<EnvInfo>({ focusDetection: false, poeFocused: true, appFocused: true, idleSec: 0 });

  /** "Live" area events (does not include the initial history read). */
  readonly areaEntered$ = new Subject<LogAreaEvent>();
  readonly levelUp$ = new Subject<LogLevelEvent>();
  /** All areas, including the one recovered from history when the app opens (initial=true). */
  readonly area$ = new Subject<LogAreaEvent>();
  /** Went back to the login/character selection screen. */
  readonly login$ = new Subject<void>();
  /** The character died: the next area is the respawn, not an advance on the route. */
  readonly death$ = new Subject<void>();
  /** Response to /played in Client.txt. */
  readonly played$ = new Subject<LogPlayedEvent>();
  /** Response to /deaths in Client.txt. */
  readonly deathsTotal$ = new Subject<LogDeathsTotalEvent>();
  /** Passive guild tag detected from guild chat lines in Client.txt. */
  readonly guild$ = new Subject<LogGuildEvent>();

  private started = false;
  /** True while character/level come from the remembered value and not from the log. */
  private seeded = false;
  private cfg = inject(ConfigService);

  start(): void {
    if (this.started) return;
    this.started = true;
    this.seedLevel();
    bridge.log.onEvent((ev) => this.handle(ev));
    bridge.env.onUpdate((env) => this.env.set(env));
    // Asks the main process to (re)start reading now that we are listening.
    void bridge.log.restart().then((s) => {
      this.file.set(s.file);
      if (!bridge.isElectron) this.status.set('waiting');
    });
  }

  private handle(ev: LogEvent): void {
    switch (ev.type) {
      case 'status':
        this.file.set(ev.file);
        this.status.set(ev.ok ? 'ok' : ev.error === 'not-found' ? 'not-found' : 'error');
        break;
      case 'area':
        this.areaId.set(ev.areaId);
        this.areaLevel.set(ev.areaLevel);
        this.onLoginScreen.set(false);
        this.area$.next(ev);
        if (!ev.initial) this.areaEntered$.next(ev);
        break;
      case 'level':
        // No character configured: follows the first one seen and ignores party members.
        // A new character (level ≤ 2) takes its place.
        // A remembered level (seeded) never blocks a real one, even from another character.
        if (!this.seeded && !this.cfg.config().log.character && this.character() && ev.character !== this.character() && ev.level > 2 && !ev.initial) break;
        this.seeded = false;
        this.character.set(ev.character);
        this.className.set(ev.className);
        this.level.set(ev.level);
        this.saveLevel(ev);
        if (!ev.initial) this.levelUp$.next(ev);
        break;
      case 'death':
        // Ignores deaths of other characters (party) once we know which one is ours.
        if (!ev.initial && (this.seeded || !this.character() || ev.character === this.character())) this.death$.next();
        break;
      case 'played':
        this.playedCmdSecs.set(ev.seconds);
        this.played$.next(ev);
        break;
      case 'deathsTotal':
        this.deathsCmdTotal.set(ev.total);
        this.deathsTotal$.next(ev);
        break;
      case 'guild':
        if (ev.tag) {
          this.guildTag.set(ev.tag);
          this.guild$.next(ev);
        }
        break;
      case 'login':
        // Used by the Clan session tracker (no play time counted on the login screen).
        this.onLoginScreen.set(true);
        this.login$.next();
        break;
    }
  }

  /**
   * The log only has "is now level" lines when the character levels up, so a fresh session (or a log that
   * only holds the current session) starts with no level. Shows the last known one until the log tells.
   */
  private seedLevel(): void {
    if (this.level() != null) return;
    const saved = readSavedLevel();
    if (!saved) return;
    const wanted = (this.cfg.config().log.character ?? '').trim().toLowerCase();
    if (wanted && saved.character.toLowerCase() !== wanted) return;
    this.seeded = true;
    this.character.set(saved.character);
    this.className.set(saved.className);
    this.level.set(saved.level);
  }

  private saveLevel(ev: LogLevelEvent): void {
    const saved: SavedLevel = { character: ev.character, className: ev.className, level: ev.level };
    try {
      localStorage.setItem(LEVEL_KEY, JSON.stringify(saved));
    } catch {
      /* storage full or blocked: the level just is not remembered */
    }
  }
}
