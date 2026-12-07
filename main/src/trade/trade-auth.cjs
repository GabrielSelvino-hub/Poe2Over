'use strict';
/**
 * Trade site login, the Exiled Exchange 2 way: the player signs in on the official site inside a window of the app.
 * The app never sees the password and never shows or sends the session cookie anywhere else: it stays in a session of its own
 * (`persist:ggg-trade`) and goes only with requests to the official trade site (credentials 'include').
 * On disk the cookies are encrypted with the Windows user's key (DPAPI, Electron fuse `enableCookieEncryption` in package.json).
 */
const { BrowserWindow, session, shell } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { tr } = require('../app/lang.cjs');

const PARTITION = 'persist:ggg-trade';
const SITE = 'https://www.pathofexile.com';
/** Pages the login window may open itself; anything else goes to the system browser. */
const LOGIN_HOSTS = [/(^|\.)pathofexile\.com$/i, /(^|\.)steamcommunity\.com$/i, /(^|\.)steampowered\.com$/i];
/** The login state is asked again at most once every 5 minutes (or right after the login window closes). */
const STATUS_TTL_MS = 5 * 60 * 1000;
/** How long the site's session cookie is kept on disk (renewed whenever the site sends it again). */
const KEEP_SESSION_S = 90 * 24 * 60 * 60;

let configured = false;
let loginWin = null;
let loginDone = null;
/** Last known state: { loggedIn, account, checkedAt }. */
let state = { loggedIn: false, account: '', checkedAt: 0 };

/** Session holding the site's cookies; created on first use. */
function authSession() {
  const ses = session.fromPartition(PARTITION);
  if (!configured) {
    configured = true;
    // The user agent stays Electron's default (it names the app), like EE2: changing it makes Cloudflare loop on its check.
    // Same fix as Exiled Exchange 2: Cloudflare marks cookies as Partitioned and fetch has no partition key, so drop it.
    ses.webRequest.onHeadersReceived((details, next) => {
      const headers = details.responseHeaders || {};
      for (const name of Object.keys(headers)) {
        if (name.toLowerCase() !== 'set-cookie') continue;
        headers[name] = headers[name].map((c) => c.split(';').filter((p) => p.trim().toLowerCase() !== 'partitioned').join(';'));
      }
      next({ responseHeaders: headers });
    });
    // The login page needs nothing from the computer (camera, notifications...).
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    // The site's session cookie has no expiry date, so Chromium would drop it when the app closes and the player would
    // sign in again every time. Like a browser that restores the session, it is kept in this session's own store
    // until the player signs out or the site ends the session (then /my-account answers 401).
    ses.cookies.on('changed', (_ev, cookie, _cause, removed) => {
      if (removed || !cookie.session || cookie.name !== 'POESESSID' || !/(^|\.)pathofexile\.com$/i.test(cookie.domain || '')) return;
      writeCookie(ses, cookie, Math.floor(Date.now() / 1000) + KEEP_SESSION_S).catch((err) =>
        dlog('trade login: sessão não guardada', { msg: err.message }),
      );
    });
    void resealSession(ses);
  }
  return ses;
}

/** Writes the site's session cookie again with the given expiry and saves the store to disk. */
async function writeCookie(ses, cookie, expirationDate) {
  await ses.cookies.set({
    url: SITE,
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    expirationDate,
  });
  await ses.cookies.flushStore();
}

/** Sessions saved before cookie encryption was turned on sit on disk as plain text: write the cookie once more, encrypted. */
async function resealSession(ses) {
  try {
    const cookie = (await ses.cookies.get({ url: SITE, name: 'POESESSID' })).find((c) => !c.session);
    if (cookie) await writeCookie(ses, cookie, cookie.expirationDate);
  } catch (err) {
    dlog('trade login: sessão não regravada', { msg: err.message });
  }
}

/** Opens outside the window: web pages in the system browser, `steam://` in the Steam app (sign in through Steam). */
function openOutside(url) {
  if (/^(https|steam):/i.test(url)) void shell.openExternal(url);
  dlog('trade login: aberto fora da janela', { url: String(url).slice(0, 80) });
}

