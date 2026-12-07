'use strict';
/**
 * Olho O Poe Aee! — messages of the Clan (`social:*`), the clan loot filters (`filters:*`) and the
 * olhoopoeaee:// links (open a clan or a profile from a link in Discord, the browser...).
 *
 *  - The Clan API is only called from here (social.cjs): the interface keeps `connect-src 'self'`.
 *  - Clan loot filters: narrow calls, the interface never sends a path (names, text and results only) and only the
 *    main window may call them. The folder is always chosen here: Documents\My Games\Path of Exile 2 (real Documents
 *    folder, OneDrive redirection included) or a folder the player picked that is named "Path of Exile 2".
 *    Nothing is overwritten, nothing is activated in the game and the text is never executed.
 *  - Capture mode (gear, stash, loan): while the Clan screen asks for it, an item the player copies in the game is
 *    also sent to the main window (see shortcuts/clipboard-watch.cjs). Same GGG rule as the rest: only a copy the player
 *    made in the game is read.
 */
const path = require('node:path');
const fs = require('node:fs');
const { app, dialog, ipcMain } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { tr } = require('../app/lang.cjs');
const clipboardWatch = require('../shortcuts/clipboard-watch.cjs');
const mainWindow = require('../windowing/main-window.cjs');
const overlays = require('../windowing/overlays.cjs');
const { SocialClient } = require('./social.cjs');
const clanFilters = require('./clan-filters.cjs');

const PROTOCOL = 'olhoopoeaee';

let social = null;
let pendingDeepLink = null;

/** Parses olhoopoeaee://open/ABCD, olhoopoeaee://cla/ABCD, olhoopoeaee://perfil/ABCD. */
function parseDeepLink(argv = []) {
  for (const arg of argv) {
    if (typeof arg !== 'string' || !arg.toLowerCase().startsWith(PROTOCOL + '://')) continue;
    const m = /^olhoopoeaee:\/\/([a-z]+)\/([A-Za-z0-9]{4})/i.exec(arg.trim());
    if (m) return { action: m[1].toLowerCase(), code: m[2].toUpperCase() };
  }
  return null;
}

function dispatchDeepLink(dl) {
  if (!dl) return;
  pendingDeepLink = dl;
  if (shared.mainWin && !shared.mainWin.isDestroyed()) {
    mainWindow.showMain();
    overlays.send(shared.mainWin, 'social:deeplink', dl);
  }
}

/** Second instance started by a link: opens the link here; otherwise just shows the window. */
function onSecondInstance(argv) {
  const dl = parseDeepLink(argv);
  if (dl) dispatchDeepLink(dl);
  else mainWindow.showMain();
}

/** Registers olhoopoeaee:// and keeps the link the app was opened with. Call once the app is ready. */
function initSocial() {
  try {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
    } else {
      app.setAsDefaultProtocolClient(PROTOCOL);
    }
  } catch {
    /* protocol registration can fail in restricted environments: links just do not open the app */
  }
  pendingDeepLink = parseDeepLink(process.argv);
  social = new SocialClient(dlog);
}

