'use strict';
/**
 * What OBS needs to redraw the overlays (server in obs-server.cjs).
 */
const { screen, ipcMain } = require('electron');
const { isKeyDown } = require('../app/win32.cjs');
const { ObsServer } = require('./obs-server.cjs');
const shared = require('../app/shared.cjs');
const { DRAG_MS, RENDERER_DIR } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const overlays = require('../windowing/overlays.cjs');
// Circular on purpose (widgets also pushes its position here): only read when called, never at load.
const widgets = require('../windowing/widgets.cjs');

/** Turns the OBS server on/off according to Settings → Streaming (OBS). */
function syncObsServer(prev) {
  const c = shared.config?.obs;
  const want = !!(c?.enabled && c?.key);
  const port = Number(c?.port) || 47631;
  if (!shared.obs) return;
  if (!want) {
    shared.obs.stop();
    stopObsMirror();
    return;
  }
  if (!shared.obs.running || shared.obs.port !== port || prev?.obs?.key !== c.key || shared.obs.error) shared.obs.start(port);
  startObsMirror();
}

/*
 * OBS mirror: every 200 ms checks which overlays are visible and where (HUD, timer, notes, popups,
 * macros). The content is drawn by OBS itself from the same data: no image is generated.
 */
let obsTimer = null;

const obsPrev = new Map();
const obsPushAt = {};

/** Overlay window being dragged/resized: OBS follows the position right away (~60 times a second), not every 200 ms. */
function obsPushOverlay(name) {
  if (!shared.obs?.running || !shared.obs.hasClients) return;
  const ent = OBS_OVERLAYS.find((o) => o[0] === name);
  const place = ent && obsPlace(name, ent[1]());
  if (!place || (REC_WINS.includes(name) && !obsRecGot[name])) return;
  const now = Date.now();
  if (now - (obsPushAt[name] || 0) < DRAG_MS) return;
  obsPushAt[name] = now;
  sendLayer(ent, place, screen.getPrimaryDisplay().bounds);
}

/** Sends one overlay's position and size to OBS (only when they changed). */
function sendLayer([name, , z, route], { bounds: b, zoom }, d) {
  const rect = { x: b.x - d.x, y: b.y - d.y, w: b.width, h: b.height };
  const key = JSON.stringify(rect) + '|' + zoom;
  if (obsPrev.get(name) === key) return;
  shared.obs.setLayer(name, null, rect, z, { live: true, zoom, route });
  obsPrev.set(name, key);
}

/** HUD in OBS: whenever it is turned on, game open or not (author's rule). Only the player's "hide outside the campaign" still counts. */
function hudWanted() {
  const h = shared.config?.hud || {};
  if (h.enabled === false) return false;
  return !(h.hideOutsideCampaign !== false && shared.game.hasArea && !shared.game.campaign);
}

/**
 * Where an overlay is in OBS, or null when OBS does not show it. The HUD, timer and notes show whenever they are on
 * (even hidden on screen); everything else (app, menus, popups, price check) shows exactly while it is on screen.
 */
function obsPlace(name, win) {
  if (name === 'alarm' || name === 'note') return widgets.obsWidget(name);
  if (!win || win.isDestroyed()) return null;
  if (name === 'hud' ? !hudWanted() : !win.isVisible() || win.isMinimized()) return null;
  if (name === 'main' && behindGame(win)) return null;
  return { bounds: win.getBounds(), zoom: win.webContents.getZoomFactor() };
}

/**
 * The app left open behind the game: Windows still calls it visible, but the player does not see it, so OBS must not
 * draw it over the game. Behind = game in front and the app on the monitor the player is playing on (where the mouse is).
 */
function behindGame(win) {
  if (!shared.lastFg?.poeFocused || shared.overGame) return false;
  const appDisplay = screen.getDisplayMatching(win.getBounds()).id;
  return appDisplay === screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
}

const obsPushMain = () => obsPushOverlay('main');

/** Windows cursor over the mirrored app: real mouse position (not the recorded one), sent only while the app is open. */
let obsCursorTimer = null;

let obsCursorLast = '';

function obsCursorTick() {
  if (!shared.obs?.running || !shared.obs.hasClients || !obsRec.main || !shared.mainWin || shared.mainWin.isDestroyed()) return;
  const p = screen.getCursorScreenPoint();
  const b = shared.mainWin.getBounds();
  const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  const down = inside && isKeyDown(0x01);
  const fx = Math.round(((p.x - b.x) / b.width) * 10000) / 10000;
  const fy = Math.round(((p.y - b.y) / b.height) * 10000) / 10000;
  const key = inside + '|' + fx + '|' + fy + '|' + down;
  if (key === obsCursorLast) return;
  obsCursorLast = key;
  shared.obs.publishCursor({ i: inside, x: fx, y: fy, d: down });
}

