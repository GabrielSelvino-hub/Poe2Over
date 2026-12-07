'use strict';
/**
 * State that more than one module of the main process reads or changes. Always used as `shared.name`,
 * so a change made in one file is seen by the others. What only one module uses stays inside that module.
 */
module.exports = {
  mainWin: null,
  hudWin: null,
  itemWin: null,
  macroWin: null,
  regexWin: null,
  priceWin: null,
  /** Preview of a listing's item (shows next to the price window and ignores the mouse). */
  priceTipWin: null,
  /** PoB2 item comparison overlay window. */
  compareWin: null,
  /** Zone layouts over the game (opened by the player's key). */
  layoutWin: null,

  // --- slot: gems --- (gemcutting + gem setup overlay)
  gemsWin: null,

  // --- slot: tree --- (PoB2 passive tree over the game)
  treeWin: null,

  // --- slot: stash --- (prices over the stash tab)
  stashWin: null,

  // --- slot: runes --- (runeshape rewards price panel)
  runesWin: null,

  /** Overlays that show one at a time (windowing/overlay-exclusive.cjs): name -> { isOpen, close }. */
  exclusiveOverlays: new Map(),

  /** Alarm and note windows over the game, by kind (null when closed). */
  widgetWins: {},
  /** PoB2 engine process manager (started only when the comparison is used). */
  pobWorker: null,
  trade: null,
  updater: null,
  // Main window over the game (holding ESC or "See route"); minimizes again on a click in the game.
  overGame: false,
  channel: null,
  obs: null,
  // While a chat macro is using the clipboard, item info ignores changes.
  suppressClipUntil: 0,
  configStore: undefined,
  stateStore: undefined,
  config: {},
  lastEnvKey: '',
  // Game state as seen by the log: on the login/character selection screen or inside an area.
  // area = last area from the log ({ areaId, seed }), for the zone layouts.
  game: { atLogin: false, hasArea: false, campaign: false, area: null },
  dragTimer: null,
  forceShowUntil: 0,
  // Hotkeys are only registered while PoE2 is in the foreground (CapsLock goes back to normal outside the game).
  hotkeysActive: false,
  /** Hotkeys Windows refused (another program already uses the combination): shown in Settings. */
  hotkeyConflicts: new Set(),
  lastFg: { available: false, poeFocused: false },
  /** Called once each time the game gets the focus back (e.g. the loot filter checks for a new online version). */
  onGameFocused: [],
  escHeld: false,
  /** Clan screen waiting for an item copied in the game (gear, stash, loan); null = not capturing. */
  socialCaptureMode: null,
  quitting: false,
};
