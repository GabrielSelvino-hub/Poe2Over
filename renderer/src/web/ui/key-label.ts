/** Symbols for single keys saved in Settings › Hotkeys (overlay keys such as "Up", "=", "numadd"). */
const SYMBOLS: Record<string, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
  '=': '+',
  plus: '+',
  '-': '−',
  minus: '−',
  numadd: 'Num +',
  numsub: 'Num −',
};

/** Short label of a saved key for the overlays' buttons and hints ("—" when the key was cleared). */
export function keyLabel(key: string | undefined): string {
  const k = String(key ?? '').trim();
  if (!k) return '—';
  const num = /^num([0-9])$/i.exec(k);
  if (num) return `Num ${num[1]}`;
  return SYMBOLS[k.toLowerCase()] ?? k;
}

/**
 * Name saved for a single key pressed in a hotkey field (no modifiers); matches the names the main process turns into
 * Windows virtual-key codes (vkOf in main/src/app/win32.cjs). Windows names letters and the +/- keys by the character
 * they type in the player's keyboard layout (on AZERTY the key in the Q place is VK "A"), so those come from ev.key;
 * digits, numpad, arrows and Space are the same on every layout, so they come from the physical key (ev.code).
 * Returns '' for keys that cannot be used.
 */
export function singleKeyName(ev: KeyboardEvent): string {
  const code = ev.code;
  const numpad = /^Numpad([0-9])$/.exec(code);
  if (numpad) return `num${numpad[1]}`;
  if (code === 'NumpadAdd') return 'numadd';
  if (code === 'NumpadSubtract') return 'numsub';
  const arrow = /^Arrow(Up|Down|Left|Right)$/.exec(code);
  if (arrow) return arrow[1];
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return digit[1];
  if (code === 'Space') return 'Space';
  const key = ev.key ?? '';
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  if (key === '-') return '-';
  if (key === '=' || key === '+') return '=';
  // A letter key typing no Latin letter (e.g. a Cyrillic layout): Windows still names it by the Latin letter.
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];
  // F-keys, PageUp/Down, Home, End and Insert are left out: they can be global hotkeys without a modifier.
  return '';
}
