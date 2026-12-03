import type { CompositeWeights, MemberStatsView, RankingMetric } from './types.js';

export interface RankingEntry {
  rank: number;
  userId: string;
  displayName: string;
  characterName: string;
  className: string;
  level: number;
  league: string;
  value: number;
  secondaryLabel: string;
  pctOfLeader: number;
  member: MemberStatsView;
}

export const DEFAULT_WEIGHTS: CompositeWeights = {
  max_gold: 20,
  maps_done: 25,
  played_total: 15,
  survival_rate: 15,
  weapon_dps: 15,
  loans_lent: 10,
};

function survivalScore(m: MemberStatsView['metrics']): number {
  if (m.mapsDone <= 0) return 0;
  // Higher is better: 100 / (1 + deathsPerMap)
  const dpm = m.deathsPerMap ?? 0;
  return Math.round((100 / (1 + dpm)) * 10) / 10;
}

function rawMetricValue(member: MemberStatsView, metric: Exclude<RankingMetric, 'composite'>): number {
  const m = member.metrics;
  switch (metric) {
    case 'max_gold':
      return m.maxGold;
    case 'maps_done':
      return m.mapsDone;
    case 'played_total':
      return m.playedSecsTotal;
    case 'best_session':
      return m.bestSessionSecs;
    case 'avg_session':
      return m.avgSessionSecs;
    case 'deaths_total':
      return m.deathsTotal;
    case 'survival_rate':
      return survivalScore(m);
    case 'weapon_dps':
      return m.weaponDps;
    case 'loans_lent':
      return m.loansLentCount;
  }
}

export function computeRanking(
  members: MemberStatsView[],
  metric: RankingMetric,
  weights: Partial<CompositeWeights> = {},
): RankingEntry[] {
  const w: CompositeWeights = { ...DEFAULT_WEIGHTS, ...weights };
  const weightSum = Math.max(
    1,
    w.max_gold + w.maps_done + w.played_total + w.survival_rate + w.weapon_dps + w.loans_lent,
  );

  // Max per axis for normalized 0..100 composite score
  const maxes = {
    max_gold: Math.max(1, ...members.map((x) => x.metrics.maxGold)),
    maps_done: Math.max(1, ...members.map((x) => x.metrics.mapsDone)),
    played_total: Math.max(1, ...members.map((x) => x.metrics.playedSecsTotal)),
    survival_rate: Math.max(1, ...members.map((x) => survivalScore(x.metrics))),
    weapon_dps: Math.max(1, ...members.map((x) => x.metrics.weaponDps)),
    loans_lent: Math.max(1, ...members.map((x) => x.metrics.loansLentCount)),
  };

  const scored = members.map((member) => {
    let value: number;
    if (metric === 'composite') {
      const m = member.metrics;
      const sum =
        (m.maxGold / maxes.max_gold) * w.max_gold +
        (m.mapsDone / maxes.maps_done) * w.maps_done +
        (m.playedSecsTotal / maxes.played_total) * w.played_total +
        (survivalScore(m) / maxes.survival_rate) * w.survival_rate +
        (m.weaponDps / maxes.weapon_dps) * w.weapon_dps +
        (m.loansLentCount / maxes.loans_lent) * w.loans_lent;
      value = Math.round((sum / weightSum) * 1000) / 10; // 0..100 scale
    } else {
      value = rawMetricValue(member, metric);
    }

    let secondaryLabel = '';
    if (metric === 'survival_rate') {
      secondaryLabel =
        member.metrics.mapsDone > 0
          ? `${member.metrics.mapDeaths} mortes / ${member.metrics.mapsDone} mapas`
          : 'Sem mapas';
    } else if (metric === 'maps_done') {
      secondaryLabel = member.metrics.avgMapSecs > 0 ? `Média ${Math.round(member.metrics.avgMapSecs)}s` : '';
    } else if (metric === 'max_gold') {
      secondaryLabel = `Atual: ${member.metrics.currentGold.toLocaleString('pt-BR')}`;
    } else if (metric === 'loans_lent') {
      secondaryLabel = `Quitados: ${member.metrics.loansPaidCount}`;
    }

    return { member, value, secondaryLabel };
  });

  scored.sort((a, b) => b.value - a.value || (b.member.character?.level ?? 0) - (a.member.character?.level ?? 0));
  const leader = Math.max(1, scored[0]?.value ?? 1);

  return scored.map((entry, idx) => ({
    rank: idx + 1,
    userId: entry.member.userId,
    displayName: entry.member.displayName,
    characterName: entry.member.character?.name ?? '—',
    className: entry.member.character?.className ?? '',
    level: entry.member.character?.level ?? 0,
    league: entry.member.character?.league ?? 'Standard',
    value: entry.value,
    secondaryLabel: entry.secondaryLabel,
    pctOfLeader: entry.value > 0 ? Math.min(100, Math.round((entry.value / leader) * 100)) : 0,
    member: entry.member,
  }));
}
