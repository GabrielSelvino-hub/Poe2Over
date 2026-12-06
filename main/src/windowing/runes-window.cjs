'use strict';
/**
 * Runeshape rewards price panel (league Runes of Aldur): the player's key opens and closes a list of the rewards a
 * runeshape combination can give, with poe.ninja prices, right next to the game's "Runeshape Combinations" window.
 * Nothing is read from the screen and no key is sent to the game: the player looks at the game rows and compares.
 * The window never takes focus, except while the player types in its search box (like the price window's fields).
 */
const { BrowserWindow, screen, ipcMain } = require('electron');
const { foregroundInfo, foregroundHandle, restoreForeground } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { applyZoom, kindZoom } = require('./zoom.cjs');
const { placeOnGame, gameBounds } = require('./game-place.cjs');
const overlays = require('./overlays.cjs');
const overlayExclusive = require('./overlay-exclusive.cjs');
const overlayDrag = require('./overlay-drag.cjs');

/**
 * Where the game's runeshape window sits, as fractions of the game window's height (Exile-UI rune-ninja OCR region:
 * x = h/8, y = 11h/80, width = 17h/45). The panel goes just right of it, aligned with its top.
 */
const REGION_RIGHT = 1 / 8 + 17 / 45;
const REGION_TOP = 11 / 80;
const GAP = 8;
const MIN_SIZE = 120;
const MAX_SIZE = 1400;

/** Focus moving between the panel and the game: the focus poll does not close the panel for this long. */
const FOCUS_GRACE_MS = 300;
/** Checks that the search box really got the keyboard (Windows may refuse to bring the panel to the front). */
const FOCUS_CHECKS_MS = [0, 40, 80];

