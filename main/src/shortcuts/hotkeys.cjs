'use strict';
/**
 * Global hotkeys (registered only while PoE2 is in the foreground).
 */
const { globalShortcut } = require('electron');
const { foregroundInfo, sendAdvancedCopy, isKeyDown, keyRepeatDelayMs, vkOf } = require('../app/win32.cjs');
const { createPressGuard } = require('./one-press.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const chat = require('./chat.cjs');
const escapeKey = require('./escape-key.cjs');
const gameFocus = require('./game-focus.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const overlays = require('../windowing/overlays.cjs');
const compareWindow = require('../windowing/compare-window.cjs');
const priceWindow = require('../windowing/price-window.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');

/** Second way to open the Guide over the game, next to holding ESC (author's request). */
const OPEN_GUIDE_KEY = 'Shift+Space';

/** A held key repeats the hotkey: every hotkey runs once per press (ESC has its own hold logic). */
const pressGuard = createPressGuard({ isKeyDown, vkOf, repeatDelayMs: keyRepeatDelayMs });

function tryRegister(accel, fn) {
  try {
    // register() returns false (without an error) when another program already uses the combination.
    if (globalShortcut.register(accel, fn)) return true;
    dlog('atalho NÃO registrado (outro programa usa a tecla?)', { key: accel });
  } catch (err) {
    dlog('atalho falhou', { key: accel, err: err.message });
  }
  shared.hotkeyConflicts.add(accel);
  return false;
}

function registerHotkeys() {
  macroMenu.closeMacroMenu();
  regexMenu.closeRegexMenu();
  globalShortcut.unregisterAll();
  pressGuard.reset();
  if (!shared.hotkeysActive) return;
  shared.hotkeyConflicts = new Set(); // only rebuilt on a real registration: the warning stays visible when the player opens the Guide
  const hk = shared.config?.hotkeys || {};
  // Chat macros: only work after the player chooses a key.
  const bindFn = (accel, fn, opts) => (accel ? tryRegister(accel, pressGuard.oncePerPress(accel, fn, opts)) : false);
  bindFn(hk.hideout, () => chat.sendChatCommand('/hideout', hk.hideout).catch((err) => dlog('hideout: erro', { msg: err.message })));
  if (shared.config?.window?.escMenu !== false) {
    // ESC tells a tap (goes to the game) from a hold (opens the Guide) by itself, so it skips the press guard.
    tryRegister('Escape', escapeKey.onEscHotkey);
    // A player key already set to Shift+Space wins: not a conflict with another program, so nothing to warn about.
    const ownKeys = Object.values(hk).map((k) => String(k || '').toLowerCase());
    if (!ownKeys.includes(OPEN_GUIDE_KEY.toLowerCase())) bindFn(OPEN_GUIDE_KEY, escapeKey.onOpenHotkey);
  }
  // Same key toggles the menu: a press that closes it is logged, so "pressed and nothing opened" can be explained.
  bindFn(hk.macroMenu, () => {
    if (!macroMenu.isMacroOpen()) return void macroMenu.openMacroMenu();
    dlog('macros: menu fechado pela tecla');
    macroMenu.closeMacroMenu();
  });
  bindFn(hk.regexMenu, () => {
    if (!regexMenu.isRegexOpen()) return void regexMenu.openRegexMenu();
    dlog('regex rapida: menu fechado pela tecla');
    regexMenu.closeRegexMenu();
  });
  if (shared.config?.price?.enabled !== false) {
    if (hk.priceLocked && hk.priceLocked === hk.priceCheck) dlog('atalhos de preço iguais: só o primeiro vale', { key: hk.priceLocked });
    // The item copy sends a fake key-up of the hotkey's letter, so the guard waits for the key repeats to stop.
    bindFn(hk.priceLocked, () => priceWindow.startPriceCheck(true), { fakesRelease: true });
    bindFn(hk.priceCheck, () => priceWindow.startPriceCheck(false), { fakesRelease: true });
  }
  // PoB2 comparison: optional, only when the player turned it on (it needs their own Path of Building install).
  if (shared.config?.pob?.enabled === true) bindFn(hk.pobCompare, () => compareWindow.startCompareCheck(), { fakesRelease: true });
  const bind = (accel, cmd) => bindFn(accel, () => overlays.send(shared.mainWin, 'hud:command', cmd));
  bind(hk.prev, { type: 'prev' });
  bind(hk.next, { type: 'next' });
  bind(hk.pause, { type: 'pause' });
  const omnikey = hk.omnikey ?? 'Capslock';
  if (omnikey && shared.config?.itemInfo?.omnikey !== false) {
    const ok = bindFn(omnikey, () => {
      // Only acts with PoE2 in the foreground: one player key = one Ctrl+Alt+C.
      const fg = foregroundInfo();
      dlog('omnikey', { poeFocused: fg.poeFocused, cls: fg.className });
      if (!fg.poeFocused) return;
      shared.forceShowUntil = Date.now() + 1500;
      sendAdvancedCopy();
    });
    dlog('omnikey registrada', { key: omnikey, ok });
  }
  if (hk.toggleHud) {
    bindFn(hk.toggleHud, () => {
      shared.config.hud = { ...(shared.config.hud || {}), enabled: shared.config?.hud?.enabled === false };
      shared.configStore.write(shared.config);
      overlays.broadcastConfig();
      shared.lastEnvKey = '';
      gameFocus.pollEnv();
    });
  }
}

Object.assign(exports, { registerHotkeys });
