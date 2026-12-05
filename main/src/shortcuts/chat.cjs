'use strict';
/**
 * Chat messages sent to the game: one player choice = one message.
 */
const { foregroundInfo, sendChatPaste, clipboardSequence } = require('../app/win32.cjs');
const { clipboard } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const clipboardWatch = require('./clipboard-watch.cjs');

/**
 * Time before the player's clipboard comes back. Long enough for a game hitch: if the queued Ctrl+V ran after the
 * restore, the game would paste (and send) whatever the player had copied before.
 */
const RESTORE_MS = 1500;

/** Pending restore of the player's clipboard after a chat message. */
let clipRestore = null;

function cancelClipRestore() {
  if (clipRestore) clearTimeout(clipRestore.timer);
  clipRestore = null;
}

/**
 * What the player had copied: text, or else whatever else was there (an image...). Electron's clipboard is async here
 * (readText/read/write return promises); a format it cannot read is simply not kept and never blocks the message.
 */
async function saveClipboard() {
  const text = await clipboardWatch.readClipboardText();
  if (text) return { text, items: null };
  try {
    const items = typeof clipboard.read === 'function' ? await clipboard.read() : null;
    return { text: '', items: Array.isArray(items) && items.length ? items : null };
  } catch (err) {
    dlog('chat: clipboard not saved', { msg: err.message });
    return { text: '', items: null };
  }
}

async function restoreClipboard(saved) {
  try {
    if (saved.items) await clipboard.write(saved.items);
    else await clipboard.writeText(saved.text);
  } catch (err) {
    dlog('chat: clipboard not restored', { msg: err.message });
  }
}

/** Messages go one after the other: a second key press waits for the first message to be pasted. */
let sending = Promise.resolve();

/**
 * One player choice = one chat message (Enter, Ctrl+V, Enter).
 * @param {string} command text of the message
 * @param {string} [heldAccelerator] hotkey that triggered it (its modifiers may still be held down)
 * @returns {Promise<boolean>} false when nothing was sent (empty text or the game lost the focus)
 */
function sendChatCommand(command, heldAccelerator = '') {
  const next = sending.then(() => sendOne(command, heldAccelerator));
  // A failed message does not block the next ones; the caller logs the error.
  sending = next.catch(() => {});
  return next;
}

async function sendOne(command, heldAccelerator) {
  // One key = one message: only the first line counts (a line break in the text would send more than one message).
  const text = String(command || '').split(/\r?\n/)[0].trim().slice(0, 256);
  if (!text || !foregroundInfo().poeFocused) return false;
  shared.suppressClipUntil = Date.now() + RESTORE_MS + 1000;
  // A second message right after another: the clipboard still holds the first one, so keeps what was saved before it.
  const saved = clipRestore ? clipRestore.saved : await saveClipboard();
  cancelClipRestore();
  // Waits for the text to be in the clipboard before the game's Ctrl+V.
  await clipboard.writeText(text);
  const ourSeq = clipboardSequence();
  sendChatPaste(heldAccelerator);
  // A whisper starts with the other player's name, which does not go to the log.
  dlog('chat macro', { command: text.startsWith('@') ? 'whisper' : text.split(' ')[0] });
  // Restores what was in the clipboard, unless the player copied something else meanwhile.
  const timer = setTimeout(async () => {
    clipRestore = null;
    // Nothing was copied before: the message stays in the clipboard rather than wiping it.
    if (!saved.text && !saved.items) return;
    // The player copied something else meanwhile (without the sequence number, compares the text).
    const changed = ourSeq !== null ? clipboardSequence() !== ourSeq : (await clipboardWatch.readClipboardText()) !== text;
    if (!changed) await restoreClipboard(saved);
  }, RESTORE_MS);
  clipRestore = { saved, timer };
  return true;
}

Object.assign(exports, { sendChatCommand, cancelClipRestore });
