'use strict';
/**
 * PoB2 item comparison overlay window: open, position, evaluate with the PoB2 engine, and close.
 */
const { BrowserWindow, screen, ipcMain } = require('electron');
const { foregroundInfo, copyItemForPrice, copyDeadline, COPY_WAIT_MS, isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { DRAG_MS, PRELOAD } = require('../app/constants.cjs');
const { tr } = require('../app/lang.cjs');
const { compareWidth, compareZoom, applyZoom } = require('./zoom.cjs');
const obsMirror = require('../server/obs-mirror.cjs');
const clipboardWatch = require('../shortcuts/clipboard-watch.cjs');
const itemWindow = require('./item-window.cjs');
const overlays = require('./overlays.cjs');

const compareState = {
  visible: false,
  pinned: false,
  engaged: false,
  anchor: { x: 0, y: 0 },
  shownAt: 0,
  /** When the result was sent; later size changes come from the player (full comparison) and keep the card in place. */
  readyAt: 0,
  height: 360,
  pending: null,
  lastKey: 0,
  seq: 0,
  lastPayload: null,
  /** Where the player dragged the card to: it stays there (only the height changes) until the next item. */
  moved: null,
};

let compareWatch = null;
let comparePoll = null;
let compareClickWasDown = false;
/** Dragging the card by the top bar: it follows the cursor until the button is released. */
let compareDragTimer = null;

function createCompareWindow() {
  shared.compareWin = new BrowserWindow({
    width: compareWidth(),
    height: compareState.height,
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
  shared.compareWin.setAlwaysOnTop(true, 'screen-saver');
  shared.compareWin.loadURL(overlays.overlayUrl('compare', 'compare'));
  shared.compareWin.webContents.on('did-finish-load', () => applyZoom(shared.compareWin));
  shared.compareWin.on('move', () => obsMirror.obsPushOverlay('compare'));
  shared.compareWin.on('closed', () => (shared.compareWin = null));
}

/** keepTop: the card is already on screen and only changed height (e.g. full comparison opened), so it grows in place. */
function placeCompareWindow(keepTop = false) {
  if (!shared.compareWin || shared.compareWin.isDestroyed()) return;
  const c = compareState.anchor;
  const { bounds } = screen.getDisplayNearestPoint(c);
  const w = compareWidth();
  const h = Math.min(compareState.height, bounds.height - 16);
  let x;
  let y;
  if (shared.config?.pob?.overlayPosition === 'side') {
    const panel = Math.round(bounds.height * (986 / 1600));
    x = c.x - bounds.x > bounds.width / 2 ? bounds.x + bounds.width - panel - w : bounds.x + panel;
    y = bounds.y + 12;
  } else {
    x = c.x + 28;
    if (x + w > bounds.x + bounds.width - 8) x = c.x - w - 28;
    y = c.y - Math.round(h / 3);
  }
  if (compareState.moved) {
    x = compareState.moved.x;
    y = compareState.moved.y;
  } else if (keepTop) {
    const cur = shared.compareWin.getBounds();
    x = cur.x;
    y = cur.y;
  }
  x = Math.max(bounds.x + 8, Math.min(x, bounds.x + bounds.width - w - 8));
  y = Math.max(bounds.y + 8, Math.min(y, bounds.y + bounds.height - h - 8));
  shared.compareWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
}

function resolveActivePobProfile() {
  const pobCfg = shared.config?.pob || {};
  const list = Array.isArray(pobCfg.profiles) ? pobCfg.profiles : [];
  if (!list.length) return null;
  const active = list.find((p) => p && p.id === pobCfg.activeProfileId && p.xmlPath);
  if (active) return active;
  return list.find((p) => p && p.xmlPath) || null;
}

function emitCompareState(payload) {
  compareState.lastPayload = payload;
  overlays.send(shared.compareWin, 'compare:state', payload);
}

/** Opens the card at the cursor in its "loading" state. Returns false when the window could not be made ready. */
async function openCompareCard() {
  if (!shared.compareWin || shared.compareWin.isDestroyed()) createCompareWindow();
  if (!shared.compareWin.__ready) {
    const ok = await overlays.whenOverlayReady(shared.compareWin, 'app-compare-overlay');
    if (!ok || !shared.compareWin || shared.compareWin.isDestroyed()) return false;
  }
  itemWindow.hideItem();
  compareState.anchor = screen.getCursorScreenPoint();
  compareState.shownAt = Date.now();
  compareState.readyAt = 0;
  compareState.visible = true;
  compareState.engaged = false;
  compareState.moved = null;
  compareClickWasDown = false;
  return true;
}

/** Runs the PoB2 engine on the copied item with the active build profile. */
function evaluateWithProfile(text, prof) {
  if (!shared.pobWorker) {
    return { ok: false, error: tr('O Path of Building ainda não abriu.', 'Path of Building has not started yet.'), code: 'WORKER_UNHEALTHY' };
  }
  return shared.pobWorker.evaluateItem({
    itemRaw: text,
    buildPath: prof.xmlPath,
    pobPath: shared.config?.pob?.pobPath || '',
    context: prof.context || 'MAP',
    itemSet: prof.itemSetId || '',
    treeSet: prof.treeSetId || '',
    loadout: prof.loadoutId || '',
  });
}

async function showCompare(text) {
  if (!(await openCompareCard())) return;
  const mySeq = ++compareState.seq;
  const prof = resolveActivePobProfile();
  const base = { raw: text, profileName: prof?.name || '', context: prof?.context || 'MAP', seq: mySeq };
  const emit = (extra) => emitCompareState({ ...base, pinned: compareState.pinned, ...extra });

  emit({ status: 'loading' });
  placeCompareWindow();
  shared.compareWin.showInactive();
  if (shared.obs?.running) obsMirror.obsMirrorTick();
  startCompareWatch();

  if (!prof?.xmlPath) return emit({ status: 'no-build', profileName: '', context: 'MAP' });
  const res = await evaluateWithProfile(text, prof);
  if (compareState.seq !== mySeq || !compareState.visible) return;
  compareState.readyAt = Date.now();
  if (res.ok) emit({ status: 'ready', data: res.data });
  else emit({ status: 'error', error: res.error, code: res.code, details: res.details ?? null });
}

function endCompareDrag() {
  if (!compareDragTimer) return;
  clearInterval(compareDragTimer);
  compareDragTimer = null;
}

/** Same drag as the price window: follows the cursor; a plain click (no movement) does not move the card. */
function startCompareDrag() {
  if (!shared.compareWin || shared.compareWin.isDestroyed() || !compareState.visible) return;
  endCompareDrag();
  const cur = screen.getCursorScreenPoint();
  const b0 = shared.compareWin.getBounds();
  const off = { x: cur.x - b0.x, y: cur.y - b0.y };
  let lx = null;
  let ly = null;
  const t0 = Date.now();
  compareDragTimer = setInterval(() => {
    if (!shared.compareWin || shared.compareWin.isDestroyed() || !compareState.visible) return endCompareDrag();
    if (Date.now() - t0 > 250 && !isKeyDown(0x01)) return endCompareDrag();
    const p = screen.getCursorScreenPoint();
    const x = p.x - off.x;
    const y = p.y - off.y;
    if (x === lx && y === ly) return;
    lx = x;
    ly = y;
    if (!compareState.moved && Math.hypot(p.x - cur.x, p.y - cur.y) < 4) return;
    compareState.moved = { x, y };
    compareState.engaged = true;
    const w = shared.compareWin.getBounds();
    shared.compareWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w.width, height: w.height });
  }, DRAG_MS);
}

function hideCompare() {
  if (!shared.compareWin || !compareState.visible) return;
  endCompareDrag();
  compareState.visible = false;
  compareState.pinned = false;
  compareState.engaged = false;
  stopCompareWatch();
  shared.compareWin.hide();
}

function startCompareWatch() {
  if (compareWatch) return;
  compareWatch = setInterval(compareTick, 60);
}

function stopCompareWatch() {
  if (compareWatch) clearInterval(compareWatch);
  compareWatch = null;
}

function compareTick() {
  if (!compareState.visible || !shared.compareWin || shared.compareWin.isDestroyed()) return stopCompareWatch();
  if (compareState.pinned) return;
  const p = screen.getCursorScreenPoint();
  const b = shared.compareWin.getBounds();
  const inside = p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
  const age = Date.now() - compareState.shownAt;
  const click = isKeyDown(0x01);
  if (click && !compareClickWasDown && !inside && age > 450) {
    compareClickWasDown = true;
    return hideCompare();
  }
  compareClickWasDown = click;
  if (inside) {
    compareState.engaged = true;
    return;
  }
  const lostFocus = shared.lastFg.available && !shared.lastFg.poeFocused && !process.env.GDE_SNAPSHOT_DIR;
  if (lostFocus && age > 450) return hideCompare();
  if (age < 700) return;
  if (compareState.engaged) {
    const margin = Math.round(56 * compareZoom());
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width));
    const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
    if (Math.hypot(dx, dy) > margin) hideCompare();
  } else {
    if (Math.hypot(p.x - compareState.anchor.x, p.y - compareState.anchor.y) > 220) hideCompare();
  }
}

