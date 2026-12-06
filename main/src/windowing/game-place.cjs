'use strict';
/**
 * Places an overlay over the game like Exile-UI does: at fractions of the game window's inside (fx = 0 left edge,
 * 1 right edge; fy = 0 top, 1 bottom), so it lands next to the game's own panels at any resolution. Only reads the
 * game window's size and place (app/win32.cjs gameClientRect); without the game it uses the screen under the mouse.
 */
const { screen } = require('electron');
const { gameClientRect } = require('../app/win32.cjs');

/** Where the anchor point sits on the overlay: e.g. 'top-right' puts the overlay's top right corner at (fx, fy). */
const ANCHORS = {
  'top-left': [0, 0],
  top: [0.5, 0],
  'top-right': [1, 0],
  left: [0, 0.5],
  center: [0.5, 0.5],
  right: [1, 0.5],
  'bottom-left': [0, 1],
  bottom: [0.5, 1],
  'bottom-right': [1, 1],
};

/**
 * Pure placement math (all rectangles in the same units).
 * @param {{ x: number, y: number, width: number, height: number }} game game window inside
 * @param {{ width: number, height: number }} size overlay size
 * @param {{ fx?: number, fy?: number, anchor?: string }} opts
 * @param {{ x: number, y: number, width: number, height: number }} area screen area the overlay must stay in
 */
function placementRect(game, size, opts, area) {
  const [ax, ay] = ANCHORS[opts.anchor] || ANCHORS['top-left'];
  const fx = Number.isFinite(opts.fx) ? opts.fx : 0;
  const fy = Number.isFinite(opts.fy) ? opts.fy : 0;
  const width = Math.round(size.width);
  const height = Math.round(size.height);
  const x0 = game.x + game.width * fx - width * ax;
  const y0 = game.y + game.height * fy - height * ay;
  const x = Math.round(Math.max(area.x, Math.min(x0, area.x + area.width - width)));
  const y = Math.round(Math.max(area.y, Math.min(y0, area.y + area.height - height)));
  return { x, y, width, height };
}

/** Game window inside in Electron screen units (DIP), or null when the game window is not there. */
function gameBounds() {
  const px = gameClientRect();
  if (!px) return null;
  try {
    return screen.screenToDipRect(null, px);
  } catch {
    return px;
  }
}

/**
 * Puts `win` at a point of the game window, kept inside the screen that has the game.
 * @param {Electron.BrowserWindow} win
 * @param {{ fx?: number, fy?: number, anchor?: keyof typeof ANCHORS, width?: number, height?: number }} opts
 *   width/height: new window size (DIP); missing = the window's current size
 * @returns {boolean} true when the game window was found (false = placed on the screen under the mouse)
 */
function placeOnGame(win, opts = {}) {
  if (!win || win.isDestroyed()) return false;
  const cur = win.getBounds();
  const size = { width: opts.width ?? cur.width, height: opts.height ?? cur.height };
  const game = gameBounds();
  const display = game ? screen.getDisplayMatching(game) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const ref = game || display.bounds;
  win.setBounds(placementRect(ref, size, opts, display.bounds));
  return !!game;
}

Object.assign(exports, { placeOnGame, gameBounds, placementRect, ANCHORS });
