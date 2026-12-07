export function formatDuration(totalSecs: number): string {
  const s = Math.max(0, Math.floor(totalSecs || 0));
  if (s === 0) return '0m';
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function formatGold(val: number): string {
  const n = Math.max(0, Math.floor(val || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString('pt-BR');
}

export function formatNumber(val: number, decimals = 0): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function currencyLabel(id: string | null | undefined): string {
  const map: Record<string, string> = {
    divine: 'Divine Orb',
    exalted: 'Exalted Orb',
    chaos: 'Chaos Orb',
    mirror: 'Mirror of Kalandra',
    regal: 'Regal Orb',
    vaal: 'Vaal Orb',
    alchemy: 'Orb of Alchemy',
    annul: 'Orb of Annulment',
    chance: 'Orb of Chance',
    gold: 'Gold',
  };
  const key = (id || '').toLowerCase();
  return map[key] || id || 'Currency';
}

export const COMMON_CURRENCIES = [
  { id: 'divine', label: 'Divine Orb' },
  { id: 'exalted', label: 'Exalted Orb' },
  { id: 'chaos', label: 'Chaos Orb' },
  { id: 'regal', label: 'Regal Orb' },
  { id: 'vaal', label: 'Vaal Orb' },
  { id: 'alchemy', label: 'Orb of Alchemy' },
  { id: 'annul', label: 'Orb of Annulment' },
  { id: 'mirror', label: 'Mirror of Kalandra' },
];
