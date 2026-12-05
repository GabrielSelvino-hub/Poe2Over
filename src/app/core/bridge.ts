import type { AppConfig, EnvInfo, HudSnapshot, LogEvent, PersistedState, WidgetCommand, WidgetKind, WidgetSnapshot } from './models';

type Unsub = () => void;

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'installing' | 'error';
  current: string;
  kind: 'installed' | 'portable' | 'dev';
  latest?: string;
  url?: string;
  notes?: string;
  progress?: number;
  error?: string;
  checkedAt?: number;
}

export interface ObsStatus {
  running: boolean;
  port: number;
  error: string;
}

export interface QuickRegexItem {
  id: string;
  name: string;
  variants: string[];
}

export interface QuickRegexPayload {
  items: QuickRegexItem[];
  last: string | null;
}

export interface HudCommand {
  type: 'prev' | 'next' | 'openRoute' | 'pause' | 'close';
}

/** Response of price requests (the main process never throws: it returns ok/error). */
export type PriceReply<T> = { ok: true; data: T } | { ok: false; error: string; retry?: number };

export type SocialReply<T = unknown> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string };
export type SocialCaptureMode = 'gear' | 'stash' | 'loan' | null;
export interface SocialDeepLink {
  action: string;
  code: string;
}
export interface SocialSessionInfo {
  authenticated: boolean;
  user: {
    id: string;
    displayName: string;
    poeAccount: string;
    shareCode: string;
    shareEnabled: boolean;
    dev?: boolean;
  } | null;
}

/** Reasons the local filter operations can fail (the main process never returns paths or raw error text). */
export type FilterErrorCode =
  | 'unsupported'
  | 'denied'
  | 'canceled'
  | 'folder-missing'
  | 'not-found'
  | 'no-permission'
  | 'not-recognized'
  | 'invalid-name'
  | 'invalid-content'
  | 'invalid-encoding'
  | 'too-large'
  | 'integrity'
  | 'io';
export type FilterFail = { ok: false; code: FilterErrorCode; folder?: string | null };
export interface LocalFilterFile {
  name: string;
  size: number;
  mtimeMs: number;
}
export interface LocalFilterContent {
  name: string;
  content: string;
  sizeBytes: number;
}
/** A downloaded revision handed back to the main process to be saved as a new file. */
export interface FilterInstallRequest {
  title: string;
  version: string;
  content: string;
  sha256: string;
}
export type FilterInstallReply =
  | { ok: true; status: 'installed' | 'already' | 'saved'; fileName: string; folder?: string | null }
  | FilterFail;

