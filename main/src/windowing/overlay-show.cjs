'use strict';
/**
 * Show/hide for overlays that OBS records even while hidden (HUD, alarm, notes).
 *
 * They must not be throttled while hidden (OBS keeps showing them and the timer keeps running), but showing a window
 * again with background throttling off makes Chromium drop every mousedown on that page from then on (only mouseup
 * arrives): arrows, drag and × stop working until the app restarts. Tested: throttling on right before showInactive()
 * keeps clicks working; turning it on after showInactive() is too late. While visible the page is not throttled anyway.
 */

function showOverlay(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.setBackgroundThrottling(true);
  win.showInactive();
}

function hideOverlay(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.setBackgroundThrottling(false);
  win.hide();
}

Object.assign(exports, { showOverlay, hideOverlay });
