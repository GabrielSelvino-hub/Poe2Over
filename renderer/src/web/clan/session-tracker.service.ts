import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { ItemLangService } from '../item-check/item-lang.service';
import { parseItem } from '../../parser/item-parser';
import { MapTrackerService } from '../map-check/map-tracker.service';
import { buildGearSnapshot, toGearItem } from './gear-capture';
import {
  activeProfile,
  addProfile,
  claimProfiles,
  migrateLegacyGear,
  pickExtraProfiles,
  pickMainProfile,
  removeProfile,
  renameProfile,
  scopedProfiles,
  updateSlots,
  type GearProfile,
} from './gear-profiles';
import { slotsToImport } from './own-gear';
import type {
  CurrencyHoldings,
  GearItemData,
  GearSnapshot,
  LocalPlaySession,
} from './social-models';

interface LocalTrackerState {
  character: string;
  className: string;
  level: number;
  league: string;
  playedSecsCmd: number | null;
  deathsCmd: number | null;
  deathsLive: number;
  currentGold: number;
  maxGold: number;
  currency: CurrencyHoldings;
  guildTag: string;
  sessions: LocalPlaySession[];
  /**
   * LEGACY single gear set. Kept untouched after the one-time migration into `gearProfiles` (rollback copy);
   * never written again and never read once profiles exist.
   */
  gearSlots: Record<string, GearItemData>;
  /** One gear set per character profile (stable id, scoped by account + league). */
  gearProfiles: GearProfile[];
  activeGearProfileId: string;
}

const STORAGE_KEY = 'poe2over.tracker.v1';
const MAX_SESSIONS = 250;
const AFK_THRESHOLD_SEC = 60;
const SESSION_IDLE_FLUSH_MS = 15 * 60 * 1000;

function emptyState(): LocalTrackerState {
  return {
    character: '',
    className: '',
    level: 1,
    league: 'Standard',
    playedSecsCmd: null,
    deathsCmd: null,
    deathsLive: 0,
    currentGold: 0,
    maxGold: 0,
    currency: { divine: 0, exalted: 0, chaos: 0 },
    guildTag: '',
    sessions: [],
    gearSlots: {},
    gearProfiles: [],
    activeGearProfileId: '',
  };
}

/**
 * Tracks live play sessions, total playtime (/played + active sessions), deaths (/deaths + live),
 * max gold and captured gear/weapons completely safely from Client.txt + manual user actions.
 */
@Injectable({ providedIn: 'root' })
export class SessionTrackerService {
  private log = inject(LogWatcherService);
  private maps = inject(MapTrackerService);
  private cfg = inject(ConfigService);
  private itemLang = inject(ItemLangService);

  private readonly state = signal<LocalTrackerState>(this.load());
  readonly activeSession = signal<LocalPlaySession | null>(null);
  readonly changeTick = signal(0);

  private lastTickAt = Date.now();
  private lastGameActiveAt = 0;

  readonly character = computed(() => this.log.character() || this.state().character || 'Exilado');
  readonly className = computed(() => this.log.className() || this.state().className || '');
  readonly level = computed(() => this.log.level() ?? this.state().level ?? 1);
  /** Character known from the log or typed by the player; '' when unknown (no 'Exilado' placeholder). */
  readonly knownCharacter = computed(() => this.log.character() || this.state().character || '');
  readonly league = computed(
    () => this.cfg.config().price.league || this.state().league || 'Standard',
  );
  readonly guildTag = computed(() => this.log.guildTag() || this.state().guildTag || '');