export interface ExiladoPriceApi {
  onShow(cb: (p: { text: string; locked: boolean }) => void): Unsub;
  size(height: number): void;
  close(): void;
  /** Pins the window: it only closes with ×, Esc or unpinning (useful for a screenshot). */
  pin(on: boolean): void;
  dragStart(): void;
  dragEnd(): void;
  /** Preview of the listing under the mouse (null = left the row); `rowTop` = top of the row in the price window, in px. */
  tip(item: unknown | null, rowTop: number): void;
  onTip(cb: (item: unknown) => void): Unsub;
  tipSize(height: number): void;
  /** Asks for the keyboard to type in a field (the window normally does not steal focus from the game). */
  focus(): void;
  blur(): void;
  /** Kept for the whole session; `force` asks the site again. */
  leagues(force?: boolean): Promise<PriceReply<{ list: { id: string; text: string }[]; suggested: string }>>;
  data(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  /** Modifiers from the Portuguese (br) trade site, to translate items from a Portuguese client. */
  statsPt(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  search(league: string, query: unknown): Promise<PriceReply<{ id: string; result: string[]; total: number; inexact: boolean }>>;
  fetch(ids: string[], queryId: string): Promise<PriceReply<unknown[]>>;
  exchange(league: string, query: unknown): Promise<PriceReply<{ id: string; total: number; result: unknown[] }>>;
  /** Sends the whisper message of a listing to the game chat (one message per click). */
  whisper(text: string): void;
  /** poe.ninja prices (memory only, renewed while in use); `force` downloads now. `at` = download time. */
  ninja(league: string, type: string, force?: boolean): Promise<PriceReply<{ at: number; rates: Record<string, number>; primary: string; lines: Record<string, { name: string; value: number; change: number | null; volume: number | null; detailsId: string; image: string; spark: number[] }> } | null>>;
}

export interface ExiladoBridge {
  isElectron: boolean;
  config: {
    get(): Promise<Partial<AppConfig> | null>;
    set(cfg: AppConfig): Promise<boolean>;
    onChanged(cb: (cfg: Partial<AppConfig>) => void): Unsub;
  };
  state: { get(): Promise<PersistedState | null>; set(data: PersistedState): Promise<boolean> };
  log: {
    onEvent(cb: (ev: LogEvent) => void): Unsub;
    status(): Promise<{ file: string | null }>;
    restart(): Promise<{ file: string | null }>;
    candidates(): Promise<{ file: string; mtime: number; size: number }[]>;
    pick(): Promise<string | null>;
  };
  env: { onUpdate(cb: (env: EnvInfo) => void): Unsub };
  clipboard: { write(text: string): Promise<boolean> };
  files: {
    saveCsv(fileName: string, content: string): Promise<string>;
    openExports(): Promise<string>;
    openExternal(url: string): Promise<boolean>;
  };
  channel: {
    get(): Promise<ChannelStatus | null>;
    refresh(): Promise<ChannelStatus | null>;
    onStatus(cb: (s: ChannelStatus) => void): Unsub;
  };
  obs: {
    status(): Promise<ObsStatus>;
    /** OBS wants to see the open app (on/off): the main window records its own DOM only while this holds. */
    onAppView(cb: (on: boolean) => void): Unsub;
    onAppSnapshot(cb: () => void): Unsub;
    appEvent(payload: { base: string; event: unknown }): void;
  };
  update: {
    get(): Promise<UpdateStatus | null>;
    check(): Promise<UpdateStatus>;
    install(): Promise<void>;
    onStatus(cb: (s: UpdateStatus) => void): Unsub;
  };
  macros: {
    onShow(cb: (items: { label: string; command: string; icon?: string }[]) => void): Unsub;
    run(index: number): void;
    close(): void;
    size(height: number): void;
  };
  regex: {
    onShow(cb: (p: QuickRegexPayload) => void): Unsub;
    onKey(cb: (key: string) => void): Unsub;
    pick(id: string, variant: number): void;
    close(): void;
    size(height: number): void;
  };
  item: {
    onShow(cb: (text: string) => void): Unsub;
    size(height: number): void;
    hide(): void;
    interactive(on: boolean): void;
    /** Opens Craft of Exile with the item (text copied from the game) already imported. */
    craftOfExile(text: string): void;
  };
  price: ExiladoPriceApi;
  widgets: {
    sendState(s: WidgetSnapshot): void;
    onState(cb: (s: WidgetSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: WidgetCommand): void;
    onCommand(cb: (cmd: WidgetCommand) => void): Unsub;
    size(kind: WidgetKind, height: number): void;
    dragStart(kind: WidgetKind): void;
    dragEnd(kind: WidgetKind): void;
  };
  hud: {
    sendState(s: HudSnapshot): void;
    onState(cb: (s: HudSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: HudCommand): void;
    onCommand(cb: (cmd: HudCommand) => void): Unsub;
    setRects(rects: { x: number; y: number; w: number; h: number }[]): void;
    dragStart(): void;
    dragEnd(): void;
    resetPosition(): void;
  };
  /** Clan loot filters: no call takes a path; the main process decides every location. */
  filters: {
    /** .filter files in Documents\My Games\Path of Exile 2 (names and sizes only). */
    list(): Promise<({ ok: true; folder: string | null; custom: boolean; files: LocalFilterFile[] } | FilterFail)>;
    read(name: string): Promise<({ ok: true } & LocalFilterContent) | FilterFail>;
    /** System dialog to choose a .filter file from anywhere (e.g. Downloads). */
    pick(): Promise<({ ok: true } & LocalFilterContent) | FilterFail>;
    /** System dialog to choose the game's own "Path of Exile 2" folder when it could not be found or written. */
    chooseFolder(): Promise<{ ok: true; folder: string } | FilterFail>;
    /** Saves as a NEW file in the recognized folder; never overwrites and never activates anything in the game. */
    install(rev: FilterInstallRequest): Promise<FilterInstallReply>;
    /** Fallback: "Save as…" dialog. */
    saveAs(rev: FilterInstallRequest): Promise<FilterInstallReply>;
  };
  social: {
    getSession(): Promise<SocialSessionInfo>;
    setSession(s: { token: string; user: SocialSessionInfo['user'] }): Promise<boolean>;
    clearSession(): Promise<boolean>;
    request<T = unknown>(opts: { baseUrl: string; method?: string; pathname: string; body?: unknown; skipAuth?: boolean }): Promise<SocialReply<T>>;
    setCaptureMode(mode: SocialCaptureMode): void;
    onCapturedItem(cb: (payload: { mode: Exclude<SocialCaptureMode, null>; text: string }) => void): Unsub;
    onDeepLink(cb: (dl: SocialDeepLink) => void): Unsub;
    consumeDeepLink(): Promise<SocialDeepLink | null>;
  };
}

/** Browser implementation (ng serve without Electron) to develop the interface. */
function browserFallback(): ExiladoBridge {
  const noop = () => () => {};
  const read = <T>(k: string): T | null => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null') as T;
    } catch {
      return null;
    }
  };
  const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
  const appOnly = () => ((read<AppConfig>('gde-config')?.ui?.lang ?? navigator.language).startsWith('en') ? 'Only available in the app.' : 'Disponível só no aplicativo.');
  return {
    isElectron: false,
    config: {
      get: async () => read('gde-config'),
      set: async (c) => (write('gde-config', c), true),
      onChanged: noop,
    },
    state: {
      get: async () => read('gde-state'),
      set: async (s) => (write('gde-state', s), true),
    },
    log: {
      onEvent: noop,
      status: async () => ({ file: null }),
      restart: async () => ({ file: null }),
      candidates: async () => [],
      pick: async () => null,
    },
    env: { onUpdate: noop },
    clipboard: { write: async (t) => (await navigator.clipboard?.writeText(t), true) },
    files: {
      saveCsv: async (name) => name,
      openExports: async () => '',
      openExternal: async (url) => (window.open(url, '_blank'), true),
    },
    channel: { get: async () => null, refresh: async () => null, onStatus: noop },
    obs: { status: async () => ({ running: false, port: 0, error: '' }), onAppView: noop, onAppSnapshot: noop, appEvent: () => {} },
    update: { get: async () => null, check: async () => ({ state: 'none', current: '0.0.0', kind: 'dev' }), install: async () => {}, onStatus: noop },
    macros: { onShow: noop, run: () => {}, close: () => {}, size: () => {} },
    regex: { onShow: noop, onKey: noop, pick: () => {}, close: () => {}, size: () => {} },
    item: { onShow: noop, size: () => {}, hide: () => {}, interactive: () => {}, craftOfExile: () => {} },
    price: {
      onShow: noop,
      size: () => {},
      close: () => {},
      pin: () => {},
      dragStart: () => {},
      dragEnd: () => {},
      tip: () => {},
      onTip: noop,
      tipSize: () => {},
      focus: () => {},
      blur: () => {},
      leagues: async () => ({ ok: false, error: appOnly() }),
      data: async () => ({ ok: false, error: appOnly() }),
      statsPt: async () => ({ ok: false, error: appOnly() }),
      search: async () => ({ ok: false, error: appOnly() }),
      fetch: async () => ({ ok: false, error: appOnly() }),
      exchange: async () => ({ ok: false, error: appOnly() }),
      ninja: async () => ({ ok: false, error: appOnly() }),
      whisper: () => {},
    },
    widgets: {
      sendState: () => {},
      onState: noop,
      ready: () => {},
      onRequestState: noop,
      command: () => {},
      onCommand: noop,
      size: () => {},
      dragStart: () => {},
      dragEnd: () => {},
    },
    hud: {
      sendState: () => {},
      onState: noop,
      ready: () => {},
      onRequestState: noop,
      command: () => {},
      onCommand: noop,
      setRects: () => {},
      dragStart: () => {},
      dragEnd: () => {},
      resetPosition: () => {},
    },
    filters: {
      list: async () => ({ ok: false, code: 'unsupported' }),
      read: async () => ({ ok: false, code: 'unsupported' }),
      pick: async () => ({ ok: false, code: 'unsupported' }),
      chooseFolder: async () => ({ ok: false, code: 'unsupported' }),
      install: async () => ({ ok: false, code: 'unsupported' }),
      saveAs: async () => ({ ok: false, code: 'unsupported' }),
    },
    social: {
      getSession: async () => {
        const s = read<{ token: string; user: SocialSessionInfo['user'] }>('poe2over-social-session');
        return s?.token ? { authenticated: true, user: s.user ?? null } : { authenticated: false, user: null };
      },
      setSession: async (s) => (write('poe2over-social-session', s), true),
      clearSession: async () => (localStorage.removeItem('poe2over-social-session'), true),
      request: async <T = unknown>(opts: { baseUrl: string; method?: string; pathname: string; body?: unknown; skipAuth?: boolean }): Promise<SocialReply<T>> => {
        try {
          const cleanBase = opts.baseUrl.trim().replace(/\/+$/, '');
          const s = read<{ token: string }>('poe2over-social-session');
          const res = await fetch(cleanBase + opts.pathname, {
            method: opts.method || 'GET',
            headers: {
              Accept: 'application/json',
              ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
              ...(!opts.skipAuth && s?.token ? { Authorization: `Bearer ${s.token}` } : {}),
            },
            body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
          });
          const text = await res.text();
          let json: unknown = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            /* ignore */
          }
          if (!res.ok) {
            return { ok: false, status: res.status, error: (json as { error?: string })?.error || `HTTP ${res.status}` };
          }
          return { ok: true, status: res.status, data: json as T };
        } catch {
          return { ok: false, status: 0, error: 'Sem conexão com a API.' };
        }
      },
      setCaptureMode: () => {},
      onCapturedItem: noop,
      onDeepLink: noop,
      consumeDeepLink: async () => null,
    },
  };
}

declare global {
  interface Window {
    exilado?: ExiladoBridge;
  }
}

export const bridge: ExiladoBridge = window.exilado ?? browserFallback();

/** Status of the author's live stream (comes from the public status file on GitHub). */
export interface ChannelStatus {
  live: boolean;
  title: string;
  game: string;
  viewers: number;
}