function registerSocialIpc() {
  ipcMain.handle('social:session-get', () => social?.getPublicSession() ?? { authenticated: false, user: null });
  ipcMain.handle('social:session-set', (_e, s) => social?.saveSession(s?.token || '', s?.user || null) ?? false);
  ipcMain.handle('social:session-clear', () => social?.saveSession('', null) ?? true);
  ipcMain.handle('social:request', (_e, opts) => social?.request(opts || {}));
  ipcMain.on('social:capture-mode', (_e, mode) => {
    shared.socialCaptureMode = mode === 'gear' || mode === 'stash' || mode === 'loan' ? mode : null;
    clipboardWatch.startClipboardWatch();
  });
  ipcMain.handle('social:deeplink-consume', () => {
    const dl = pendingDeepLink;
    pendingDeepLink = null;
    return dl;
  });

  let filterFolderChosen = null;
  const filterCallerOk = (e) => !!shared.mainWin && !shared.mainWin.isDestroyed() && e.sender === shared.mainWin.webContents;
  const filterShortText = (v, max) => (typeof v === 'string' && v.length <= max ? v : '');
  const filterFolder = () => {
    if (filterFolderChosen) return filterFolderChosen;
    try {
      return clanFilters.defaultFilterFolder(app.getPath('documents'));
    } catch {
      return null;
    }
  };
  const filterGate = (e) => {
    if (!filterCallerOk(e)) return { ok: false, code: 'denied' };
    if (process.platform !== 'win32') return { ok: false, code: 'unsupported' };
    return null;
  };
  /** Validates the revision sent back by the interface (title/version only shape the file name, never a path). */
  const filterPayload = (p) => {
    const sha = typeof p?.sha256 === 'string' && /^[0-9a-f]{64}$/.test(p.sha256) ? p.sha256 : null;
    return {
      title: filterShortText(p?.title, 80),
      version: filterShortText(p?.version, 32),
      content: typeof p?.content === 'string' ? p.content : '',
      sha256: sha,
    };
  };
  ipcMain.handle('filters:list', (e) => {
    const blocked = filterGate(e);
    if (blocked) return blocked;
    const dir = filterFolder();
    const r = clanFilters.listFilterFiles(dir);
    return r.ok ? { ok: true, folder: dir, custom: !!filterFolderChosen, files: r.files } : { ...r, folder: dir };
  });
  ipcMain.handle('filters:read', (e, name) => {
    const blocked = filterGate(e);
    return blocked || clanFilters.readFilterFile(filterFolder(), filterShortText(name, 200));
  });
  ipcMain.handle('filters:pick', async (e) => {
    if (!filterCallerOk(e)) return { ok: false, code: 'denied' };
    const res = await dialog.showOpenDialog(shared.mainWin, {
      title: tr('Escolher arquivo de filtro', 'Choose a filter file'),
      filters: [{ name: tr('Filtro de loot', 'Loot filter'), extensions: ['filter'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, code: 'canceled' };
    return clanFilters.readAbsoluteFile(res.filePaths[0], false);
  });
  ipcMain.handle('filters:choose-folder', async (e) => {
    const blocked = filterGate(e);
    if (blocked) return blocked;
    const res = await dialog.showOpenDialog(shared.mainWin, {
      title: tr('Escolher a pasta "Path of Exile 2" dos filtros', 'Choose the "Path of Exile 2" filters folder'),
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, code: 'canceled' };
    const dir = res.filePaths[0];
    if (!clanFilters.isRecognizedFolder(dir)) return { ok: false, code: 'not-recognized' };
    try {
      fs.accessSync(dir, fs.constants.W_OK);
    } catch {
      return { ok: false, code: 'no-permission' };
    }
    filterFolderChosen = dir;
    return { ok: true, folder: dir };
  });
  ipcMain.handle('filters:install', (e, p) => {
    const blocked = filterGate(e);
    if (blocked) return blocked;
    const f = filterPayload(p);
    if (!f.sha256) return { ok: false, code: 'integrity' };
    const dir = filterFolder();
    const r = clanFilters.installFilter({ dir, ...f });
    return r.ok ? { ...r, folder: dir } : r;
  });
  ipcMain.handle('filters:save-as', async (e, p) => {
    if (!filterCallerOk(e)) return { ok: false, code: 'denied' };
    const f = filterPayload(p);
    if (!f.sha256) return { ok: false, code: 'integrity' };
    const check = clanFilters.checkContent(f.content, f.sha256);
    if (!check.ok) return check;
    let start;
    try {
      start = path.join(app.getPath('downloads'), clanFilters.baseFileName(f.title, f.version) + '.filter');
    } catch {
      start = clanFilters.baseFileName(f.title, f.version) + '.filter';
    }
    const res = await dialog.showSaveDialog(shared.mainWin, {
      title: tr('Salvar filtro como…', 'Save filter as…'),
      defaultPath: start,
      filters: [{ name: tr('Filtro de loot', 'Loot filter'), extensions: ['filter'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, code: 'canceled' };
    const file = res.filePath.toLowerCase().endsWith('.filter') ? res.filePath : res.filePath + '.filter';
    return clanFilters.writeChosenFile(file, f);
  });
}

Object.assign(exports, { initSocial, registerSocialIpc, onSecondInstance, parseDeepLink });
