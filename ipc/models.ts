// Data shapes that cross the bridge between the main process and the interface (config, saved state, HUD, log).
// The interface re-exports them from renderer/src/web/background/models.ts.

export type StepKind = 'boss' | 'quest' | 'travel' | 'optional' | 'town';

export interface SavedString {
  id: string;
  name: string;
  category: string;
  variants: string[];
  /** Builder that made it (missing = vendor or written by hand). */
  kind?: 'tablet' | 'relic' | 'base';
  /** Favorite: appears first and in the vendor suggestion in Campaign. */
  fav?: boolean;
  /** What was chosen in Create to make it ("Customize" opens Create with it); missing = written by hand. */
  sel?: SavedVendorSel | SavedModSel;
}

/** Vendor Create choices of a saved search. */
export interface SavedVendorSel {
  classes: string[];
  /** "group:option", as in the generator. */
  options: string[];
  modMode: 'any' | 'all';
  moveSpeed: number;
  minItemLevel: number;
  maxReqLevel: number;
}

/** Tablet, relic or base Create choices of a saved search. */
export interface SavedModSel {
  cls: string;
  bases: string[];
  attr: string;
  rarity: string[];
  mods: Record<string, number>;
  mode: 'any' | 'all' | 'affix';
  minUses: number;
  minItemLevel: number;
}

export type UiLang = 'pt-BR' | 'en';
export type GameNamesMode = 'en' | 'pt';

export interface ChatMacro {
  id: string;
  label: string;
  command: string;
  /** Short description (appears in the Macros tab list). */
  desc?: string;
  /** Chosen icon (IconComponent name); without it, the app guesses from the command. */
  icon?: string;
}

export type PobContext = 'MAP' | 'BOSS';
export type PobSourceKind = 'xml' | 'code' | 'pobbin';

export interface PobBuildMeta {
  className?: string;
  ascendClassName?: string;
  level?: string;
  mainSocketGroup?: string;
  targetVersion?: string;
  suggestedName?: string;
}

export interface PobBuildProfile {
  id: string;
  name: string;
  sourceKind: PobSourceKind;
  xmlPath: string;
  sourceRef?: string;
  context: PobContext;
  itemSetId?: string;
  treeSetId?: string;
  loadoutId?: string;
  meta?: PobBuildMeta;
  updatedAt?: number;
}

export interface PobConfig {
  enabled: boolean;
  pobPath: string;
  activeProfileId: string;
  profiles: PobBuildProfile[];
  overlayPosition: 'cursor' | 'side';
}

export interface AppConfig {
  version?: number;
  log: { file: string | null; character: string };
  guide: { showOptionals: boolean; autoAdvance: boolean };
  timer: {
    enabled: boolean;
    autoStart: boolean;
  };
  hud: {
    enabled: boolean;
    locked: boolean;
    onlyWithGame: boolean;
    opacity: number;
    showTimers: boolean;
    hideOutsideCampaign: boolean;
    /** Overlay size adjustment (1 = automatic by resolution). */
    scale: number;
    /** Per-overlay size on top of `scale` (1 = same as the others). */
    sizes: OverlaySizes;
    /** Act tracker look: the tall panel or a wide, short bar. */
    layout: HudLayout;
    position?: { x: number; y: number };
  };
  hotkeys: { prev: string; next: string; pause: string; toggleHud: string; omnikey: string; hideout: string; macroMenu: string; regexMenu: string; priceCheck: string; priceLocked: string; pobCompare: string };
  /** Price check (Exiled Exchange 2 model). */
  price: { enabled: boolean; league: string; statRange: number; exact: boolean; listing: 'securable' | 'available' | 'online' | 'any'; coreCurrency: 'exalted' | 'chaos'; showSeller: boolean; accountName: string; defaultAll: boolean };
  /** PoB2 item comparison (optional: uses the player's own Path of Building install). */
  pob: PobConfig;
  macros: { items: ChatMacro[] };
  updates: { autoCheck: boolean };
  ui: { lang: UiLang; gameNames: GameNamesMode; /** The player chose the game language by hand: automatic detection no longer changes it. */ gameNamesManual?: boolean; /** Text size of the main app (1 = original; default 1.1). */ appScale?: number; };
  window: { escMenu: boolean; startMinimized: boolean; disableGpu?: boolean; gameTitle?: string };
  /** OBS Browser Source: mirror of the app windows (HUD, popups and the app opened with ESC), local server with a key. */
  obs?: { enabled: boolean; port: number; key: string };
  itemInfo: { enabled: boolean; omnikey: boolean };
  mapInfo: {
    enabled: boolean;
    ranks: Record<string, number>;
    hidden: Record<string, boolean>;
    /** Active profile and the stored profiles (ratings per build). */
    profile: string;
    profiles: Record<string, { ranks: Record<string, number>; hidden: Record<string, boolean> }>;
    /** Farm interest (per mod): 1 desirable, 2 priority (absent = no interest). */
    interest: Record<string, number>;
    /** Minimum values of the waystone properties (e.g. rarity >= 50). 0/absent = no minimum. */
    mins: Record<string, number>;
    /** Active farm profile and the stored ones (independent from the build profiles). */
    farmProfile: string;
    farmProfiles: Record<string, { interest: Record<string, number>; mins: Record<string, number> }>;
  };
  regex: {
    saved: SavedString[];
    seeded: boolean;
    /** Quick pick (in-game key): chooses the search without opening the app and applies it in the vendor search field. */
    quick: { onlyFavorites: boolean; closeAfter: boolean; remember: boolean; lastId?: string };
  };
}

