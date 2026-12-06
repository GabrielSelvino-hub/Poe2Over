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
 * Name saved for a single key pressed in a hotkey field (no modifiers): by physical key, so the same key works on any
 * keyboard layout; matches the names the main process turns into virtual-key codes (vkOf in main/src/app/win32.cjs).
 * Returns '' for keys that cannot be used.
 */
export function singleKeyName(ev: KeyboardEvent): string {
  const code = ev.code;
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return digit[1];
  const numpad = /^Numpad([0-9])$/.exec(code);
  if (numpad) return `num${numpad[1]}`;
  const arrow = /^Arrow(Up|Down|Left|Right)$/.exec(code);
  if (arrow) return arrow[1];
  // F-keys, PageUp/Down, Home, End and Insert are left out: they can be global hotkeys without a modifier.
  const named: Record<string, string> = {
    Equal: '=',
    Minus: '-',
    NumpadAdd: 'numadd',
    NumpadSubtract: 'numsub',
    Space: 'Space',
  };
  return named[code] ?? '';
}
