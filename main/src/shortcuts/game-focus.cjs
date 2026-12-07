'use strict';
/**
 * Environment: game focus and inactivity (AFK), and what changes on screen with them.
 */
const { BrowserWindow, powerMonitor } = require('electron');
const { foregroundInfo, restoreForeground, gameWindowExists, setExtraTitle, foregroundHandle, isBelowForeground } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const hotkeys = require('./hotkeys.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const overlays = require('../windowing/overlays.cjs');
const overlayLifecycle = require('../windowing/overlay-lifecycle.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');
const layoutWindow = require('../windowing/layout-window.cjs');
const overlayExclusive = require('../windowing/overlay-exclusive.cjs');

/** Pinned overlays hidden because the game went away (name -> true); they show again when it comes back. */
const awayHidden = new Set();

/**
 * Pinned overlay and the game left the front: hide it (it must not float over other programs); game back: show it
 * again without taking focus. An overlay closed meanwhile (× is impossible while hidden, but turning the feature off
 * closes it) is not shown again.
 */
function awayHide(name, win, pinnedOpen, gameHere) {
  if (!win || win.isDestroyed()) return void awayHidden.delete(name);
  if (!pinnedOpen) return void awayHidden.delete(name);
  if (!gameHere && !awayHidden.has(name)) {
    awayHidden.add(name);
    win.hide();
  } else if (gameHere && awayHidden.has(name)) {
    awayHidden.delete(name);
    win.showInactive();
  }
}
// --- slot: gems ---
const gemsWindow = require('../windowing/gems-window.cjs');

// --- slot: tree ---
const treeWindow = require('../windowing/tree-window.cjs');

// --- slot: stash ---
const stashWindow = require('../windowing/stash-window.cjs');

// --- slot: runes ---
const runesWindow = require('../windowing/runes-window.cjs');

const widgets = require('../windowing/widgets.cjs');
const { showOverlay, hideOverlay } = require('../windowing/overlay-show.cjs');

/** Which of our windows has the keyboard focus (by role, never by title): finds what takes focus away from the game. */
function focusedOwnWindow() {
  const win = BrowserWindow.getFocusedWindow();
  if (!win) return '';
  const roles = { mainWin: 'principal', hudWin: 'hud', itemWin: 'item', macroWin: 'macros', regexWin: 'regex', priceWin: 'preço', priceTipWin: 'preço-dica', compareWin: 'comparar', layoutWin: 'layouts', gemsWin: 'gemas', treeWin: 'árvore', stashWin: 'baú', runesWin: 'runas' };
  for (const [key, role] of Object.entries(roles)) if (shared[key] === win) return role;
  if (Object.values(shared.widgetWins || {}).includes(win)) return 'widget';
  return 'outra';
}

/** Turns global hotkeys on/off depending on whether the game (or the price window) is in the foreground. */
function syncHotkeys(fg = stableForeground()) {
  const priceFocused = !!shared.priceWin && !shared.priceWin.isDestroyed() && shared.priceWin.isFocused();
  // No focus detection = no hotkeys (fails closed: keys must never reach another window).
  const want = fg.poeFocused || priceFocused;
  if (want !== shared.hotkeysActive) {
    // Only the window class (never the title, which may hold personal data): used to find what steals focus from the game.
    const own = focusedOwnWindow();
    dlog('foco', { jogo: want, via: fg.via || '', classe: fg.className || '(nenhuma)', nossa: own !== '', ...(own ? { janela: own } : {}) });
    // Recognized by a tolerant strategy: logs how (never the window title, which may hold personal data).
    if (fg.via && fg.via !== 'classe+título') dlog('jogo reconhecido por estratégia alternativa', { via: fg.via, classe: fg.className });
    shared.hotkeysActive = want;
    hotkeys.registerHotkeys();
  }
  overlayLifecycle.trackGameForOverlays(fg.available && fg.poeFocused);
}

/* Last PoE2 window that was in the foreground: focus returns to it when the Guide goes away. */
let lastEnvSent = '';

let lastPoeHwnd = null;
let lastPoeAt = 0;
let returnHwnd = null;

/** Called when the Guide shows up: remembers the game (if it was focused recently) to give focus back on hide. */
function rememberGame() {
  if (lastPoeHwnd && Date.now() - lastPoeAt < 3000) returnHwnd = lastPoeHwnd;
  // Opened from elsewhere (tray, another app): an old handle would pull the game over what the player is using.
  else if (!shared.mainWin || shared.mainWin.isDestroyed() || !shared.mainWin.isVisible()) returnHwnd = null;
}

/** The player went back to the game by themselves (clicked it): nothing to give back later. */
function forgetGame() {
  returnHwnd = null;
}

/** Checks after giving focus back: Windows may still refuse it, so it is asked again (logged to explain a lost focus). */
const GIVE_BACK_RETRY_MS = [80, 250];

/**
 * Gives focus back to the game when the Guide is hidden/minimized (otherwise the game stayed unfocused until a click).
 * Called while the Guide is still in front: Windows lets the app in front hand the focus over, but often refuses a
 * request from an app already in the background (opening/closing the Guide fast or Alt+Tab lost the game's focus).
 */
function giveBackToGame() {
  const h = returnHwnd;
  returnHwnd = null;
  if (!h) return;
  restoreForeground(h);
  for (const ms of GIVE_BACK_RETRY_MS) {
    setTimeout(() => {
      const fg = foregroundInfo();
      if (!fg.available || fg.poeFocused || BrowserWindow.getFocusedWindow() !== null) return;
      dlog('foco: devolvendo ao jogo de novo', { ms, classe: fg.className || '' });
      restoreForeground(h);
    }, ms);
  }
}

/**
 * Tolerant game focus: between windows, Windows reports "none" (or a passing window,
 * such as the Steam overlay) for an instant. That dropped hotkeys, hid the HUD and paused the timer
 * ("game keeps losing focus"). It only counts as lost if it lasts more than 700 ms.
 */
let fgLostSince = 0;

function stableForeground() {
  const fg = foregroundInfo();
  if (!fg.available || fg.poeFocused) {
    fgLostSince = 0;
    return fg;
  }
  if (!shared.lastFg?.poeFocused) return fg;
  if (!fgLostSince) fgLostSince = Date.now();
  return Date.now() - fgLostSince < 700 ? { ...fg, poeFocused: true } : fg;
}

let gameElevated = false;

// "Game not found": neither focused nor with an open window (PoE class) for more than 8 s. Checked every 3 s.
let gameMissing = false;

let gameSeenAt = Date.now();
let gameCheckAt = 0;

function updateGameMissing(fg) {
  const now = Date.now();
  if (!fg.available) {
    gameMissing = false;
    return;
  }
  if (fg.poeFocused) gameSeenAt = now;
  else if (now - gameCheckAt >= 3000) {
    gameCheckAt = now;
    if (gameWindowExists() !== false) gameSeenAt = now; // found the window (or could not check): no warning
  }
  const missing = now - gameSeenAt > 8000 && !process.env.GDE_SNAPSHOT_DIR;
  if (missing !== gameMissing) {
    gameMissing = missing;
    dlog('jogo não encontrado', { ausente: missing });
  }
}

/**
 * Runs the listeners of `shared.onGameFocused` after this check ends (file work on a slow disk never delays hotkeys and
 * overlays right when the player is back in the game); a failing one never stops the others. Only the error code is logged.
 */
function notifyGameFocused() {
  for (const fn of shared.onGameFocused) {
    setImmediate(() => {
      try {
        fn();
      } catch (err) {
        dlog('foco: aviso falhou', { code: (err && (err.code || err.name)) || 'error' });
      }
    });
  }
}

function pollEnv() {
  setExtraTitle(shared.config?.window?.gameTitle);
  const fg = stableForeground();
  const gained = fg.available && fg.poeFocused && !shared.lastFg?.poeFocused;
  shared.lastFg = fg;
  if (gained) notifyGameFocused();
  if (fg.poeFocused && fg.available) {
    lastPoeHwnd = foregroundHandle();
    lastPoeAt = Date.now();
  }
  if (macroMenu.isMacroOpen() && !process.env.GDE_SNAPSHOT_DIR && (!fg.poeFocused || macroMenu.macroOpenMs() > 15000)) {
    dlog('macros: menu fechou sozinho', { motivo: fg.poeFocused ? 'tempo' : 'jogo sem foco' });
    macroMenu.closeMacroMenu();
  }
  if (regexMenu.isRegexOpen() && !process.env.GDE_SNAPSHOT_DIR && (!fg.poeFocused || regexMenu.regexOpenMs() > 30000)) {
    dlog('regex rapida: menu fechou sozinho', { motivo: fg.poeFocused ? 'tempo' : 'jogo sem foco' });
    regexMenu.closeRegexMenu();
  }
  // Pinned overlays hide while the game is away and come back with it (same as the pinned tree).
  if (!process.env.GDE_SNAPSHOT_DIR) {
    awayHide('layouts', shared.layoutWin, layoutWindow.isLayoutsOpen() && layoutWindow.isLayoutsPinned(), !!fg.poeFocused);
    awayHide('gems', shared.gemsWin, gemsWindow.isGemsShown() && gemsWindow.isGemsPinned(), !!fg.poeFocused);
    // The runes panel has the keyboard while the player types in its search: that is not "away".
    const runesHere = !!fg.poeFocused || runesWindow.isRunesFocused() || runesWindow.isRunesFocusMoving();
    awayHide('runes', shared.runesWin, runesWindow.isRunesOpen() && runesWindow.isRunesPinned(), runesHere);
  }
  // Zone layouts belong to the game: they close when the player leaves it (the key opens them again); pinned ones stay.
  if (layoutWindow.isLayoutsOpen() && !layoutWindow.isLayoutsPinned() && !fg.poeFocused && !process.env.GDE_SNAPSHOT_DIR) {
    dlog('layouts: fechou sozinho', { motivo: 'jogo sem foco' });
    layoutWindow.closeLayouts();
  }
  // Phase 1 overlays that belong to the game close when it loses focus (one block per slot).
  // --- slot: gems ---
  if (gemsWindow.isGemsOpen() && !gemsWindow.isGemsPinned() && !fg.poeFocused && !process.env.GDE_SNAPSHOT_DIR) {
    dlog('gemas: fechou sozinho', { motivo: 'jogo sem foco' });
    gemsWindow.closeGems();
  }

  // --- slot: tree ---
  // Not pinned: closes when the game loses focus. Pinned: hidden while the game is away, back when it returns.
  if (treeWindow.isTreeOpen() && !process.env.GDE_SNAPSHOT_DIR) {
    if (!fg.poeFocused && !overlayExclusive.isPinned('tree')) dlog('árvore: fechou sozinha', { motivo: 'jogo sem foco' });
    treeWindow.setTreeGameFocus(!!fg.poeFocused);
  }

  // --- slot: stash ---
  if (stashWindow.isStashOpen() && !fg.poeFocused && !process.env.GDE_SNAPSHOT_DIR) {
    dlog('baú: preços escondidos', { motivo: 'jogo sem foco' });
    stashWindow.hideStash();
  }

  // --- slot: runes ---
  // The runeshape panel belongs to the game too; while the player types in its search box it has the focus and stays.
  // Right after the keyboard is asked for or given back, Windows is still moving it: the panel waits that moment out.
  // Pinned by the player, it stays until × or its key.
  if (runesWindow.isRunesOpen() && !runesWindow.isRunesPinned() && !fg.poeFocused && !runesWindow.isRunesFocused() && !runesWindow.isRunesFocusMoving() && !process.env.GDE_SNAPSHOT_DIR) {
    dlog('runas: fechou sozinho', { motivo: 'jogo sem foco' });
    runesWindow.closeRunes();
  }

  // Game running as administrator and the Guide not: Windows does not deliver global keys (only when the window really is the game).
  // Time without focus is not enough: the player may be reading the Guide with the game open.
  if (!fg.poeFocused && gameElevated && Date.now() - lastPoeAt > 10000 && !process.env.GDE_FAKE_ELEVATED && gameWindowExists() === false) {
    gameElevated = false; // the game was closed: the (!) warning goes away
    dlog('jogo como administrador', { elevado: false });
  }
  if (fg.poeFocused && fg.via && fg.gameElevated !== gameElevated) {
    gameElevated = !!fg.gameElevated;
    dlog('jogo como administrador', { elevado: gameElevated });
  }
  if (process.env.GDE_FAKE_ELEVATED) gameElevated = true; // only to see the (!) warning on screen without the game
  updateGameMissing(fg);
  syncHotkeys(fg);
  widgets.evalWidgets(fg);
  // The game may put itself on top again (also "topmost") when focused: raise the overlays again without stealing focus.
  // Olho O Poe Aee!: only when the game really is above them (raising every second made Windows recompose the screen for nothing).
  if (fg.poeFocused) {
    try {
      if (shared.hudWin && !shared.hudWin.isDestroyed() && shared.hudWin.isVisible() && isBelowForeground(shared.hudWin.getNativeWindowHandle())) shared.hudWin.moveTop();
      widgets.raiseShownWidgets();
    } catch {
      /* ignore */
    }
  }
  const ours = BrowserWindow.getFocusedWindow() !== null;
  const idleSec = powerMonitor.getSystemIdleTime();
  const env = { focusDetection: fg.available, poeFocused: fg.poeFocused, appFocused: ours, idleSec, hotkeyConflicts: [...shared.hotkeyConflicts], gameElevated, gameMissing };
  // Only notifies the main window when something changed (AFK only matters per whole second).
  const envKey = `${env.focusDetection}|${env.poeFocused}|${env.appFocused}|${Math.floor(idleSec)}|${env.hotkeyConflicts.join(',')}|${gameElevated}|${gameMissing}`;
  if (envKey !== lastEnvSent) {
    lastEnvSent = envKey;
    overlays.send(shared.mainWin, 'env:update', env);
  }

  // The HUD only shows inside the game: PoE2 in the foreground and the character in an area
  // (hidden on the login/character selection screen and when another window, the app included, is in front).
  if (shared.hudWin && !shared.hudWin.isDestroyed()) {
    const wanted = shared.config?.hud?.enabled !== false;
    const onlyWithGame = shared.config?.hud?.onlyWithGame !== false;
    // Character in the atlas/endgame (campaign done): the act tracker does not show.
    const hideOutside = shared.config?.hud?.hideOutsideCampaign !== false;
    const inGame = shared.game.hasArea && !shared.game.atLogin && (!hideOutside || shared.game.campaign);
    const focusOk = !onlyWithGame || !fg.available || fg.poeFocused || shared.dragTimer !== null || (shared.overGame && !!shared.mainWin && shared.mainWin.isVisible());
    const visible = wanted && inGame && focusOk;
    const key = String(visible);
    if (key !== shared.lastEnvKey) {
      shared.lastEnvKey = key;
      if (visible) showOverlay(shared.hudWin);
      else hideOverlay(shared.hudWin);
    }
  }
}

Object.assign(exports, { rememberGame, forgetGame, giveBackToGame, pollEnv, syncHotkeys });
