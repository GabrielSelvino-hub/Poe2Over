'use strict';
/**
 * Notices items copied in the game and sends them to the item window or the price check.
 */
const { clipboard } = require('electron');
const { clipboardSequence, foregroundInfo } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { looksLikeItem } = require('../app/item-text.cjs');
const { routeItem } = require('../app/item-route.cjs');
const compareWindow = require('../windowing/compare-window.cjs');
const itemWindow = require('../windowing/item-window.cjs');
const overlays = require('../windowing/overlays.cjs');
const priceWindow = require('../windowing/price-window.cjs');

let clipTimer = null;

let lastClip = '';
let lastSeq = null;

/**
 * Game language, detected from the copied item ("Classe do Item:" = Portuguese client). Only switches to Portuguese and only if the player
 * never picked the game language by hand (Settings → Language); whoever prefers English names changes it by hand and it sticks.
 */
function detectGameLanguage(text) {
  if (!/^Classe do Item: /m.test(text)) return;
  const ui = shared.config?.ui || {};
  if (!ui.lang || ui.gameNamesManual || ui.gameNames === 'pt') return; // no language stored yet: let the screen pick the first-launch one
  shared.config.ui = { ...ui, gameNames: 'pt' };
  shared.configStore.write(shared.config);
  overlays.broadcastConfig();
  dlog('idioma do jogo detectado', { gameNames: 'pt' });
}

/**
 * Features that answer the omnikey on one kind of special item (see app/item-route.cjs): kind -> { handler, enabled }.
 * handler(text, parsed) returns true when it took the copy (the item popup then does not open). Filled by each feature
 * when the app starts (registerItemRoute); with none registered, every copy goes to the item popup as before.
 */
const itemRoutes = new Map();

/**
 * @param {'gem' | 'uncutGem' | 'emotion' | 'relic'} kind
 * @param {(text: string, parsed: object) => boolean} handler
 * @param {() => boolean} [enabled] the feature is on (Settings); off = the copy goes on to the item popup
 */
function registerItemRoute(kind, handler, enabled = () => true) {
  itemRoutes.set(kind, { handler, enabled });
}

function anyItemRouteOn() {
  for (const r of itemRoutes.values()) if (safeEnabled(r)) return true;
  return false;
}

function safeEnabled(route) {
  try {
    return route.enabled() === true;
  } catch {
    return false;
  }
}

/** Gives the copied item to the feature of its kind; true when that feature took it. */
function routeToFeature(text) {
  if (!itemRoutes.size) return false;
  const parsed = routeItem(text);
  const route = parsed.kind ? itemRoutes.get(parsed.kind) : null;
  if (!route || !safeEnabled(route)) return false;
  try {
    const taken = route.handler(text, parsed) === true;
    if (taken) dlog('item especial', { tipo: parsed.kind });
    return taken;
  } catch (err) {
    dlog('item especial: erro', { tipo: parsed.kind, msg: String(err?.message || err) });
    return false;
  }
}

let clipBusy = false;

async function clipboardTick() {
  if (clipBusy) return;
  clipBusy = true;
  try {
    await clipboardTickInner();
  } catch (err) {
    dlog('erro no item info', String(err && err.stack ? err.stack : err));
  } finally {
    clipBusy = false;
  }
}

/** In Electron 45 reading the clipboard is asynchronous (Promise<string>). */
async function readClipboardText() {
  const t = await clipboard.readText();
  return typeof t === 'string' ? t : '';
}

async function clipboardTickInner() {
  // Detects each new copy by the Windows sequence number (or, without it, by the text changing).
  const seq = clipboardSequence();
  let changed = false;
  let text = null;
  if (Date.now() < shared.suppressClipUntil) {
    lastSeq = seq;
    return;
  }
  // GGG policy (overlays): the clipboard is only read because of a player action in the game.
  // Copies made outside PoE2 (browser, password manager...) are never read, not even to be discarded later.
  const mayRead = () => {
    const fg = foregroundInfo();
    const priceWanted = priceWindow.priceRequested() || compareWindow.compareRequested();
    return fg.poeFocused || priceWanted || Date.now() < shared.forceShowUntil || !!process.env.GDE_SNAPSHOT_DIR;
  };
  if (seq !== null) {
    if (seq !== lastSeq) {
      lastSeq = seq;
      if (mayRead()) {
        changed = true;
        text = await readClipboardText();
      }
    }
  } else if (mayRead()) {
    text = await readClipboardText();
    if (text !== lastClip) changed = true;
  }
  if (changed) {
    lastClip = text;
    const isItem = looksLikeItem(text);
    // The game did not copy an item (cursor on an empty spot): do not let a price/compare request pick up some later copy.
    if (!isItem) {
      const pricePend = priceWindow.takePendingPrice();
      const comparePend = compareWindow.takePendingCompare();
      // Only the fact is logged, never the copied text.
      if (pricePend || comparePend) dlog('cópia sem item (cursor fora do item?)', { preco: !!pricePend, comparar: !!comparePend });
    }
    if (isItem) {
      // Focus measured now (not the last second's): the player has just copied in the game.
      const fg = foregroundInfo();
      shared.lastFg = fg;
      const priceWanted = priceWindow.priceRequested() || compareWindow.compareRequested();
      const ok = fg.poeFocused || priceWanted || Date.now() < shared.forceShowUntil || !!process.env.GDE_SNAPSHOT_DIR;
      dlog('item copiado', { ok, poeFocused: fg.poeFocused, cls: fg.className, firstLine: text.split(/\r?\n/)[0] });
      if (ok && fg.poeFocused) detectGameLanguage(text);
      if (ok) {
        // Clan screen capturing gear/stash/loan items: the copy also goes to the main window (the normal flow goes on).
        if (shared.socialCaptureMode && shared.mainWin && !shared.mainWin.isDestroyed()) {
          overlays.send(shared.mainWin, 'social:captured-item', { mode: shared.socialCaptureMode, text });
        }
        const pend = priceWindow.takePendingPrice();
        if (pend && Date.now() < pend.until) {
          priceWindow.showPrice(text, pend.locked);
          return;
        }
        const comparePend = compareWindow.takePendingCompare();
        if (comparePend && Date.now() < comparePend.until) {
          void compareWindow.showCompare(text);
          return;
        }
        // Gems, uncut gems, emotions and relics go to their own feature (anoints, gems...) when one is registered and on.
        if (routeToFeature(text)) return;
        // Olho O Poe Aee!: the item popup is off until the player turns it on (Settings).
        if (shared.config?.itemInfo?.enabled === true) {
          itemWindow.showItem(text);
          return;
        }
      }
    }
  }
  itemWindow.autoHideItem();
}

function stopClipboardWatch() {
  if (clipTimer) clearInterval(clipTimer);
}

function startClipboardWatch() {
  const enabled = shared.config?.itemInfo?.enabled === true || shared.config?.price?.enabled !== false || shared.config?.pob?.enabled === true || anyItemRouteOn() || !!shared.socialCaptureMode;
  if (enabled && !clipTimer) {
    // Does not read the clipboard content when starting (GGG policy: only on a player action in the game). The Windows
    // sequence number is enough to ignore what had been copied before.
    lastClip = '';
    lastSeq = clipboardSequence();
    dlog('item info ligado', { seq: lastSeq });
    clipTimer = setInterval(() => {
      void clipboardTick();
    }, 200);
  } else if (!enabled && clipTimer) {
    clearInterval(clipTimer);
    clipTimer = null;
    itemWindow.hideItem();
  }
}

Object.assign(exports, { clipboardTick, readClipboardText, startClipboardWatch, stopClipboardWatch, registerItemRoute });
