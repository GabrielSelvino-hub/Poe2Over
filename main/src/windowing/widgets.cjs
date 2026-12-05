'use strict';
/**
 * Widgets (alarms and pinned notes): small windows over the game.
 */
const { JsonStore } = require('../host-files/store.cjs');
const { screen, BrowserWindow, ipcMain } = require('electron');
const { isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { DRAG_MS, PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { kindZoom, applyZoom } = require('./zoom.cjs');
const obsMirror = require('../server/obs-mirror.cjs');
const overlays = require('./overlays.cjs');

const WIDGET_KINDS = ['alarm', 'note'];

const WIDGET_WIDTH = { alarm: 340, note: 330 };
const widgetWins = shared.widgetWins;
const widgetShown = {};
const widgetDrag = {};
const widgetSize = { alarm: 120, note: 140 };
let widgetStore = null;
let widgetPos = {};
let widgetState = null;

function loadWidgetPositions(dataDir) {
  widgetStore = new JsonStore(dataDir, 'widgets');
  widgetPos = widgetStore.read() || {};
}

function widgetDefaultPosition(kind) {
  const { bounds } = screen.getPrimaryDisplay();
  const z = kindZoom(kind);
  return kind === 'alarm'
    ? { x: Math.round(bounds.x + bounds.width - (WIDGET_WIDTH.alarm + 24) * z), y: Math.round(bounds.y + 90 * z) }
    : { x: Math.round(bounds.x + 24 * z), y: Math.round(bounds.y + 140 * z) };
}

function createWidgetWindow(kind) {
  const z = kindZoom(kind);
  const pos = widgetPos[kind] || widgetDefaultPosition(kind);
  const win = new BrowserWindow({
    width: Math.round(WIDGET_WIDTH[kind] * z),
    height: Math.round(widgetSize[kind] * z),
    x: pos.x,
    y: pos.y,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false, // clicking the widget does not take focus from the game
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    backgroundColor: '#00000000',
    // Not throttled while hidden: the widget keeps measuring itself, so OBS (which shows it even then) gets the right size.
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadURL(overlays.overlayUrl('widget/' + kind));
  win.webContents.on('did-finish-load', () => applyZoom(win));
  win.on('closed', () => {
    widgetWins[kind] = null;
    widgetShown[kind] = false;
  });
  widgetWins[kind] = win;
}

function saveWidgetPosition(kind) {
  const win = widgetWins[kind];
  if (!win || win.isDestroyed() || !widgetStore) return;
  const [x, y] = win.getPosition();
  widgetPos[kind] = { x, y };
  widgetStore.write(widgetPos);
}

/** Shows/hides widgets: only with the game (or the Guide) in the foreground; a ringing alarm always shows. */
function evalWidgets(fg = shared.lastFg) {
  if (!widgetState) return;
  const inGame = !fg.available || fg.poeFocused || BrowserWindow.getFocusedWindow() !== null;
  const ringing = widgetState.alarms.some((a) => a.state === 'ringing');
  const want = {
    alarm: !!widgetState.alarmOverlay && widgetState.alarms.length > 0 && (inGame || ringing),
    note: widgetState.notes.length > 0 && inGame,
  };
  const hasContent = { alarm: !!widgetState.alarmOverlay && widgetState.alarms.length > 0, note: widgetState.notes.length > 0 };
  for (const kind of WIDGET_KINDS) {
    let win = widgetWins[kind];
    if (win && win.isDestroyed()) win = widgetWins[kind] = null;
    // Created (hidden if need be) as soon as there is an alarm/note, so it measures its size for OBS; with none the
    // window (a whole process) is closed.
    if (!win) {
      if (!hasContent[kind]) continue;
      createWidgetWindow(kind);
      win = widgetWins[kind];
    } else if (!hasContent[kind] && !want[kind] && !widgetDrag[kind]) {
      widgetWins[kind] = null;
      widgetShown[kind] = false;
      win.destroy();
      continue;
    }
    const visible = want[kind] || !!widgetDrag[kind];
    if (visible !== !!widgetShown[kind]) {
      widgetShown[kind] = visible;
      if (visible) win.showInactive();
      else win.hide();
    }
  }
}

/**
 * Where OBS draws a widget: whenever it has something (an alarm, a note), even when hidden on screen or not created
 * yet (author's rule: on = always in OBS). Null when there is nothing to show.
 */
function obsWidget(kind) {
  if (!widgetState) return null;
  const has = kind === 'alarm' ? !!widgetState.alarmOverlay && widgetState.alarms.length > 0 : widgetState.notes.length > 0;
  if (!has) return null;
  const win = widgetWins[kind];
  if (win && !win.isDestroyed()) return { bounds: win.getBounds(), zoom: win.webContents.getZoomFactor() };
  const z = kindZoom(kind);
  const pos = widgetPos[kind] || widgetDefaultPosition(kind);
  return { bounds: { x: pos.x, y: pos.y, width: Math.round(WIDGET_WIDTH[kind] * z), height: Math.round(widgetSize[kind] * z) }, zoom: z };
}

/** The game may put itself on top again when focused: raises the visible widgets without stealing focus. */
function raiseShownWidgets() {
  for (const k of WIDGET_KINDS) if (widgetShown[k] && widgetWins[k] && !widgetWins[k].isDestroyed()) widgetWins[k].moveTop();
}

function registerWidgetIpc() {
  ipcMain.on('widgets:state', (_e, state) => {
    // Only a well-formed state is kept: evalWidgets runs every second and reads both lists.
    widgetState = state && typeof state === 'object' && Array.isArray(state.alarms) && Array.isArray(state.notes) ? state : null;
    for (const kind of WIDGET_KINDS) overlays.send(widgetWins[kind], 'widgets:state', widgetState);
    // Widgets are created on demand: OBS needs the state even when the window does not exist yet.
    if (shared.obs?.running && WIDGET_KINDS.some((k) => !widgetWins[k] || widgetWins[k].isDestroyed())) shared.obs.publish('widgets:state', widgetState);
    evalWidgets();
  });
  ipcMain.on('widgets:ready', (e) => {
    if (widgetState) e.sender.send('widgets:state', widgetState);
    overlays.send(shared.mainWin, 'widgets:request-state', null);
  });
  ipcMain.on('widgets:command', (_e, cmd) => {
    dlog('widget-clique', { tipo: String(cmd?.type || '') });
    overlays.send(shared.mainWin, 'widgets:command', cmd);
  });
  ipcMain.on('widget:size', (_e, kind, height) => {
    const win = widgetWins[kind];
    if (!win || win.isDestroyed()) return;
    const z = kindZoom(kind);
    widgetSize[kind] = Math.max(40, Math.min(900, Math.round(Number(height) || 120)));
    const b = win.getBounds();
    win.setBounds({ x: b.x, y: b.y, width: Math.round(WIDGET_WIDTH[kind] * z), height: Math.round(widgetSize[kind] * z) });
  });
  // Drag by the handle: the widget follows the cursor until the button is released.
  ipcMain.on('widget:drag-start', (_e, kind) => {
    const win = widgetWins[kind];
    if (!win || win.isDestroyed()) return;
    if (widgetDrag[kind]) {
      clearInterval(widgetDrag[kind]);
      widgetDrag[kind] = null;
    }
    const cur = screen.getCursorScreenPoint();
    const [wx, wy] = win.getPosition();
    const off = { x: cur.x - wx, y: cur.y - wy };
    let lx = null;
    let ly = null;
    const t0 = Date.now();
    const stop = () => {
      clearInterval(widgetDrag[kind]);
      widgetDrag[kind] = null;
      saveWidgetPosition(kind);
    };
    widgetDrag[kind] = setInterval(() => {
      if (win.isDestroyed()) return stop();
      if (Date.now() - t0 > 250 && !isKeyDown(0x01)) return stop();
      const p = screen.getCursorScreenPoint();
      const x = p.x - off.x;
      const y = p.y - off.y;
      if (x === lx && y === ly) return;
      lx = x;
      ly = y;
      // setBounds with a fixed size: setPosition on scaled monitors makes the window grow.
      const z = kindZoom(kind);
      win.setBounds({ x, y, width: Math.round(WIDGET_WIDTH[kind] * z), height: Math.round(widgetSize[kind] * z) });
      obsMirror.obsPushOverlay(kind);
    }, DRAG_MS);
  });
  // Settings › Overlays "Restore": back to the starting corner (also when the widget is closed: used next time it opens).
  ipcMain.on('widget:reset-position', (_e, kind) => {
    if (!WIDGET_KINDS.includes(kind)) return;
    delete widgetPos[kind];
    if (widgetStore) widgetStore.write(widgetPos);
    const win = widgetWins[kind];
    if (!win || win.isDestroyed()) return;
    const z = kindZoom(kind);
    win.setBounds({ ...widgetDefaultPosition(kind), width: Math.round(WIDGET_WIDTH[kind] * z), height: Math.round(widgetSize[kind] * z) });
    obsMirror.obsPushOverlay(kind);
  });
  ipcMain.on('widget:drag-end', (_e, kind) => {
    if (!widgetDrag[kind]) return;
    clearInterval(widgetDrag[kind]);
    widgetDrag[kind] = null;
    saveWidgetPosition(kind);
  });
}

/** Overlay size changed in Settings: new zoom and window size, keeping the position. */
function resizeWidgets() {
  for (const kind of WIDGET_KINDS) {
    const win = widgetWins[kind];
    if (!win || win.isDestroyed()) continue;
    applyZoom(win);
    const z = kindZoom(kind);
    const b = win.getBounds();
    win.setBounds({ x: b.x, y: b.y, width: Math.round(WIDGET_WIDTH[kind] * z), height: Math.round(widgetSize[kind] * z) });
  }
}

Object.assign(exports, { resizeWidgets, evalWidgets, raiseShownWidgets, loadWidgetPositions, registerWidgetIpc, obsWidget });
