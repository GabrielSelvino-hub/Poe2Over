'use strict';
/**
 * Prices over a special stash tab (Exile-UI's Stash-Ninja, adapted): while the player holds hotkeys.stashPrices, a
 * transparent click-through window covers the game window and the page (#/stash-prices) writes the poe.ninja price
 * under each slot of the tab chosen in Settings (config.stash.tab). Letting the key go hides it. It never moves and is
 * never pinned: the tags belong over the game's slots (only the fine offset in Settings nudges them).
 * Nothing is read from the screen: the slot positions are a fixed table (renderer/public/data/stash-tabs.json) scaled to
 * the game window's size. No key is sent to the game. The only mouse handling is the small tab strip at the top of the
 * page (the mouse is released only over it, like the HUD buttons) and following a click on the game's own rune sub-tabs
 * (the click still goes to the game; the overlay only switches to the same tab).
 */
const { BrowserWindow, screen, ipcMain } = require('electron');
const { foregroundInfo, gameClientRect, isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { applyZoom } = require('./zoom.cjs');
const { gameBounds } = require('./game-place.cjs');
const overlays = require('./overlays.cjs');
const overlayExclusive = require('./overlay-exclusive.cjs');

/** held: the key is down (a slow first load must not show the window after it was let go). */
const stashState = { held: false, visible: false, booting: false, strip: [], follow: [], hit: false, mouseDown: false, timer: null };
/** Mouse check while the overlay is up: only then, and only for the strip and the rune sub-tab buttons. */
const HIT_MS = 15;
/** The mouse is released a bit before reaching the strip, so the first click is not lost (same as the HUD). */
const HIT_MARGIN = 8;
const MAX_RECTS = 20;
const TAB_RE = /^[a-z0-9]{1,24}$/;

function createStashWindow() {
  shared.stashWin = new BrowserWindow({
    width: 800,
    height: 600,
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
  shared.stashWin.setAlwaysOnTop(true, 'screen-saver');
  shared.stashWin.setIgnoreMouseEvents(true);
  // Own origin: Chromium zoom is per origin (another overlay's zoom would change this one).
  shared.stashWin.loadURL(overlays.overlayUrl('stash-prices', 'stash'));
  shared.stashWin.webContents.on('did-finish-load', () => applyZoom(shared.stashWin));
  shared.stashWin.on('closed', () => {
    shared.stashWin = null;
    stashState.visible = false;
    stopHitTest();
  });
}

/**
 * Where the overlay goes: the game window's inside (DIP for the window, physical pixels for the slot table).
 * Without the game window (tests): the whole screen under the mouse.
 */
function stashArea() {
  const px = gameClientRect();
  const dip = px ? gameBounds() : null;
  if (px && dip) return { bounds: dip, clientW: px.width, clientH: px.height, game: true };
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return { bounds: d.bounds, clientW: Math.round(d.bounds.width * d.scaleFactor), clientH: Math.round(d.bounds.height * d.scaleFactor), game: false };
}

/** Key went down: show the prices (only with PoE2 in front and the feature on). */
async function showStash() {
  stashState.held = true;
  if (shared.config?.stash?.enabled === false) return;
  if (!foregroundInfo().poeFocused) return dlog('baú: tecla ignorada', { motivo: 'jogo sem foco' });
  if (stashState.booting) return;
  if (!shared.stashWin || !shared.stashWin.__ready) {
    stashState.booting = true;
    let ok = false;
    try {
      if (!shared.stashWin) createStashWindow();
      ok = await overlays.whenOverlayReady(shared.stashWin, '.sp');
    } finally {
      stashState.booting = false;
    }
    if (!ok || !shared.stashWin) return dlog('baú: janela não abriu', { pronto: ok });
    // Let go (or game left) while the page was loading: nothing to show.
    if (!stashState.held || !foregroundInfo().poeFocused) return;
  }
  overlayExclusive.closeOthers('stash');
  const area = stashArea();
  shared.stashWin.setBounds(area.bounds);
  overlays.send(shared.stashWin, 'stash:show', { clientW: area.clientW, clientH: area.clientH, game: area.game });
  shared.stashWin.setIgnoreMouseEvents(true);
  stashState.hit = false;
  stashState.mouseDown = isKeyDown(0x01);
  shared.stashWin.showInactive();
  stashState.visible = true;
  startHitTest();
  dlog('baú: preços mostrados', { aba: shared.config?.stash?.tab || '-', jogo: area.game, h: area.clientH });
}

/** Key let go (or ESC, focus lost, another overlay, keys registered again): hide. */
function hideStash() {
  stashState.held = false;
  if (!stashState.visible) return;
  stashState.visible = false;
  stopHitTest();
  if (!shared.stashWin || shared.stashWin.isDestroyed()) return;
  shared.stashWin.setIgnoreMouseEvents(true);
  shared.stashWin.hide();
}

function isStashOpen() {
  return stashState.visible;
}

/** Chosen tab (strip or the game's rune sub-tabs): saved like any setting and sent to every window. */
function setStashTab(tab) {
  const id = String(tab || '');
  if (!TAB_RE.test(id) || shared.config?.stash?.tab === id) return;
  shared.config.stash = { ...(shared.config.stash || {}), tab: id };
  shared.configStore.write(shared.config);
  overlays.broadcastConfig();
  dlog('baú: aba trocada', { aba: id });
}

function startHitTest() {
  if (stashState.timer) return;
  stashState.timer = setInterval(hitTick, HIT_MS);
}

function stopHitTest() {
  if (stashState.timer) clearInterval(stashState.timer);
  stashState.timer = null;
  stashState.hit = false;
}

/** Rectangles come in the page's CSS px: screen position = window corner + rect * zoom. */
function insideAny(rects, p, b, z, margin) {
  return rects.find((r) => p.x >= b.x + r.x * z - margin && p.x <= b.x + (r.x + r.w) * z + margin && p.y >= b.y + r.y * z - margin && p.y <= b.y + (r.y + r.h) * z + margin);
}

function hitTick() {
  const win = shared.stashWin;
  if (!win || win.isDestroyed() || !stashState.visible) return stopHitTest();
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const z = win.webContents.getZoomFactor();
  const down = isKeyDown(0x01);
  const pressed = down && !stashState.mouseDown;
  stashState.mouseDown = down;
  // The game's own rune sub-tab under a new click: the game switches its tab, the overlay follows.
  if (pressed && !stashState.hit) {
    const btn = insideAny(stashState.follow, p, b, z, 0);
    if (btn) setStashTab(btn.tab);
  }
  const inside = !!insideAny(stashState.strip, p, b, z, HIT_MARGIN);
  // While the button is held the mouse is not taken back (a click that slides off still completes).
  if (!inside && stashState.hit && down) return;
  if (inside !== stashState.hit) {
    stashState.hit = inside;
    win.setIgnoreMouseEvents(!inside);
  }
}

const cleanRects = (list, withTab) =>
  (Array.isArray(list) ? list : [])
    .slice(0, MAX_RECTS)
    .map((r) => ({ x: Number(r?.x) || 0, y: Number(r?.y) || 0, w: Number(r?.w) || 0, h: Number(r?.h) || 0, ...(withTab ? { tab: String(r?.tab || '') } : {}) }))
    .filter((r) => r.w > 0 && r.h > 0 && (!withTab || TAB_RE.test(r.tab)));

function registerStashIpc() {
  // strip: the tab buttons drawn by the page (mouse released over them); follow: the game's rune sub-tab buttons.
  ipcMain.on('stash:rects', (_e, rects) => {
    stashState.strip = cleanRects(rects?.strip, false);
    stashState.follow = cleanRects(rects?.follow, true);
  });
  ipcMain.on('stash:tab', (_e, tab) => setStashTab(tab));
}

/** Overlay size changed in Settings: new zoom (the window always covers the game). */
function resizeStashWindow() {
  if (shared.stashWin && !shared.stashWin.isDestroyed()) applyZoom(shared.stashWin);
}

// Held key down (even while the page is still loading) counts as open: another overlay opening lets it go.
overlayExclusive.registerOverlay('stash', { isOpen: () => stashState.held || stashState.visible, close: hideStash, isShown: isStashOpen });

Object.assign(exports, { createStashWindow, showStash, hideStash, isStashOpen, resizeStashWindow, registerStashIpc });