export interface LogAreaEvent {
  type: 'area';
  areaId: string;
  areaLevel: number;
  seed: string | null;
  time: string | null;
  initial: boolean;
}
export interface LogLevelEvent {
  type: 'level';
  character: string;
  className: string;
  level: number;
  time: string | null;
  initial: boolean;
}
export interface LogLoginEvent {
  type: 'login';
  time: string | null;
  initial: boolean;
}
export interface LogStatusEvent {
  type: 'status';
  file: string | null;
  ok: boolean;
  error?: string;
}
export interface LogDeathEvent {
  type: 'death';
  character: string;
  time: string | null;
  initial: boolean;
}
export type LogEvent = LogAreaEvent | LogLevelEvent | LogLoginEvent | LogStatusEvent | LogDeathEvent;

export interface EnvInfo {
  focusDetection: boolean;
  poeFocused: boolean;
  appFocused: boolean;
  idleSec: number;
  /** Hotkeys Windows refused because another program already uses the combination. */
  hotkeyConflicts?: string[];
  /** The game runs as administrator and the Guide does not: Windows does not deliver the hotkeys. */
  gameElevated?: boolean;
  /** Neither the game in focus nor one of its windows open (for more than 8 s): "game not found". */
  gameMissing?: boolean;
}

/** Reward item already interpreted, ready to display. */
export interface RewardItem {
  icon: string;
  label: string;
  title: string;
  /** Picture of the item itself (icons/quest/), when there is one; otherwise `icon` is drawn. */
  img?: string;
}

export type LevelState = 'none' | 'ok' | 'edge' | 'warn' | 'danger';

export interface HudSnapshot {
  actLabel: string;
  areaName: string;
  stepTitle: string;
  stepKind: StepKind;
  stepNotes: string[];
  optionals: { text: string; reward: RewardItem[] }[];
  rewards: { from?: string; items: RewardItem[] }[];
  /** Permanent bonuses of the step: title, where (when it is another place) and the quest item to use or hand in. */
  bonuses: { title: string; where: string; items: HudQuestItem[] }[];
  destination: string;
  /** The HUD is showing an optional (the player entered its area). */
  optionalFocus?: boolean;
  /** Vendor tip (town): how many favorite searches and the quick menu key. */
  vendorTip?: { count: number; key: string };
  progress: string;
  hasPrev: boolean;
  hasNext: boolean;
  timer: { enabled: boolean; total: string; act: string; state: 'idle' | 'running' | 'paused' | 'finished'; reason: string };
  level: { char: number | null; area: number | null; diff: string; state: LevelState; recommended: string };
  /** Active alarms (Tools), in the HUD footer. */
  alarms: { label: string; time: string; ringing: boolean; paused: boolean }[];
  opacity: number;
  layout: HudLayout;
}

export type HudLayout = 'panel' | 'bar';

/** What the player does with a quest item to get a campaign bonus. */
export type QuestVerb = 'use' | 'give' | 'take' | 'place' | 'sacrifice';

/** Quest item of a permanent bonus: name in the game language, picture and what to do with it. */
export interface HudQuestItem {
  name: string;
  icon: string;
  verb: QuestVerb;
}

/** Alarm and pinned note overlays (small windows over the game). */
export type WidgetKind = 'alarm' | 'note';

export interface WidgetSnapshot {
  /** The player wants to see the alarms overlay (did not close it with X and the option is on). */
  alarmOverlay: boolean;
  /** `at`: set for a time of day (no pause or restart). `detail`: line under the name when it rings. */
  alarms: { id: string; label: string; time: string; state: 'running' | 'paused' | 'ringing'; pct: number; at: boolean; detail: string }[];
  notes: { id: string; title: string; text: string; icon: string; tasks: { id: string; text: string; done: boolean }[] }[];
}

export type WidgetCommand =
  | { type: 'alarm-pause' | 'alarm-resume' | 'alarm-restart' | 'alarm-remove' | 'alarm-snooze'; id: string }
  | { type: 'alarm-close' }
  | { type: 'note-unpin'; id: string }
  | { type: 'note-close' }
  | { type: 'note-task'; id: string; taskId: string };

export interface TimerRun {
  id: string;
  startedAt: string;
  acts: number[];
  finished: boolean;
  /** Character that owns the run (when another new character comes in, the run restarts). */
  character?: string;
  /**
   * Last act the campaign had when the run was made (4 while acts 5 and 6 have no guide). Records only compare runs
   * with the same last act. Missing on runs saved before 03/12/2026 (they are converted on load).
   */
  lastAct?: number;
}

export interface PersistedState {
  guide: { stepId: string | null; finished?: boolean };
  timer: {
    run: TimerRun | null;
    currentAct: number;
    manualPause: boolean;
  };
  history: TimerRun[];
}

/** Overlays that have their own size slider (Settings › Overlays). */
export type OverlaySizeKind = 'hud' | 'alarm' | 'note' | 'price' | 'compare';
export type OverlaySizes = Record<OverlaySizeKind, number>;
