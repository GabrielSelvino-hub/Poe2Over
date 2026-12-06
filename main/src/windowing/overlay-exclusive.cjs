'use strict';
/**
 * Overlays over the game that show one at a time (zone layouts, gems, passive tree, stash prices, runes): each one
 * registers itself here and calls closeOthers(name) when it opens, so two of them never stack and fight over the same
 * keys. Also reads an open overlay's keys without taking them from the game (no globalShortcut): the key state is
 * polled and the overlay hears one call per press, while the game still gets the key as usual.
 *
 * Usage (from a window module):
 *   const overlayExclusive = require('./overlay-exclusive.cjs');
 *   overlayExclusive.registerOverlay('runes', { isOpen: isRunesOpen, close: closeRunes });
 *   // at the start of the open/show function:
 *   overlayExclusive.closeOthers('runes');
 */
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { isKeyDown } = require('../app/win32.cjs');

/** How often an open overlay's keys are looked at (a tap is far longer than this). */
const KEY_POLL_MS = 25;

/**
 * Adds (or replaces) an overlay in the one-at-a-time list. The name is the one the window has in
 * overlays.namedWindows() ('layouts', 'gems', 'tree', 'stash', 'runes').
 * isPinned (optional): the player pinned it, so another overlay opening does not close it (nor a quick Esc, a click
 * outside or the game losing focus; each window module checks that for its own closing rules).
 * @param {string} name
 * @param {{ isOpen: () => boolean, close: () => void, isPinned?: () => boolean }} overlay
 */
function registerOverlay(name, overlay) {
  if (!name || typeof overlay?.isOpen !== 'function' || typeof overlay?.close !== 'function') return;
  const pinned = typeof overlay.isPinned === 'function' ? overlay.isPinned : () => false;
  shared.exclusiveOverlays.set(String(name), { isOpen: overlay.isOpen, close: overlay.close, isPinned: pinned });
}

/** The overlay is registered, open and pinned by the player. */
function isPinned(name) {
  const overlay = shared.exclusiveOverlays.get(String(name));
  try {
    return !!overlay && overlay.isOpen() && overlay.isPinned();
  } catch {
    return false;
  }
}

/** Closes every registered overlay that is open, except `except` (the one opening now) and the pinned ones. */
function closeOthers(except) {
  for (const [name, overlay] of shared.exclusiveOverlays) {
    if (name === except) continue;
    try {
      if (!overlay.isOpen() || overlay.isPinned()) continue;
      overlay.close();
      dlog('overlay fechado por outro', { fechou: name, abriu: String(except || '-') });
    } catch (err) {
      dlog('overlay: erro ao fechar', { janela: name, msg: String(err?.message || err) });
    }
  }
}

function isRegistered(name) {
  return shared.exclusiveOverlays.has(String(name));
}

/**
 * Reads keys while an overlay is open without taking them from the game: calls onPress(name) once per press, on the
 * key-down edge (Windows auto-repeat while the key is held does nothing). A key already down when this starts, or
 * pressed while `active()` is false, only counts after it is let go and pressed again.
 * @param {Record<string, number>} keys name -> virtual-key code
 * @param {() => boolean} active whether a press counts now (overlay visible, PoE2 in front...)
 * @param {(name: string) => void} onPress
 * @returns {() => void} stop
 */
function watchKeyPresses(keys, active, onPress) {
  const entries = Object.entries(keys);
  const down = new Map(entries.map(([name, vk]) => [name, isKeyDown(vk)]));
  const timer = setInterval(() => {
    let on = false;
    try {
      on = active() === true;
    } catch {
      on = false;
    }
    for (const [name, vk] of entries) {
      const now = isKeyDown(vk);
      const pressed = now && !down.get(name);
      down.set(name, now);
      if (!pressed || !on) continue;
      try {
        onPress(name);
      } catch (err) {
        dlog('overlay: erro na tecla', { tecla: name, msg: String(err?.message || err) });
      }
    }
  }, KEY_POLL_MS);
  return () => clearInterval(timer);
}

Object.assign(exports, { registerOverlay, isPinned, closeOthers, isRegistered, watchKeyPresses, KEY_POLL_MS });
