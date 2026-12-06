'use strict';
/**
 * ESC (held) and Shift+Space with the game focused: open the Guide over the game.
 */
const { isKeyDown, sendKeyTap } = require('../app/win32.cjs');
const { globalShortcut } = require('electron');
const shared = require('../app/shared.cjs');
const itemWindow = require('../windowing/item-window.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const mainWindow = require('../windowing/main-window.cjs');
const priceWindow = require('../windowing/price-window.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');
const layoutWindow = require('../windowing/layout-window.cjs');
const overlayExclusive = require('../windowing/overlay-exclusive.cjs');
// --- slot: gems ---
const gemsWindow = require('../windowing/gems-window.cjs');

// --- slot: tree ---
const treeWindow = require('../windowing/tree-window.cjs');

// --- slot: stash ---
const stashWindow = require('../windowing/stash-window.cjs');

// --- slot: runes ---
const runesWindow = require('../windowing/runes-window.cjs');

/**
 * ESC with PoE2 focused, like Exile-UI (Hotkeys_ESC):
 * - Held for 250 ms: opens the Guide over the game; the game does not receive ESC (no pause).
 * - Quick tap: first closes whatever is ours (macro menu, item info); if there is nothing,
 *   forwards ONE ESC to the game. A pinned overlay is skipped (it only closes with × or its key).
 */
let escWatch = null;

/** Puts the Guide over the game, closing our small overlays first (they would sit on top of it). */
function openGuideOverGame() {
  itemWindow.hideItem();
  priceWindow.hidePrice();
  if (macroMenu.isMacroOpen()) macroMenu.closeMacroMenu();
  if (regexMenu.isRegexOpen()) regexMenu.closeRegexMenu();
  layoutWindow.closeLayouts();
  // --- slot: gems ---
  gemsWindow.closeGems();

  // --- slot: tree ---
  treeWindow.closeTree();

  // --- slot: stash ---
  stashWindow.hideStash();

  // --- slot: runes ---
  runesWindow.closeRunes();

  mainWindow.showMainOverGame();
}

/** Shift+Space with PoE2 focused: opens the Guide right away (same as holding ESC, one key = one action). */
function onOpenHotkey() {
  openGuideOverGame();
}

function onEscHotkey() {
  if (escWatch) return; // auto-repeat while the key is held down
  const started = Date.now();
  const holdMs = shared.config?.window?.escHoldMs || 250;
  let opened = false;
  shared.escHeld = true;
  escWatch = setInterval(() => {
    const down = isKeyDown(0x1b);
    if (down && !opened && Date.now() - started >= holdMs) {
      opened = true;
      openGuideOverGame();
    }
    if (!down || Date.now() - started > 10000) {
      clearInterval(escWatch);
      escWatch = null;
      shared.escHeld = false;
      if (opened) return;
      if (macroMenu.isMacroOpen()) macroMenu.closeMacroMenu();
      else if (regexMenu.isRegexOpen()) regexMenu.closeRegexMenu();
      else if (layoutWindow.isLayoutsOpen() && !overlayExclusive.isPinned('layouts')) layoutWindow.closeLayouts();
      // Phase 1 overlays: one "else if (x.isOpen()) x.close();" line in each slot.
      // --- slot: gems ---
      else if (gemsWindow.isGemsOpen() && !overlayExclusive.isPinned('gems')) gemsWindow.closeGems();

      // --- slot: tree ---
      // A pinned overlay ignores the quick Esc (only ×, its key, unpinning or holding Esc for the Guide close it).
      else if (treeWindow.isTreeOpen() && !overlayExclusive.isPinned('tree')) treeWindow.closeTree();

      // --- slot: stash ---
      else if (stashWindow.isStashOpen()) stashWindow.hideStash();

      // --- slot: runes ---
      else if (runesWindow.isRunesOpen() && !overlayExclusive.isPinned('runes')) runesWindow.closeRunes();

      else if (itemWindow.isItemVisible()) itemWindow.hideItem();
      else if (priceWindow.isPriceVisible()) priceWindow.hidePrice();
      else passEscToGame();
    }
  }, 20);
}

/** Forwards ESC to the game: releases the hotkey, sends the key and registers it again. */
function passEscToGame() {
  try {
    globalShortcut.unregister('Escape');
  } catch {
    /* ignore */
  }
  sendKeyTap(0x1b);
  setTimeout(() => {
    if (shared.hotkeysActive && shared.config?.window?.escMenu !== false) {
      try {
        globalShortcut.register('Escape', onEscHotkey);
      } catch {
        /* ignore */
      }
    }
  }, 60);
}

Object.assign(exports, { onEscHotkey, onOpenHotkey });
