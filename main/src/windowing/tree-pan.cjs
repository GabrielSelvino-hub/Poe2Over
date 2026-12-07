'use strict';
/**
 * "Follow the drag" for the passive tree overlay, as a pure step (no Electron, tested by npm run test:tree).
 *
 * The game pans its passive tree while the left mouse button is held and the mouse moves. The overlay only reads the
 * cursor position and the button state (no hook, nothing sent to the game) and moves the drawing by the same delta.
 * The caller decides which buttons count (tree-window.cjs: left with follow on, right always, both = the Exile-UI way).
 * A press counts only when it STARTS where a game pan could start (outside the toolbar, inside the game, game in front,
 * follow on); a press that started on the toolbar never pans, even after the mouse leaves it.
 *
 * Dead zone: a plain click (allocating a node) wobbles the cursor a pixel or two and the game does not pan for that.
 * The drawing only starts to follow once the cursor got PAN_DEAD_ZONE px away from the press point; that first move
 * then carries the whole way from the press point, so nothing of the real drag is lost.
 */

/** Distance (DIP) the cursor must travel from the press point before the drawing follows. */
const PAN_DEAD_ZONE = 4;

/** Nothing held, nothing followed. last = the press point until the pan starts, then the previous cursor point. */
const PAN_IDLE = Object.freeze({ down: false, panning: false, last: null, moved: false });

/**
 * One tick of the follow logic.
 * @param {{ down: boolean, panning: boolean, last: {x:number,y:number}|null, moved: boolean }} state previous state
 * @param {{ down: boolean, x: number, y: number, active: boolean, canStart: boolean }} input
 *   down = a counted mouse button held now; x/y = cursor (DIP); active = overlay visible, follow on and game in front;
 *   canStart = the cursor is outside the toolbar and inside the game (only looked at when a press starts)
 * @returns {{ state: typeof PAN_IDLE, dx: number, dy: number, end: boolean }} dx/dy = move the drawing by this much;
 *   end = the pan is over and the drawing moved (save the place)
 */
function panStep(state, input) {
  const s = state || PAN_IDLE;
  const point = { x: Number(input?.x) || 0, y: Number(input?.y) || 0 };
  if (!input?.down) return { state: PAN_IDLE, dx: 0, dy: 0, end: s.panning && s.moved };
  // A new press: it pans only when it starts where the game would pan.
  if (!s.down) {
    const panning = !!input.active && !!input.canStart;
    return { state: { down: true, panning, last: panning ? point : null, moved: false }, dx: 0, dy: 0, end: false };
  }
  if (!s.panning) return { state: s, dx: 0, dy: 0, end: false };
  // Game left the front (or follow turned off) mid-press: this press stops here.
  if (!input.active) return { state: { down: true, panning: false, last: null, moved: false }, dx: 0, dy: 0, end: s.moved };
  const dx = point.x - s.last.x;
  const dy = point.y - s.last.y;
  // Still inside the dead zone around the press point: a click, not a drag (yet).
  if (!s.moved && Math.hypot(dx, dy) < PAN_DEAD_ZONE) return { state: s, dx: 0, dy: 0, end: false };
  return { state: { down: true, panning: true, last: point, moved: s.moved || dx !== 0 || dy !== 0 }, dx, dy, end: false };
}

Object.assign(exports, { PAN_IDLE, PAN_DEAD_ZONE, panStep });