function startCompareCheck() {
  const now = Date.now();
  // Auto-repeat is ignored; a new press while still waiting for the item copies again and restarts the wait (like
  // Exiled Exchange 2), so pressing again after a missed copy works right away.
  // Logged so a "nothing happened" report can be told apart from a key that never reached the app.
  if (now - compareState.lastKey < 350) {
    dlog('comparar: tecla ignorada', { motivo: 'repetida' });
    return;
  }
  dlog('comparar: tecla', { deNovo: !!compareState.pending });
  compareState.lastKey = now;
  const fg = foregroundInfo();
  if (!fg.poeFocused) {
    dlog('comparar: atalho ignorado (jogo sem foco)', { cls: fg.className || '' });
    return;
  }
  const accel = shared.config?.hotkeys?.pobCompare || 'Ctrl+Shift+C';
  compareState.pending = { since: now, until: now + COPY_WAIT_MS };
  // Same single Ctrl+Alt+C the price check sends (one key from the player = one action).
  copyItemForPrice(accel);
  if (comparePoll) clearInterval(comparePoll);
  comparePoll = setInterval(() => {
    // Keys still held (slow Ctrl → Shift → C): the game may only copy when they are let go, so the wait goes on.
    if (compareState.pending) compareState.pending = { ...compareState.pending, until: copyDeadline(compareState.pending, accel) };
    if (!compareState.pending || Date.now() > compareState.pending.until) {
      // The game did not answer the item copy in time (no item under the cursor, or the keys did not reach it).
      if (compareState.pending) dlog('comparar: o jogo não copiou o item a tempo');
      clearInterval(comparePoll);
      comparePoll = null;
      compareState.pending = null;
      return;
    }
    void clipboardWatch.clipboardTick();
  }, 40);
}