function obsCursor(on) {
  if (on && !obsCursorTimer) obsCursorTimer = setInterval(obsCursorTick, DRAG_MS);
  else if (!on && obsCursorTimer) {
    clearInterval(obsCursorTimer);
    obsCursorTimer = null;
    obsCursorLast = '';
  }
}

/** Overlays mirrored in OBS: [name, window, layer, page route that OBS draws]. */
const OBS_OVERLAYS = [
  ['hud', () => shared.hudWin, 1, 'hud'],
  ['alarm', () => shared.widgetWins.alarm, 3, 'widget/alarm'],
  ['note', () => shared.widgetWins.note, 3, 'widget/note'],
  ['item', () => shared.itemWin, 4, 'item'],
  ['compare', () => shared.compareWin, 4, 'compare'],
  ['macros', () => shared.macroWin, 5, 'macros'],
  ['regex', () => shared.regexWin, 6, 'regex-quick'],
  ['main', () => shared.mainWin, 2, 'app'],
  // Price check and listing preview: recorded windows (rrweb), like the open app, because they have their own state (search, filters).
  ['price', () => shared.priceWin, 7, 'app'],
  ['pricetip', () => shared.priceTipWin, 8, 'app'],
];

/**
 * Recorded windows (app, price check, listing preview): on only while on screen and with OBS connected.
 * "got" = the 1st full frame of this recording arrived; until then OBS keeps the layer hidden (no flash of the old screen).
 */
const REC_WINS = ['main', 'price', 'pricetip'];

const obsRec = { main: false, price: false, pricetip: false };
const obsRecGot = { main: false, price: false, pricetip: false };
const recWin = (name) => (name === 'main' ? shared.mainWin : name === 'price' ? shared.priceWin : shared.priceTipWin);

function recName(wc) {
  for (const n of REC_WINS) {
    const w = recWin(n);
    if (w && !w.isDestroyed() && w.webContents === wc) return n;
  }
  return '';
}

function setObsRec(name, on) {
  if (obsRec[name] === on) return;
  obsRec[name] = on;
  obsRecGot[name] = false;
  if (name === 'main') {
    obsCursor(on);
    dlog('obs-app', { ligado: on });
  }
  const w = recWin(name);
  if (w && !w.isDestroyed()) overlays.send(w, 'obs:app-view', on);
}

function startObs() {
  // OBS Browser Source: local server on 127.0.0.1 only, off by default.
  shared.obs = new ObsServer(() => shared.config, dlog);
  shared.obs.rendererDir = RENDERER_DIR;
  // New OBS client while the app is open: ask for a full frame of the page (later events are only changes).
  shared.obs.onConnect = () => {
    for (const n of REC_WINS) if (obsRec[n]) overlays.send(recWin(n), 'obs:app-snapshot', null);
  };
  syncObsServer(null);
}

function startObsMirror() {
  if (!obsTimer) obsTimer = setInterval(obsMirrorTick, 200);
}

function stopObsMirror() {
  obsCursor(false);
  for (const n of REC_WINS) setObsRec(n, false);
  if (obsTimer) clearInterval(obsTimer);
  obsTimer = null;
  obsPrev.clear();
}

/** Only position, size and visibility: OBS draws each overlay's content itself (no image capture). */
function obsMirrorTick() {
  if (!shared.obs?.running) return;
  try {
    const d = screen.getPrimaryDisplay().bounds;
    if (shared.obs.hasClients) shared.obs.setScreen(d.width, d.height);
    for (const ent of OBS_OVERLAYS) {
      const name = ent[0];
      const place = obsPlace(name, ent[1]());
      const recorded = REC_WINS.includes(name);
      // Recorded windows (the app included) record their own page only while on screen and with OBS connected.
      if (recorded) setObsRec(name, !!place && shared.obs.hasClients);
      // Hidden until the first frame of the new recording: otherwise OBS flashes the screen from the last time.
      if (!place || (recorded && !obsRecGot[name])) {
        shared.obs.hideLayer(name);
        obsPrev.delete(name);
        continue;
      }
      if (shared.obs.hasClients) sendLayer(ent, place, d);
    }
  } catch (err) {
    dlog('obs-mirror', { error: String(err?.message || err).slice(0, 120) });
  }
}

function registerObsIpc() {
  ipcMain.on('obs:app-event', (_e, payload) => {
    if (!shared.obs?.running || !payload || typeof payload !== 'object') return;
    const name = recName(_e.sender);
    if (!name || !obsRec[name]) return;
    shared.obs.publishApp(name, String(payload.base || ''), payload.event);
    // First full frame of this recording: the layer may show (next check, ~200 ms).
    if (payload.event?.type === 2 && !obsRecGot[name]) {
      obsRecGot[name] = true;
      obsMirrorTick();
    }
  });
  ipcMain.handle('obs:status', () => ({ running: !!shared.obs?.running, port: shared.obs?.port || 0, error: shared.obs?.error || '' }));
}

Object.assign(exports, { obsPushMain, obsPushOverlay, obsMirrorTick, startObs, stopObsMirror, syncObsServer, registerObsIpc });