  readonly currentGold = computed(() => this.state().currentGold);
  readonly maxGold = computed(() => this.state().maxGold);
  /** Divine, Exalted and Chaos the player typed in the profile. */
  readonly currency = computed<CurrencyHoldings>(() => ({
    divine: 0,
    exalted: 0,
    chaos: 0,
    ...((this.state().currency as Partial<CurrencyHoldings> | undefined) ?? {}),
  }));
  /** Logged-in social user id ('' when logged out); set by SocialApiService. Scopes the gear profiles. */
  readonly accountId = signal('');
  /** Gear profiles of this account + league (profiles from before login count as this account's until claimed). */
  readonly gearProfiles = computed(() =>
    scopedProfiles(this.state().gearProfiles, this.accountId(), this.league()),
  );
  readonly activeGearProfile = computed(() =>
    activeProfile(
      this.state().gearProfiles,
      this.state().activeGearProfileId,
      this.accountId(),
      this.league(),
    ),
  );
  /** Gear of the active profile (one set per character). Same name as before so existing readers keep working. */
  readonly gearSlots = computed<Record<string, GearItemData>>(
    () => this.activeGearProfile()?.slots ?? {},
  );
  /** Weapon set being captured (I or II, like the swap in the game): weapons and off hands go to that set. */
  readonly weaponSet = signal<1 | 2>(1);
  readonly gearSnapshot = computed<GearSnapshot>(() => buildGearSnapshot(this.gearSlots()));

  readonly sessions = computed(() => {
    const cur = this.activeSession();
    const list = this.state().sessions;
    return cur && cur.activeSecs > 0 ? [cur, ...list.filter((s) => s.id !== cur.id)] : list;
  });

  readonly totalPlayedSecs = computed(() => {
    const st = this.state();
    const sumSessions = this.sessions().reduce((a, s) => a + s.activeSecs, 0);
    return Math.max(sumSessions, st.playedSecsCmd ?? 0);
  });

  readonly totalDeaths = computed(() => {
    const st = this.state();
    const mapDeaths = this.maps.runs().reduce((a, r) => a + r.deaths, 0);
    return Math.max(st.deathsLive, mapDeaths, st.deathsCmd ?? 0);
  });

  readonly avgSessionSecs = computed(() => {
    const list = this.sessions().filter((s) => s.activeSecs >= 30);
    if (!list.length) return 0;
    return Math.round(list.reduce((a, s) => a + s.activeSecs, 0) / list.length);
  });

  readonly bestSessionSecs = computed(() => {
    const list = this.sessions();
    return list.length ? Math.max(...list.map((s) => s.activeSecs)) : 0;
  });