function registerCompareIpc() {
  ipcMain.on('compare:size', (_e, height) => {
    compareState.height = Math.max(80, Math.min(1600, Math.round((Number(height) || 340) * compareZoom())));
    if (compareState.visible) placeCompareWindow(compareState.readyAt > 0 && Date.now() - compareState.readyAt > 400);
  });
  ipcMain.on('compare:close', () => hideCompare());
  ipcMain.on('compare:drag-start', () => startCompareDrag());
  ipcMain.on('compare:drag-end', () => endCompareDrag());
  ipcMain.on('compare:pin', (_e, pinned) => {
    compareState.pinned = !!pinned;
    if (compareState.lastPayload) emitCompareState({ ...compareState.lastPayload, pinned: compareState.pinned });
  });
  ipcMain.on('compare:open-from-item', (_e, text) => void showCompare(String(text ?? '')));
}

function isCompareVisible() {
  return compareState.visible;
}

function hasPendingCompare() {
  return !!compareState.pending;
}

function compareRequested() {
  return !!compareState.pending && Date.now() < compareState.pending.until;
}

function takePendingCompare() {
  const pend = compareState.pending;
  compareState.pending = null;
  return pend;
}

Object.assign(exports, {
  isCompareVisible,
  hasPendingCompare,
  compareRequested,
  takePendingCompare,
  showCompare,
  startCompareCheck,
  registerCompareIpc,
});
