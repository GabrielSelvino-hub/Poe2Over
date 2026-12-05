'use strict';
/**
 * One player key press = one action (GGG rule). Windows repeats a global hotkey while its key is held down, so every
 * hotkey goes through this guard: after a press is accepted, the repeats are ignored until the key is let go.
 *
 * The price check and the PoB2 Upgrader make the game copy the item by sending a fake key-up of the hotkey's letter
 * (and a fake C), so for them "the key looks up" is not enough: the guard also waits until the keyboard repeats stop.
 */

/** How often a held key is checked. */
const KEY_POLL_MS = 25;
/** Extra wait after the Windows repeat delay before a key whose release the app fakes counts as a new press. */
const REPEAT_MARGIN_MS = 80;
const MODIFIER_RE = /^(ctrl|control|alt|shift|super|meta|cmd|command|cmdorctrl|commandorcontrol)$/i;

/**
 * @param {object} deps
 * @param {(vk: number) => boolean} deps.isKeyDown reads whether a key is down right now
 * @param {(token: string) => number} deps.vkOf virtual key code of an accelerator piece (0 = unknown)
 * @param {() => number} deps.repeatDelayMs Windows keyboard repeat delay
 * @param {() => number} [deps.now]
 * @param {typeof setInterval} [deps.setInterval]
 * @param {typeof clearInterval} [deps.clearInterval]
 */
function createPressGuard(deps) {
  const now = deps.now || Date.now;
  const every = deps.setInterval || setInterval;
  const stop = deps.clearInterval || clearInterval;
  /** accelerator -> { lastEvent, timer } while its key is still held */
  const held = new Map();

  /** Virtual key code of the accelerator's non-modifier key ("Ctrl+Alt+D" -> D). */
  function mainKeyOf(accel) {
    const keys = String(accel || '')
      .split('+')
      .map((t) => t.trim())
      .filter((t) => t && !MODIFIER_RE.test(t));
    return keys.length ? deps.vkOf(keys[keys.length - 1]) : 0;
  }

  /**
   * Wraps a hotkey handler so a held key runs it once.
   * @param {string} accel Electron accelerator
   * @param {() => void} fn action of the hotkey
   * @param {{ fakesRelease?: boolean }} [opts] fakesRelease: the action sends a fake key-up of this key
   */
  function oncePerPress(accel, fn, opts = {}) {
    const vk = mainKeyOf(accel);
    return () => {
      const lock = held.get(accel);
      if (lock) {
        // Auto-repeat of the same press.
        lock.lastEvent = now();
        return;
      }
      if (vk) {
        const quietMs = opts.fakesRelease ? deps.repeatDelayMs() + REPEAT_MARGIN_MS : 0;
        const entry = { lastEvent: now(), timer: null };
        entry.timer = every(() => {
          if (deps.isKeyDown(vk) || now() - entry.lastEvent < quietMs) return;
          stop(entry.timer);
          held.delete(accel);
        }, KEY_POLL_MS);
        held.set(accel, entry);
      }
      fn();
    };
  }

  /** Forgets every held key (hotkeys registered again). */
  function reset() {
    for (const entry of held.values()) stop(entry.timer);
    held.clear();
  }

  return { oncePerPress, reset, mainKeyOf };
}

module.exports = { createPressGuard, KEY_POLL_MS };