/** Content size in page pixels (the renderer reports it); the window is this times the zoom. */
const runesState = { visible: false, booting: false, width: 480, height: 500, prevFg: null, focusMovedAt: 0 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createRunesWindow() {
  overlayDrag.unpin('runes'); // a pin saved by an older version or a previous session does not carry over
  shared.runesWin = new BrowserWindow({
    width: runesState.width,
    height: runesState.height,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  shared.runesWin.setAlwaysOnTop(true, 'screen-saver');
  // Typing ended (the player clicked the game): the window stops taking focus again.
  shared.runesWin.on('blur', () => {
    if (shared.runesWin && !shared.runesWin.isDestroyed()) shared.runesWin.setFocusable(false);
  });
  // Own origin: Chromium zoom is per origin (another overlay's zoom would change this one).
  shared.runesWin.loadURL(overlays.overlayUrl('runes', 'runes'));
  shared.runesWin.webContents.on('did-finish-load', () => applyZoom(shared.runesWin));
  shared.runesWin.on('closed', () => {
    shared.runesWin = null;
    runesState.visible = false;
    runesState.prevFg = null;
  });
}

function windowSize() {
  const z = kindZoom('runes');
  return { width: Math.round(runesState.width * z), height: Math.round(runesState.height * z) };
}

/**
 * Where the player dragged it (kept inside the screen); never dragged: right of the game's runeshape window (top
 * aligned), or without the game the same spot on the screen under the mouse.
 */
function placeRunesWindow() {
  const size = windowSize();
  const saved = overlayDrag.savedPos('runes');
  if (saved) return shared.runesWin.setBounds(overlayDrag.clampToScreen(saved.x, saved.y, size.width, size.height));
  const ref = gameBounds() || screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  const fx = ref.width > 0 ? (ref.height * REGION_RIGHT + GAP) / ref.width : 0.5;
  placeOnGame(shared.runesWin, { fx, fy: REGION_TOP, anchor: 'top-left', ...size });
}

/** Drag by the top bar: the window follows the cursor until the button is released; the place is saved. */
const drag = overlayDrag.createWindowDrag({ getWin: () => shared.runesWin, onMoved: (b) => overlayDrag.savePos('runes', b) });

/** Pinned by the player: only × or the key close it (not a quick Esc, the game losing focus or another overlay). */
function isRunesPinned() {
  return overlayDrag.isPinnedCfg('runes');
}

async function openRunes() {
  if (runesState.booting) return dlog('runas: tecla ignorada', { motivo: 'abrindo' });
  if (!foregroundInfo().poeFocused) return dlog('runas: tecla ignorada', { motivo: 'jogo sem foco' });
  // One overlay at a time over the game (they would sit on top of each other).
  overlayExclusive.closeOthers('runes');
  if (!shared.runesWin || !shared.runesWin.__ready) {
    runesState.booting = true;
    let ok = false;
    try {
      if (!shared.runesWin) createRunesWindow();
      ok = await overlays.whenOverlayReady(shared.runesWin, '.rn');
    } finally {
      runesState.booting = false;
    }
    if (!ok || !shared.runesWin || !foregroundInfo().poeFocused) return dlog('runas: janela não abriu', { pronto: ok });
    // Turned off in Settings while the window was loading: it stays closed.
    if (shared.config?.runes?.enabled === false) return dlog('runas: janela não abriu', { motivo: 'desligado' });
  }
  // Another overlay may have opened while this window was loading: one at a time.
  overlayExclusive.closeOthers('runes');
  overlays.send(shared.runesWin, 'runes:show', null);
  placeRunesWindow();
  shared.runesWin.showInactive();
  runesState.visible = true;
  dlog('runas: aberto', { jogo: !!gameBounds() });
}

/** Gives the keyboard back to the game when the panel had it (the player was typing in the search). */
function giveBackFocus() {
  const win = shared.runesWin;
  const had = !!win && !win.isDestroyed() && win.isFocused();
  if (had) runesState.focusMovedAt = Date.now();
  if (win && !win.isDestroyed()) {
    if (had) win.blur();
    win.setFocusable(false);
  }
  if (had && runesState.prevFg) restoreForeground(runesState.prevFg);
  runesState.prevFg = null;
}

function closeRunes() {
  if (!runesState.visible) return;
  runesState.visible = false;
  drag.cancel();
  giveBackFocus();
  shared.runesWin?.hide();
  overlayDrag.unpin('runes');
}

/** Same key opens and closes. */
function toggleRunes() {
  if (runesState.visible) return closeRunes();
  openRunes().catch((err) => dlog('runas: erro', { msg: err.message }));
}

function isRunesOpen() {
  return runesState.visible;
}

/** The player is typing in the panel (it has the keyboard): losing the game's focus then does not close it. */
function isRunesFocused() {
  return !!shared.runesWin && !shared.runesWin.isDestroyed() && shared.runesWin.isFocused();
}

/** The keyboard was just asked for or given back: Windows takes a moment to move it, the panel must not close meanwhile. */
function isRunesFocusMoving() {
  return Date.now() - runesState.focusMovedAt < FOCUS_GRACE_MS;
}

/**
 * The player clicked the search box: the window takes the keyboard. Answers whether it really has it; when Windows
 * refused, the window goes back to not taking focus and the renderer keeps the box read-only (no letter is lost to the game
 * while the panel looks like it is typing).
 */
async function takeFocus() {
  const win = shared.runesWin;
  if (!win || win.isDestroyed() || !runesState.visible) return false;
  if (win.isFocused()) return true;
  runesState.prevFg = foregroundHandle();
  runesState.focusMovedAt = Date.now();
  win.setFocusable(true);
  for (const ms of FOCUS_CHECKS_MS) {
    if (ms) await sleep(ms);
    if (win.isDestroyed() || !runesState.visible) return false;
    if (win.isFocused()) return true;
    win.focus();
  }
  await sleep(FOCUS_CHECKS_MS[FOCUS_CHECKS_MS.length - 1]);
  if (!win.isDestroyed() && runesState.visible && win.isFocused()) return true;
  dlog('runas: busca sem foco', { motivo: 'Windows recusou' });
  if (!win.isDestroyed()) win.setFocusable(false);
  runesState.prevFg = null;
  runesState.focusMovedAt = Date.now();
  return false;
}

/** Overlay size changed in Settings: new zoom and window size, in the same place. */
function resizeRunesWindow() {
  if (!shared.runesWin || shared.runesWin.isDestroyed()) return;
  applyZoom(shared.runesWin);
  if (runesState.visible) placeRunesWindow();
}

function registerRunesIpc() {
  ipcMain.on('runes:close', () => closeRunes());
  ipcMain.on('runes:drag-start', () => drag.start());
  ipcMain.on('runes:drag-end', () => drag.end());
  ipcMain.on('runes:pin', (_e, on) => overlayDrag.setPinned('runes', on));
  // Settings › Overlays "Restore": back to the place next to the game's runeshape window.
  ipcMain.on('runes:reset-position', () => {
    overlayDrag.resetPos('runes');
    if (runesState.visible) placeRunesWindow();
  });
  ipcMain.on('runes:size', (_e, width, height) => {
    runesState.width = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(width) || runesState.width)));
    runesState.height = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(height) || runesState.height)));
    if (!shared.runesWin || shared.runesWin.isDestroyed() || drag.isDragging()) return;
    if (runesState.visible) placeRunesWindow();
    else {
      const b = shared.runesWin.getBounds();
      shared.runesWin.setBounds({ x: b.x, y: b.y, ...windowSize() });
    }
  });
  // Only when the player clicks the search box: the window takes the keyboard until ESC or a click on the game.
  ipcMain.handle('runes:focus', () => takeFocus());
  ipcMain.on('runes:blur', () => giveBackFocus());
}

overlayExclusive.registerOverlay('runes', { isOpen: isRunesOpen, close: closeRunes, isPinned: isRunesPinned });

Object.assign(exports, { createRunesWindow, toggleRunes, closeRunes, isRunesOpen, isRunesPinned, isRunesFocused, isRunesFocusMoving, resizeRunesWindow, registerRunesIpc });
