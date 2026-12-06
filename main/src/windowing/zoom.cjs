'use strict';
/**
 * Size of the windows and text of each overlay.
 */
const { screen } = require('electron');
const shared = require('../app/shared.cjs');

/**
 * Overlays (HUD, item info, macros) scale with screen height, like Exile-UI:
 * 1080p = 100%, 1440p ≈ 133%, 4K ≈ 200%; the player can still adjust it in Settings → HUD.
 */
// 0.576 × 1.1: the old 110% is the new 100% (author's request, config v16 keeps adjusted sizes looking the same).
const BASE_SCALE = 0.6336;

function overlayZoom() {
  const { bounds } = screen.getPrimaryDisplay();
  const user = Number(shared.config?.hud?.scale) || 1;
  // Size 100% is what used to be 80%, twice, then 90% (0.8 × 0.8 × 0.9): BASE_SCALE makes the default smaller (author's request).
  return Math.max(0.4, Math.min(3, (bounds.height / 1080) * BASE_SCALE * user));
}

// Taller than the panel usually is (it sticks to the bottom and the rest is transparent and click-through): a step with
// two quest item bonuses plus an alarm needs ~330, and above that the act line and the drag handle were cut off.
const BASE_HUD = { width: 440, height: 360 };
/** Horizontal bar look of the act tracker: wide and short (the bar sticks to the bottom of the window). */
const BASE_HUD_BAR = { width: 1480, height: 150 };

/** Per-overlay size chosen by the player (Settings › Overlays), on top of the general size. */
const SIZE_MIN = 0.6;
const SIZE_MAX = 2.0;

function overlaySize(kind) {
  const v = Number(shared.config?.hud?.sizes?.[kind]);
  return Number.isFinite(v) && v > 0 ? Math.max(SIZE_MIN, Math.min(SIZE_MAX, v)) : 1;
}

/** Zoom of one overlay: general size × its own size. */
function kindZoom(kind) {
  return overlayZoom() * overlaySize(kind);
}

function hudSize() {
  const z = kindZoom('hud');
  const base = shared.config?.hud?.layout === 'bar' ? BASE_HUD_BAR : BASE_HUD;
  return { width: Math.round(base.width * z), height: Math.round(base.height * z) };
}

/** Item/waystone popup: 30% smaller than the other overlays (players' request). */
const ITEM_SCALE = 0.7;

function itemZoom() {
  return overlayZoom() * ITEM_SCALE;
}

function itemWidth() {
  return Math.round(600 * itemZoom());
}

/** Quick regex menu: a bit smaller than the other overlays (compact dimensions). */
function regexZoom() {
  return overlayZoom() * 0.95;
}

/** Quick menus (regex and macros) share size and look. */
function regexWidth() {
  return Math.round(400 * regexZoom());
}

function macroWidth() {
  return regexWidth();
}

/** Price window: a bit smaller than the other overlays (it has a lot of content). */
function priceZoom() {
  // Font ~7% larger (text is small in game); the width in design px shrinks by the same ratio.
  return kindZoom('price') * PRICE_FONT_BOOST;
}

const PRICE_FONT_BOOST = 1.07;

function priceWidth() {
  // Real window ~13% narrower than the old one (575 → 500 of the old zoom), then 16% more (420), then +5% (441): in design px, 441 / boost.
  return Math.round((441 / PRICE_FONT_BOOST) * priceZoom());
}

/**
 * PoB2 comparison card: slightly smaller than the other overlays, times its own size (Settings › Overlays).
 * Zone layouts, gems and runes use the plain kindZoom: their text follows the price window's size through the
 * overlay type scale (renderer/src/web/ui/overlay-type.scss).
 */
const CARD_SCALE = 0.9;

function compareZoom() {
  return kindZoom('compare') * CARD_SCALE;
}

function compareWidth() {
  return Math.round(440 * compareZoom());
}

/** Text size of the main window (Settings → Language and text). */
function appZoom() {
  return Math.max(0.8, Math.min(1.6, Number(shared.config?.ui?.appScale) || 1));
}

function zoomOf(win) {
  if (win === shared.itemWin) return itemZoom();
  if (win === shared.compareWin) return compareZoom();
  if (win === shared.priceWin || win === shared.priceTipWin) return priceZoom();
  if (win === shared.regexWin || win === shared.macroWin) return regexZoom();
  if (win === shared.hudWin) return kindZoom('hud');
  if (win === shared.layoutWin) return kindZoom('layouts');
  // --- slot: gems ---
  if (win === shared.gemsWin) return kindZoom('gems');
  // --- slot: tree ---
  if (win === shared.treeWin) return kindZoom('tree');
  // --- slot: stash ---
  if (win === shared.stashWin) return kindZoom('stash');
  // --- slot: runes ---
  if (win === shared.runesWin) return kindZoom('runes');
  if (win === shared.widgetWins?.alarm) return kindZoom('alarm');
  if (win === shared.widgetWins?.note) return kindZoom('note');
  return overlayZoom();
}

function applyZoom(win) {
  if (win && !win.isDestroyed()) win.webContents.setZoomFactor(zoomOf(win));
}

Object.assign(exports, { appZoom, hudSize, applyZoom, overlayZoom, kindZoom, itemWidth, priceWidth, priceZoom, compareZoom, compareWidth, macroWidth, regexWidth, itemZoom });