function isLoginHost(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && LOGIN_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** Is this the login window's page? Only it may leave the app's own pages (main.cjs blocks every other one). */
function isLoginContents(wc) {
  return !!loginWin && !loginWin.isDestroyed() && loginWin.webContents === wc;
}

/** Any cookie of the site at all? Without one there is nothing to ask the site. */
async function hasSiteCookie() {
  const list = await authSession().cookies.get({ url: SITE, name: 'POESESSID' });
  return list.length > 0;
}

/**
 * The account page answers 200 when signed in and 401 or a redirect to /login otherwise.
 * Anything else (Cloudflare 403, site down) = unknown: returns null and the last state is kept.
 */
async function askSite() {
  const res = await authSession().fetch(`${SITE}/my-account`, {
    credentials: 'include',
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401 || (res.status >= 300 && res.status < 400)) return { loggedIn: false, account: '' };
  if (res.status !== 200) {
    dlog('trade login: estado desconhecido', { status: res.status });
    return null;
  }
  const html = await res.text().catch(() => '');
  const m = /\/account\/view-profile\/([^"'/?#<\s]+)/i.exec(html);
  let account = '';
  if (m) {
    try {
      account = decodeURIComponent(m[1]).slice(0, 64);
    } catch {
      account = '';
    }
  }
  return { loggedIn: true, account };
}

function publicState() {
  return { loggedIn: state.loggedIn, account: state.account };
}

/** Login state shown in Settings; `force` asks the site even inside the 5 minutes. */
async function status(force = false) {
  if (!force && state.checkedAt && Date.now() - state.checkedAt < STATUS_TTL_MS) return publicState();
  try {
    if (!(await hasSiteCookie())) {
      state = { loggedIn: false, account: '', checkedAt: Date.now() };
    } else {
      const site = await askSite();
      state = site ? { ...site, checkedAt: Date.now() } : { ...state, checkedAt: 0 };
    }
  } catch (err) {
    // No answer: keep what was known, but ask again next time.
    dlog('trade login: estado sem resposta', { msg: err.message });
    state = { ...state, checkedAt: 0 };
  }
  return publicState();
}

/** The trade site refused the session (401/403 while signed in): ask again next time. */
function markMaybeExpired() {
  if (state.loggedIn) state = { ...state, checkedAt: 0 };
}

/** Opens the official login page in a window of the app; resolves with the state when the window closes. */
function login() {
  if (loginWin && !loginWin.isDestroyed()) {
    loginWin.show();
    loginWin.focus();
    return loginDone;
  }
  authSession();
  const parent = shared.mainWin && !shared.mainWin.isDestroyed() ? shared.mainWin : undefined;
  const win = new BrowserWindow({
    width: 980,
    height: 760,
    parent,
    backgroundColor: '#181613',
    title: tr('Entrar no site de trade', 'Sign in to the trade site'),
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // No preload: the site gets nothing from the app.
    },
  });
  loginWin = win;
  win.removeMenu();
  // Other sites (help, terms, social links) open in the system browser; the window stays on the login.
  // Popups of the login pages (Steam, Google...) stay in this window, so the sign-in ends here.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isLoginHost(url)) void win.loadURL(url);
    else openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (ev, url) => {
    if (isLoginHost(url)) return;
    ev.preventDefault();
    openOutside(url);
  });
  win.webContents.on('did-fail-load', (_ev, code, desc, url, isMain) => {
    if (isMain && code !== -3) dlog('trade login: página não abriu', { code, desc, url: String(url).slice(0, 80) });
  });
  // Back on the site outside the login pages = signed in: confirm with the site and close by itself.
  win.webContents.on('did-navigate', async (_ev, url) => {
    let u;
    try {
      u = new URL(url);
    } catch {
      return;
    }
    if (!/(^|\.)pathofexile\.com$/i.test(u.hostname) || /^\/login/i.test(u.pathname)) return;
    // The site sends the player to the account page after signing in: that page opening is the proof.
    if (/^\/my-account/i.test(u.pathname)) state = { loggedIn: true, account: state.account, checkedAt: 0 };
    const now = await status(true);
    if (now.loggedIn && !win.isDestroyed()) win.close();
  });
  loginDone = new Promise((resolve) => {
    win.on('closed', async () => {
      loginWin = null;
      resolve(await status(true));
    });
  });
  void win.loadURL(`${SITE}/login`);
  dlog('trade login: janela aberta');
  return loginDone;
}

/** Signs out on this computer: wipes the session of the login window (cookies and site data). */
async function logout() {
  if (loginWin && !loginWin.isDestroyed()) loginWin.close();
  const ses = authSession();
  await ses.clearStorageData();
  await ses.clearCache();
  state = { loggedIn: false, account: '', checkedAt: Date.now() };
  dlog('trade login: saiu');
  return publicState();
}

Object.assign(exports, { authSession, status, login, logout, markMaybeExpired, isLoginContents });