  readonly mapSummary = computed(() => {
    const runs = this.maps.runs().filter((r) => r.secs > 0);
    const totalSecs = runs.reduce((a, r) => a + r.secs, 0);
    const mapDeaths = runs.reduce((a, r) => a + r.deaths, 0);
    return {
      count: runs.length,
      avgSecs: runs.length ? Math.round(totalSecs / runs.length) : 0,
      bestSecs: runs.length ? Math.min(...runs.map((r) => r.secs)) : 0,
      mapDeaths,
      deathsPerMap: runs.length ? Math.round((mapDeaths / runs.length) * 100) / 100 : null,
    };
  });

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
      } catch {
        /* storage full */
      }
    });

    this.log.levelUp$.subscribe((ev) => {
      this.patch({ character: ev.character, className: ev.className, level: ev.level });
      this.bump();
    });

    this.log.areaEntered$.subscribe((ev) => {
      const id = ev.areaId.toLowerCase();
      const isMap = id.startsWith('map') && !id.startsWith('maphideout');
      this.ensureSession();
      if (isMap) {
        this.activeSession.update((s) =>
          s ? { ...s, mapsCount: s.mapsCount + 1, endedAt: new Date().toISOString() } : s,
        );
        this.bump();
      }
    });

    this.log.death$.subscribe(() => {
      this.patch({ deathsLive: this.state().deathsLive + 1 });
      this.activeSession.update((s) =>
        s ? { ...s, deathsCount: s.deathsCount + 1, endedAt: new Date().toISOString() } : s,
      );
      this.bump();
    });

    this.log.played$.subscribe((ev) => {
      this.patch({ playedSecsCmd: Math.max(this.state().playedSecsCmd ?? 0, ev.seconds) });
      this.bump();
    });

    this.log.deathsTotal$.subscribe((ev) => {
      this.patch({ deathsCmd: Math.max(this.state().deathsCmd ?? 0, ev.total) });
      this.bump();
    });

    this.log.guild$.subscribe((ev) => {
      if (ev.tag && ev.tag !== this.state().guildTag) this.patch({ guildTag: ev.tag });
    });

    this.log.login$.subscribe(() => this.flushSession());

    addEventListener('beforeunload', () => this.flushSession());
    setInterval(() => this.tick(), 1000);
  }

  private load(): LocalTrackerState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const st = raw
        ? { ...emptyState(), ...(JSON.parse(raw) as Partial<LocalTrackerState>) }
        : emptyState();
      // One-time, additive migration of the legacy single gear set into one profile (legacy field stays as backup).
      const profiles = migrateLegacyGear(st.gearProfiles ?? [], st.gearSlots ?? {}, {
        knownCharacter: st.character,
        className: st.className,
        level: st.level,
        league: this.cfg.config().price.league || st.league || 'Standard',
        id: crypto.randomUUID(),
        now: new Date().toISOString(),
      });
      return {
        ...st,
        gearProfiles: profiles,
        activeGearProfileId: st.activeGearProfileId || profiles[0]?.id || '',
      };
    } catch {
      return emptyState();
    }
  }

  /** Called when the social login changes. Profiles created before login are claimed by the first account. */
  setAccount(id: string): void {
    this.accountId.set(id);
    if (id) {
      this.state.update((s) => {
        const next = claimProfiles(s.gearProfiles, id);
        return next === s.gearProfiles ? s : { ...s, gearProfiles: next };
      });
    }
  }

  /** Creates a profile (or returns the existing one with that name in this account + league) and selects it. */
  createGearProfile(name: string, className = '', level = 1): string {
    const r = addProfile(this.state().gearProfiles, {
      id: crypto.randomUUID(),
      accountId: this.accountId(),
      league: this.league(),
      name,
      className,
      level,
      now: new Date().toISOString(),
    });
    this.state.update((s) => ({ ...s, gearProfiles: r.profiles, activeGearProfileId: r.id }));
    if (r.created) this.bump();
    return r.id;
  }

  selectGearProfile(id: string): void {
    if (this.gearProfiles().some((p) => p.id === id)) {
      this.state.update((s) => ({ ...s, activeGearProfileId: id }));
    }
  }

  /** Renames keeping the stable id and the gear. Returns false on an empty or duplicate name. */
  renameGearProfile(id: string, name: string): boolean {
    const next = renameProfile(this.state().gearProfiles, id, name, new Date().toISOString());
    if (!next) return false;
    this.state.update((s) => ({ ...s, gearProfiles: next }));
    this.bump();
    return true;
  }

  deleteGearProfile(id: string): void {
    this.state.update((s) => {
      const gearProfiles = removeProfile(s.gearProfiles, id);
      return {
        ...s,
        gearProfiles,
        activeGearProfileId: s.activeGearProfileId === id ? '' : s.activeGearProfileId,
      };
    });
    this.bump();
  }

  /** Profile that receives the next capture; one is created (named after the known character, if any) when none exists. */
  private ensureActiveProfileId(): string {
    const cur = this.activeGearProfile();
    if (cur) return cur.id;
    return this.createGearProfile(this.knownCharacter(), this.className(), this.level());
  }

  private editActiveSlots(
    fn: (s: Record<string, GearItemData>) => Record<string, GearItemData>,
  ): void {
    const id = this.ensureActiveProfileId();
    this.state.update((s) => ({
      ...s,
      gearProfiles: updateSlots(s.gearProfiles, id, fn, new Date().toISOString()),
    }));
  }

  private patch(part: Partial<LocalTrackerState>): void {
    this.state.update((s) => ({ ...s, ...part }));
  }

  private bump(): void {
    this.changeTick.update((n) => n + 1);
  }

  private ensureSession(): void {
    if (this.activeSession()) return;
    const now = new Date().toISOString();
    this.activeSession.set({
      id: crypto.randomUUID(),
      league: this.league(),
      character: this.character(),
      startedAt: now,
      endedAt: now,
      activeSecs: 0,
      mapsCount: 0,
      deathsCount: 0,
      goldPeak: this.state().maxGold,
    });
  }

  private tick(): void {
    const now = Date.now();
    const delta = Math.min(2, Math.max(0, (now - this.lastTickAt) / 1000));
    this.lastTickAt = now;

    // Keep character metadata synced from LogWatcher signals.
    const lwChar = this.log.character();
    const lwLvl = this.log.level();
    const lwCls = this.log.className();
    if (lwChar && lwChar !== this.state().character) {
      this.patch({
        character: lwChar,
        className: lwCls || this.state().className,
        level: lwLvl ?? this.state().level,
      });
    }

    const env = this.log.env();
    const active =
      env.focusDetection &&
      env.poeFocused &&
      !this.log.onLoginScreen() &&
      env.idleSec < AFK_THRESHOLD_SEC &&
      !!this.log.areaId();
    if (active) {
      this.lastGameActiveAt = now;
      this.ensureSession();
      this.activeSession.update((s) =>
        s
          ? {
              ...s,
              activeSecs: Math.round(s.activeSecs + delta),
              endedAt: new Date(now).toISOString(),
            }
          : s,
      );
    } else if (
      this.activeSession() &&
      this.lastGameActiveAt > 0 &&
      now - this.lastGameActiveAt > SESSION_IDLE_FLUSH_MS
    ) {
      this.flushSession();
    }
  }

  flushSession(): void {
    const cur = this.activeSession();
    this.activeSession.set(null);
    if (!cur || cur.activeSecs < 15) return;
    this.state.update((s) => ({
      ...s,
      sessions: [cur, ...s.sessions.filter((x) => x.id !== cur.id)].slice(0, MAX_SESSIONS),
    }));
    this.bump();
  }

  updateGold(amount: number): void {
    const clean = Math.max(0, Math.floor(Number(amount) || 0));
    const nextMax = Math.max(this.state().maxGold, clean);
    this.patch({ currentGold: clean, maxGold: nextMax });
    this.activeSession.update((s) => (s ? { ...s, goldPeak: Math.max(s.goldPeak, nextMax) } : s));
    this.bump();
  }

  /** Saves the currency typed in the profile (empty fields keep the current amount); synced so the clan sees the wealth. */
  updateCurrency(h: {
    divine?: number | null;
    exalted?: number | null;
    chaos?: number | null;
  }): void {
    const now = this.currency();
    const clean = (v: number | null | undefined, cur: number) =>
      v === null || v === undefined ? cur : Math.max(0, Math.floor(Number(v) || 0));
    this.patch({
      currency: {
        divine: clean(h.divine, now.divine),
        exalted: clean(h.exalted, now.exalted),
        chaos: clean(h.chaos, now.chaos),
      },
    });
    this.bump();
  }

  updateCharacterManual(name: string, className: string, level: number, league: string): void {
    this.patch({
      character: name.trim() || this.character(),
      className: className.trim(),
      level: Math.max(1, Math.min(100, Math.floor(Number(level) || 1))),
      league: league.trim() || 'Standard',
    });
    this.bump();
  }

  async parseRawItem(raw: string, preferredSlot?: string): Promise<GearItemData | null> {
    let text = raw.trim();
    if (!text) return null;
    if (this.itemLang.isPt(text)) {
      await this.itemLang.load();
      text = this.itemLang.translate(text);
    }
    const parsed = parseItem(text);
    if (!parsed) return null;
    return toGearItem(parsed, preferredSlot, this.gearSlots());
  }

  async captureGearFromText(raw: string, preferredSlot?: string): Promise<GearItemData | null> {
    const item = await this.parseRawItem(raw, preferredSlot);
    if (!item) return null;
    let slot = preferredSlot || (item.slot === 'other' ? 'mainHand' : item.slot);
    if (!preferredSlot && this.weaponSet() === 2 && (slot === 'mainHand' || slot === 'offHand'))
      slot += '2';
    const saved: GearItemData = { ...item, slot };
    this.editActiveSlots((cur) => ({ ...cur, [slot]: saved }));
    this.bump();
    return saved;
  }

  /** Explicit import: fills only the slots that are empty locally, so a local capture is never overwritten. */
  importGearSlots(slots: Record<string, GearItemData>): number {
    const add = slotsToImport(this.gearSlots(), slots);
    const n = Object.keys(add).length;
    if (n === 0) return 0;
    this.editActiveSlots((cur) => ({ ...cur, ...add }));
    this.bump();
    return n;
  }

  removeGearSlot(slot: string): void {
    if (!this.activeGearProfile()) return;
    this.editActiveSlots((cur) => {
      const next = { ...cur };
      delete next[slot];
      return next;
    });
    this.bump();
  }

  /** Deterministic UUID v5-like ID from map run timestamp + seed so backend upserts never duplicate. */
  private mapRunUuid(at: number, mapId: string, seed: string | null): string {
    const raw = `${at}-${mapId}-${seed || '0'}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    for (let i = 0; i < raw.length; i++) {
      h1 = Math.imul(h1 ^ raw.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ raw.charCodeAt(i), 0x85ebca6b) >>> 0;
    }
    const hex = (n: number) => n.toString(16).padStart(8, '0');
    const a = hex(h1);
    const b = hex(h2);
    const c = hex((at >>> 0) ^ h1);
    const d = hex(Math.floor(at / 1000) ^ h2);
    return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-a${c.slice(1, 4)}-${c.slice(4)}${d}`;
  }

  buildSyncPayload() {
    const st = this.state();
    const league = this.league();
    // The live character's slot carries the gear of the profile with the same name (or the unnamed legacy one);
    // the other named profiles travel separately. The snapshot time is the profile's last edit, so an unchanged
    // profile is recognised by the server and never stored twice.
    const scoped = this.gearProfiles();
    const main = pickMainProfile(scoped, this.knownCharacter());
    const extras = pickExtraProfiles(scoped, main);
    const snapOf = (p: GearProfile): GearSnapshot => ({
      ...buildGearSnapshot(p.slots),
      capturedAt: p.updatedAt,
    });
    const snap = main ? snapOf(main) : buildGearSnapshot({});
    const recentSessions = this.sessions()
      .filter((s) => s.activeSecs > 0)
      .slice(0, 50)
      .map((s) => ({
        id: s.id,
        league: s.league || league,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
        activeSecs: s.activeSecs,
        mapsCount: s.mapsCount,
        deathsCount: s.deathsCount,
        goldPeak: s.goldPeak,
      }));
    const recentMaps = this.maps
      .runs()
      .filter((r) => r.secs > 0)
      .slice(-150)
      .map((r) => ({
        id: this.mapRunUuid(r.at, r.mapId, r.seed),
        league,
        mapId: r.mapId,
        areaLevel: r.level,
        durationSecs: r.secs,
        deaths: r.deaths,
        startedAt: new Date(r.at).toISOString(),
      }));

    return {
      gearProfiles: extras.map((p) => ({
        profileId: p.id,
        name: p.name,
        className: p.className,
        level: Math.max(1, Math.min(100, p.level || 1)),
        league: p.league,
        gear: snapOf(p),
      })),
      character: {
        ...(main && main.name.trim() ? { profileId: main.id } : {}),
        name: this.character(),
        className: this.className(),
        level: this.level(),
        league,
        playedSecsTotal: this.totalPlayedSecs(),
        playedSecsCmd: st.playedSecsCmd,
        deathsTotal: this.totalDeaths(),
        deathsCmd: st.deathsCmd,
        currentGold: st.currentGold,
        maxGold: st.maxGold,
        weaponDps: snap.summary.weaponDps,
        currency: this.currency(),
      },
      gear: snap.summary.totalSlotsFilled > 0 ? snap : undefined,
      sessions: recentSessions,
      mapRuns: recentMaps,
    };
  }
}
