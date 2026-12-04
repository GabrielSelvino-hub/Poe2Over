'use strict';
/**
 * Pure Node.js item evaluation, resistance cap analysis, metric normalization,
 * and non-English item detection over bridge.lua outputs.
 * Slightly over 800 lines on purpose: the verdict rules read best together in one place.
 */
const { PobError } = require('./lua-host.cjs');

const DIRECTION_EPS = 1e-9;
const AT_CAP_EPSILON = 0.05;
const RESIST_ELEMENTS = ['fire', 'cold', 'lightning', 'chaos'];
const ELEMENT_TO_POB = {
  fire: 'Fire',
  cold: 'Cold',
  lightning: 'Lightning',
  chaos: 'Chaos',
};

const POB_TO_PRODUCT = {
  Helmet: 'HELMET',
  'Body Armour': 'BODY_ARMOUR',
  Gloves: 'GLOVES',
  Boots: 'BOOTS',
  Belt: 'BELT',
  Amulet: 'AMULET',
  'Ring 1': 'RING_1',
  'Ring 2': 'RING_2',
  'Weapon 1': 'WEAPON_1',
  'Weapon 2': 'WEAPON_2',
};
const OFFHAND_TYPES = new Set(['Shield', 'Focus', 'Quiver']);
const WEAPON_TYPES = new Set([
  'Wand', 'Sceptre', 'Staff', 'Bow', 'Crossbow', 'Spear',
  'Mace', 'Sword', 'Axe', 'Dagger', 'Claw', 'Flail',
]);

// Structural markers that tell a non-English PoE2 client apart.
const STRUCTURAL_MARKERS = {
  en: {
    rarity: ['rarity'],
    item_class: ['item class'],
    requirements: ['requirements'],
    level: ['level'],
    armour: ['armour'],
    energy_shield: ['energy shield'],
    evasion: ['evasion rating', 'evasion'],
    quality: ['quality'],
    sockets: ['sockets'],
    item_level: ['item level'],
    status: ['unidentified', 'corrupted'],
  },
  'pt-BR': {
    rarity: ['raridade'],
    item_class: ['classe do item', 'classe de item'],
    requirements: ['requisitos'],
    level: ['nível'],
    armour: ['armadura'],
    energy_shield: ['escudo de energia'],
    evasion: ['evasão'],
    quality: ['qualidade'],
    sockets: ['encaixes'],
    item_level: ['nível do item'],
    status: ['não identificado', 'corrompido'],
  },
  fr: {
    rarity: ['rareté'],
    item_class: ["classe d'objet"],
    requirements: ['prérequis', 'exigences'],
    level: ['niveau'],
    armour: ['armure'],
    energy_shield: ["bouclier d'énergie"],
    evasion: ['évasion'],
    quality: ['qualité'],
    sockets: ['emplacements'],
    item_level: ["niveau d'objet"],
    status: ['non identifié', 'corrompu', 'corrompue'],
  },
  de: {
    rarity: ['seltenheit'],
    item_class: ['gegenstandsklasse'],
    requirements: ['anforderungen'],
    level: ['stufe'],
    armour: ['rüstung'],
    energy_shield: ['energieschild'],
    evasion: ['ausweichen'],
    quality: ['qualität'],
    sockets: ['fassungen'],
    item_level: ['gegenstandsstufe'],
    status: ['unidentifiziert', 'verderbt'],
  },
  es: {
    rarity: ['rareza'],
    item_class: ['clase de objeto'],
    requirements: ['requisitos'],
    level: ['nivel'],
    armour: ['armadura'],
    energy_shield: ['escudo de energía'],
    evasion: ['evasión'],
    quality: ['calidad'],
    sockets: ['engarces'],
    item_level: ['nivel de objeto'],
    status: ['sin identificar', 'corrupto'],
  },
  ru: {
    rarity: ['редкость'],
    item_class: ['класс предмета'],
    requirements: ['требования'],
    level: ['уровень'],
    armour: ['броня'],
    energy_shield: ['энергетический щит'],
    evasion: ['уклонение'],
    quality: ['качество'],
    sockets: ['гнёзда', 'гнезда'],
    item_level: ['уровень предмета'],
    status: ['неопознан', 'осквернён', 'осквернен'],
  },
  ja: {
    rarity: ['レアリティ'],
    item_class: ['アイテムクラス'],
    requirements: ['要求'],
    level: ['レベル'],
    armour: ['アーマー'],
    energy_shield: ['エネルギーシールド'],
    evasion: ['回避'],
    quality: ['クオリティ', '品質'],
    sockets: ['ソケット'],
    item_level: ['アイテムレベル'],
    status: ['未鑑定', 'コラプト'],
  },
  ko: {
    rarity: ['희귀도'],
    item_class: ['아이템 종류', '아이템 등급'],
    requirements: ['요구 사항', '요구사항'],
    level: ['레벨'],
    armour: ['방어도'],
    energy_shield: ['에너지 보호막'],
    evasion: ['회피'],
    quality: ['퀄리티'],
    sockets: ['홈'],
    item_level: ['아이템 레벨'],
    status: ['미확인', '타락'],
  },
};

function detectNonEnglishItem(rawText) {
  const text = String(rawText || '');
  const lower = text.toLowerCase();
  const hasHeaderShape = text.includes('--------') || /^[\p{L}\s]+:/mu.test(text);
  if (!hasHeaderShape || !text.trim()) return null;

  const scores = [];
  for (const [lang, cats] of Object.entries(STRUCTURAL_MARKERS)) {
    let score = 0;
    for (const terms of Object.values(cats)) {
      if (terms.some((t) => lower.includes(t))) score++;
    }
    scores.push({ lang, score });
  }
  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const second = scores[1] || { score: 0 };
  if (top && top.lang !== 'en' && top.score >= 2 && top.score - second.score >= 1) {
    return { language: top.lang, score: top.score };
  }
  return null;
}

function num(raw, field) {
  if (!raw || typeof raw !== 'object' || !(field in raw)) return null;
  const val = raw[field];
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeMetrics(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  let offensePrimary = num(r, 'CombinedDPS');
  // FullDPS and AverageDamage are not safe generic fallbacks.
  if (offensePrimary === null) offensePrimary = num(r, 'TotalDPS');

  return {
    offense: {
      primary_dps: offensePrimary,
      combined_dps: num(r, 'CombinedDPS'),
      full_dps: num(r, 'FullDPS'),
      total_dps: num(r, 'TotalDPS'),
      total_dot: num(r, 'TotalDot'),
      full_dot_dps: num(r, 'FullDotDPS'),
      speed: num(r, 'Speed'),
      hit_speed: num(r, 'HitSpeed'),
      crit_chance: num(r, 'CritChance'),
    },
    defense: {
      ehp: num(r, 'TotalEHP'),
      life: num(r, 'Life'),
      energy_shield: num(r, 'EnergyShield'),
      armour: num(r, 'Armour'),
      evasion: num(r, 'Evasion'),
      physical_max_hit: num(r, 'PhysicalMaximumHitTaken'),
      fire_max_hit: num(r, 'FireMaximumHitTaken'),
      cold_max_hit: num(r, 'ColdMaximumHitTaken'),
      lightning_max_hit: num(r, 'LightningMaximumHitTaken'),
      chaos_max_hit: num(r, 'ChaosMaximumHitTaken'),
      resists: {
        fire: num(r, 'FireResist'),
        cold: num(r, 'ColdResist'),
        lightning: num(r, 'LightningResist'),
        chaos: num(r, 'ChaosResist'),
      },
      resist_overcap: {
        fire: num(r, 'FireResistOverCap'),
        cold: num(r, 'ColdResistOverCap'),
        lightning: num(r, 'LightningResistOverCap'),
        chaos: num(r, 'ChaosResistOverCap'),
      },
      resist_cap: {
        fire: num(r, 'FireResistMax'),
        cold: num(r, 'ColdResistMax'),
        lightning: num(r, 'LightningResistMax'),
        chaos: num(r, 'ChaosResistMax'),
      },
    },
    resources: {
      mana: num(r, 'Mana'),
      mana_unreserved: num(r, 'ManaUnreserved'),
      spirit_unreserved: num(r, 'SpiritUnreserved'),
      movement_speed_mod: num(r, 'MovementSpeedMod'),
      mana_per_second_cost: num(r, 'ManaPerSecondCost'),
      mana_regen: num(r, 'ManaRegenRecovery'),
    },
  };
}

function effectiveCap(raw, element) {
  const prefix = ELEMENT_TO_POB[element];
  const explicit = num(raw, `${prefix}ResistMax`);
  if (explicit !== null && explicit > 0) return explicit;
  const resist = num(raw, `${prefix}Resist`);
  const missing = num(raw, `${prefix}Missing`) ?? num(raw, `Missing${prefix}Resist`) ?? 0;
  if (resist === null) return null;
  return resist + missing;
}

function analyzeResistance(rawCur, rawCand, element) {
  const prefix = ELEMENT_TO_POB[element];
  const cur = num(rawCur, `${prefix}Resist`);
  const cand = num(rawCand, `${prefix}Resist`);
  const capCur = effectiveCap(rawCur, element);
  const capCand = effectiveCap(rawCand, element);
  if (cur === null || cand === null || capCur === null || capCand === null) {
    return { state: 'UNKNOWN', label: '', capCur, capCand };
  }
  const overCur = num(rawCur, `${prefix}ResistOverCap`) ?? 0;
  const overCand = num(rawCand, `${prefix}ResistOverCap`) ?? 0;
  const uncappedCur = num(rawCur, `${prefix}ResistTotal`) ?? cur + overCur;
  const uncappedCand = num(rawCand, `${prefix}ResistTotal`) ?? cand + overCand;

  const wasCapped = cur >= capCur - AT_CAP_EPSILON;
  const nowCapped = cand >= capCand - AT_CAP_EPSILON;

  let state = 'BELOW_CAP_UNCHANGED';
  let label = '';
  if (wasCapped && !nowCapped) {
    state = 'CAP_LOST';
    label = `Cap lost (${Math.round(cand)}% / ${Math.round(capCand)}%)`;
  } else if (!wasCapped && nowCapped) {
    state = 'CAP_REACHED';
    label = `Cap reached (${Math.round(capCand)}%)`;
  } else if (wasCapped && nowCapped) {
    state = uncappedCand < uncappedCur - AT_CAP_EPSILON ? 'OVER_CAP_REDUCED_BUT_STILL_CAPPED' : 'CAPPED_STAYS_CAPPED';
    label = `${Math.round(cand)}% (${overCand > 0 ? `+${Math.round(overCand)}% over` : 'capped'})`;
  } else if (cand > cur + AT_CAP_EPSILON) {
    state = 'BELOW_CAP_IMPROVED';
    label = `${Math.round(cur)}% → ${Math.round(cand)}%`;
  } else if (cand < cur - AT_CAP_EPSILON) {
    state = 'BELOW_CAP_WORSENED';
    label = `Deficit worsened (${Math.round(cand)}% / ${Math.round(capCand)}%)`;
  }
  return { state, label, cur, cand, overCur, overCand, capCur, capCand };
}

function fmtCompact(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (abs >= 100) return Math.round(n).toLocaleString('en-US');
  if (abs >= 10) return Number(n.toFixed(1)).toString();
  return Number(n.toFixed(2)).toString();
}

function fmtSigned(v, suffix = '') {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) < DIRECTION_EPS) return `0${suffix}`;
  const sign = n > 0 ? '+' : '-';
  return `${sign}${fmtCompact(Math.abs(n))}${suffix}`;
}

function fmtPct(pct) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '';
  if (Math.abs(pct) < 0.05) return '0.0%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function isJewelSocketSlot(pobSlot) {
  return typeof pobSlot === 'string' && pobSlot.startsWith('Jewel ') && /^\d+$/.test(pobSlot.slice(6));
}

function mapProductSlot(pobSlot, itemType) {
  if (isJewelSocketSlot(pobSlot)) return pobSlot;
  if (pobSlot === 'Weapon 2' && OFFHAND_TYPES.has(itemType)) return 'OFFHAND_1';
  return POB_TO_PRODUCT[pobSlot] || pobSlot;
}

function worstMaxHit(raw) {
  const vals = [
    num(raw, 'PhysicalMaximumHitTaken'),
    num(raw, 'FireMaximumHitTaken'),
    num(raw, 'ColdMaximumHitTaken'),
    num(raw, 'LightningMaximumHitTaken'),
    num(raw, 'ChaosMaximumHitTaken'),
  ].filter((v) => v !== null && v > 0);
  return vals.length ? Math.min(...vals) : null;
}

function primaryOffense(raw) {
  return num(raw, 'CombinedDPS') ?? num(raw, 'TotalDPS');
}

function makeDeltaRow({ key, label, cur, cand, isPercentPoint = false, importance = 'medium', capState = null, capLabel = '' }) {
  if (cur === null || cand === null) return null;
  const absDelta = cand - cur;
  const relPct = !isPercentPoint && Math.abs(cur) > DIRECTION_EPS ? (absDelta / cur) * 100 : null;
  let direction = 'neutral';
  if (Math.abs(absDelta) >= DIRECTION_EPS) direction = absDelta > 0 ? 'positive' : 'negative';

  let deltaText;
  if (isPercentPoint) {
    deltaText = fmtSigned(absDelta, '%');
  } else if (relPct !== null && Math.abs(absDelta) >= DIRECTION_EPS) {
    deltaText = `${fmtPct(relPct)} (${fmtSigned(absDelta)})`;
  } else {
    deltaText = fmtSigned(absDelta);
  }

  return {
    key,
    label,
    absolute_delta: absDelta,
    percent_delta: relPct,
    delta_text: deltaText,
    cur,
    cand,
    range_text: `${fmtCompact(cur)}${isPercentPoint ? '%' : ''} → ${fmtCompact(cand)}${isPercentPoint ? '%' : ''}`,
    direction,
    importance,
    cap_state: capState,
    cap_label: capLabel || undefined,
    warning: capState === 'CAP_LOST' || capState === 'BELOW_CAP_WORSENED',
  };
}

// Verdict rules: damage and defence apart, resistance cap, best slot.
const VERDICT_THRESHOLDS = {
  offense: 1.0,
  defense: 1.0,
  sidegrade: 0.25,
  strongOffense: 8.0,
  strongDefense: 8.0,
  majorDefenseLoss: 6.0,
};
const VERDICT_ORDER = {
  STRONG_UPGRADE: 0,
  CLEAR_UPGRADE: 1,
  OFFENSE_UPGRADE: 2,
  DEFENSE_UPGRADE: 3,
  SIDEGRADE: 4,
  NO_CHANGE: 5,
  TRADEOFF: 6,
  UNRESOLVED: 7,
  DOWNGRADE: 8,
  STRONG_DOWNGRADE: 9,
};
const VERDICT_LABELS = {
  STRONG_UPGRADE: 'Strong upgrade',
  CLEAR_UPGRADE: 'Clear upgrade',
  OFFENSE_UPGRADE: 'Offense upgrade',
  DEFENSE_UPGRADE: 'Defense upgrade',
  SIDEGRADE: 'Sidegrade',
  NO_CHANGE: 'No change',
  TRADEOFF: 'Tradeoff',
  UNRESOLVED: 'Unresolved',
  DOWNGRADE: 'Downgrade',
  STRONG_DOWNGRADE: 'Strong downgrade',
};

function deltaOf(cur, cand) {
  if (cur === null || cand === null) return { abs: 0, pct: null };
  const abs = cand - cur;
  return { abs, pct: Math.abs(cur) > DIRECTION_EPS ? (abs / cur) * 100 : null };
}

function materialUp({ abs, pct }, threshold) {
  if (abs <= 0) return false;
  return pct === null || pct >= threshold;
}

function materialDown({ abs, pct }, threshold) {
  if (abs >= 0) return false;
  return pct === null || pct <= -threshold;
}

function pickVerdict({ offense, ehp, life, es, codes }) {
  const t = VERDICT_THRESHOLDS;
  const offenseUp = materialUp(offense, t.offense);
  const offenseDown = materialDown(offense, t.offense);
  const offenseStrongUp = materialUp(offense, t.strongOffense);
  const offenseStrongDown = materialDown(offense, t.strongOffense);
  const defenseUp = (ehp.abs > 0 || life.abs > 0 || es.abs > 0) && (ehp.pct === null || ehp.pct >= t.defense || ehp.abs > 0);
  const defenseDown = (ehp.abs < 0 || life.abs < 0 || es.abs < 0) && (ehp.pct === null || ehp.pct <= -t.defense || ehp.abs < 0);
  const defenseStrongUp = materialUp(ehp, t.strongDefense);
  const defenseStrongDown = materialDown(ehp, t.strongDefense) || (ehp.pct !== null && ehp.pct <= -t.majorDefenseLoss);
  const capLost = codes.has('RES_CAP_LOST');
  const deficitWorsened = codes.has('RES_DEFICIT_WORSENED');

  const allSmall = [offense.abs, ehp.abs, life.abs, es.abs].every((v) => Math.abs(v) <= t.sidegrade);
  if (allSmall && !capLost && !deficitWorsened) {
    return offense.abs === 0 && ehp.abs === 0 && life.abs === 0 && es.abs === 0 ? 'NO_CHANGE' : 'SIDEGRADE';
  }
  if (capLost) {
    if (offenseUp && !defenseStrongDown) return 'TRADEOFF';
    if (defenseDown || !offenseUp) return offenseStrongDown ? 'STRONG_DOWNGRADE' : 'DOWNGRADE';
    return 'TRADEOFF';
  }

  let verdict = 'UNRESOLVED';
  if (offenseStrongUp && defenseStrongUp) verdict = 'STRONG_UPGRADE';
  else if (offenseUp && defenseUp) verdict = 'CLEAR_UPGRADE';
  else if (offenseUp && !defenseDown) verdict = 'OFFENSE_UPGRADE';
  else if (defenseUp && !offenseDown) verdict = 'DEFENSE_UPGRADE';
  else if (offenseStrongDown && defenseStrongDown) verdict = 'STRONG_DOWNGRADE';
  else if (offenseDown && defenseDown) verdict = 'DOWNGRADE';
  else if ((offenseUp && defenseDown) || (offenseDown && defenseUp)) verdict = 'TRADEOFF';
  else if (offenseUp) verdict = 'OFFENSE_UPGRADE';
  else if (defenseUp) verdict = 'DEFENSE_UPGRADE';
  else if (offenseDown || defenseDown) verdict = 'DOWNGRADE';

  if (deficitWorsened && ['STRONG_UPGRADE', 'CLEAR_UPGRADE', 'DEFENSE_UPGRADE', 'OFFENSE_UPGRADE'].includes(verdict)) {
    verdict = 'TRADEOFF';
  }
  return verdict;
}

function classifyVerdict(input) {
  const verdict = pickVerdict(input);
  return { verdict, verdictLabel: VERDICT_LABELS[verdict] };
}

// Lower is better: guardrails first, then the verdict, then the raw gain.
function guardrailPenalty(warnings) {
  const codes = new Set(warnings.map((w) => w.code));
  let penalty = 0;
  if (codes.has('RES_CAP_LOST')) penalty += 1000;
  if (codes.has('RESOURCE_FAILURE')) penalty += 500;
  if (codes.has('RES_DEFICIT_WORSENED')) penalty += 200;
  return penalty;
}

function compareRankKeys(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

function evaluateSlotEntry({ parsedItem, pobSlot, productSlot, displayLabel, baselineRaw, candidateRaw, slotItem, buildInfo, context }) {
  const rows = [];
  const warnings = [];
  const whyReasons = [];
  const tradeoffLines = [];

  const curDps = primaryOffense(baselineRaw);
  const candDps = primaryOffense(candidateRaw);
  const dpsRow = makeDeltaRow({ key: 'primary_offense', label: 'Damage (DPS)', cur: curDps, cand: candDps, importance: 'critical' });
  if (dpsRow && (Math.abs(dpsRow.absolute_delta) > DIRECTION_EPS || curDps)) {
    rows.push(dpsRow);
  }

  const curEhp = num(baselineRaw, 'TotalEHP');
  const candEhp = num(candidateRaw, 'TotalEHP');
  const ehpRow = makeDeltaRow({ key: 'ehp', label: 'Effective HP', cur: curEhp, cand: candEhp, importance: 'high' });
  if (ehpRow && (Math.abs(ehpRow.absolute_delta) > DIRECTION_EPS || curEhp)) {
    rows.push(ehpRow);
  }

  const maxHitRow = makeDeltaRow({
    key: 'worst_max_hit',
    label: 'Max Hit',
    cur: worstMaxHit(baselineRaw),
    cand: worstMaxHit(candidateRaw),
    importance: 'high',
  });
  if (maxHitRow && Math.abs(maxHitRow.absolute_delta) >= 1) rows.push(maxHitRow);

  const simpleSpecs = [
    ['life', 'Life', 'Life', false, 'medium'],
    ['energy_shield', 'Energy Shield', 'EnergyShield', false, 'medium'],
    ['spirit', 'Unreserved Spirit', 'SpiritUnreserved', false, 'high'],
    ['mana', 'Mana', 'Mana', false, 'low'],
    ['armour', 'Armour', 'Armour', false, 'low'],
    ['evasion', 'Evasion', 'Evasion', false, 'low'],
    ['movement_speed', 'Move Speed', 'MovementSpeedMod', true, 'medium'],
  ];
  for (const [key, label, field, isPct, importance] of simpleSpecs) {
    const curVal = num(baselineRaw, field);
    const candVal = num(candidateRaw, field);
    const r = makeDeltaRow({ key, label, cur: curVal, cand: candVal, isPercentPoint: isPct, importance });
    if (r && Math.abs(r.absolute_delta) >= (isPct ? 0.5 : 1)) rows.push(r);
  }

  for (const elem of RESIST_ELEMENTS) {
    const label = `${ELEMENT_TO_POB[elem]} Res`;
    const cap = analyzeResistance(baselineRaw, candidateRaw, elem);
    const r = makeDeltaRow({
      key: `${elem}_res`,
      label,
      cur: cap.cur ?? null,
      cand: cap.cand ?? null,
      isPercentPoint: true,
      importance: elem === 'chaos' ? 'medium' : 'high',
      capState: cap.state,
      capLabel: cap.label,
    });
    if (r && (Math.abs(r.absolute_delta) >= 0.5 || cap.state === 'CAP_LOST' || cap.state === 'CAP_REACHED')) {
      rows.push(r);
    }
    if (cap.state === 'CAP_LOST') {
      warnings.push({
        severity: 'critical',
        code: 'RES_CAP_LOST',
        metric: `${elem}_res`,
        values: { cur: cap.cur, cand: cap.cand, cap: cap.capCand },
        text: `${label} drops below cap (${Math.round(cap.cand)}% / ${Math.round(cap.capCand)}%)`,
      });
      tradeoffLines.push({ text: `${label} cap lost (${Math.round(cap.cur)}% → ${Math.round(cap.cand)}%)` });
    } else if (cap.state === 'BELOW_CAP_WORSENED') {
      warnings.push({
        severity: 'high',
        code: 'RES_DEFICIT_WORSENED',
        metric: `${elem}_res`,
        values: { cur: cap.cur, cand: cap.cand, cap: cap.capCand },
        text: `${label} further below cap (${Math.round(cap.cur)}% → ${Math.round(cap.cand)}%)`,
      });
      tradeoffLines.push({ text: `${label} drops (${Math.round(cap.cur)}% → ${Math.round(cap.cand)}%)` });
    } else if (cap.state === 'CAP_REACHED') {
      whyReasons.push({ explanation: `${label} reaches cap (${Math.round(cap.capCand)}%)`, severity: 'positive', code: 'RES_CAP_REACHED' });
    } else if (cap.state === 'BELOW_CAP_IMPROVED') {
      whyReasons.push({ explanation: `${label} improves (${Math.round(cap.cur)}% → ${Math.round(cap.cand)}%)`, severity: 'positive', code: 'RES_DEFICIT_IMPROVED' });
    }
  }

  const candSpirit = num(candidateRaw, 'SpiritUnreserved');
  const curSpirit = num(baselineRaw, 'SpiritUnreserved');
  if (candSpirit !== null && candSpirit < 0 && (curSpirit === null || curSpirit >= 0)) {
    warnings.push({ severity: 'critical', code: 'RESOURCE_FAILURE', metric: 'spirit', values: { cand: candSpirit }, text: `Unreserved Spirit drops negative (${Math.round(candSpirit)})` });
    tradeoffLines.push({ text: `Negative unreserved Spirit (${Math.round(candSpirit)})` });
  }

  const dpsPct = dpsRow?.percent_delta ?? 0;
  const ehpPct = ehpRow?.percent_delta ?? 0;

  if (dpsRow && Math.abs(dpsPct) >= 0.5) {
    const txt = `DPS ${fmtPct(dpsPct)} (${fmtSigned(dpsRow.absolute_delta)})`;
    if (dpsPct > 0) whyReasons.push({ explanation: txt, severity: dpsPct >= 5 ? 'high' : 'positive', code: 'DAMAGE_UP' });
    else tradeoffLines.push({ text: txt });
  }
  if (ehpRow && Math.abs(ehpPct) >= 0.5) {
    const txt = `EHP ${fmtPct(ehpPct)} (${fmtSigned(ehpRow.absolute_delta)})`;
    if (ehpPct > 0) whyReasons.push({ explanation: txt, severity: ehpPct >= 5 ? 'high' : 'positive', code: 'DEFENSE_UP' });
    else tradeoffLines.push({ text: txt });
  }

  const { verdict, verdictLabel } = classifyVerdict({
    offense: deltaOf(curDps, candDps),
    ehp: deltaOf(curEhp, candEhp),
    life: deltaOf(num(baselineRaw, 'Life'), num(candidateRaw, 'Life')),
    es: deltaOf(num(baselineRaw, 'EnergyShield'), num(candidateRaw, 'EnergyShield')),
    codes: new Set(warnings.map((w) => w.code).filter(Boolean)),
  });

  const parts = [];
  if (dpsRow && Math.abs(dpsPct) >= 0.1) parts.push(`DPS ${fmtPct(dpsPct)}`);
  if (ehpRow && Math.abs(ehpPct) >= 0.1) parts.push(`EHP ${fmtPct(ehpPct)}`);
  if (warnings.length) parts.push(warnings[0].text);

  const equippedTitle = slotItem?.title || slotItem?.name || '';
  const presentation = {
    item_name: parsedItem?.name && parsedItem.name !== '?' ? parsedItem.name : parsedItem?.base_name || 'Item',
    base_type: parsedItem?.base_name || '',
    rarity: parsedItem?.rarity || 'RARE',
    baseline_line: equippedTitle || 'Empty slot',
    baseline_meta: `${displayLabel} · ${context}`,
    compared_against: {
      title: equippedTitle,
      name: equippedTitle,
      base_type: slotItem?.base_name || '',
      slot: pobSlot,
      item_set: String(buildInfo?.active_item_set_id || ''),
      loadout: String(buildInfo?.active_loadout || ''),
    },
    rows,
    compact_notes: [],
    warnings,
    warning_groups: [],
    verdict,
    verdict_label: verdictLabel,
    verdict_explanation: parts.join(' · '),
    why_reasons: whyReasons,
    why_not_upgrade: [],
    tradeoff_lines: tradeoffLines,
    build_fixes: [],
    confidence: 'HIGH',
    confidence_reasons: [],
  };

  return {
    pob_slot: pobSlot,
    product_slot: productSlot,
    label: displayLabel,
    is_recommended: false,
    presentation,
    _rankKey: [
      guardrailPenalty(warnings),
      VERDICT_ORDER[verdict] ?? 99,
      -((dpsRow?.absolute_delta ?? 0) + (ehpRow?.absolute_delta ?? 0) * 0.001),
    ],
  };
}

class ItemEvaluationCache {
  constructor() {
    this._map = new Map();
  }

  invalidate() {
    this._map.clear();
  }

  get(key) {
    return this._map.get(key) ?? null;
  }

  set(key, val) {
    if (this._map.size >= 64) {
      this._map.delete(this._map.keys().next().value);
    }
    this._map.set(key, val);
  }
}

function evaluateItem(host, buildMeta, params = {}, cache = null) {
  const started = Date.now();
  const itemRaw = String(params.item_raw || '');
  if (!itemRaw.trim()) {
    throw new PobError('ITEM_PARSE_FAILED', 'No item text provided for comparison.');
  }

  const cacheKey = cache ? `${buildMeta.identityKey}|${params.context || buildMeta.context}|${itemRaw}` : '';
  if (cache && cacheKey) {
    const hit = cache.get(cacheKey);
    if (hit) return hit;
  }

  let parsed;
  const tParse0 = Date.now();
  try {
    parsed = host.dispatchBridge('parse_item', { item_raw: itemRaw });
  } catch (err) {
    const langHit = detectNonEnglishItem(itemRaw);
    if (langHit) {
      throw new PobError(
        'UNSUPPORTED_GAME_LANGUAGE',
        'Copied item is not in English. Switch the game client language or enable automatic item translation.',
        { language: langHit.language, originalError: err?.message || String(err) },
      );
    }
    throw err;
  }
  const parseMs = Date.now() - tParse0;

  let compatibleSlots = Array.isArray(parsed?.compatible_slots) ? parsed.compatible_slots.slice() : [];
  if (!compatibleSlots.length) {
    const resolved = host.dispatchBridge('resolve_compatible_slots', { item_raw: itemRaw });
    compatibleSlots = Array.isArray(resolved?.compatible_slots) ? resolved.compatible_slots.slice() : [];
  }
  if (!compatibleSlots.length) {
    const langHit = detectNonEnglishItem(itemRaw);
    if (langHit) {
      throw new PobError('UNSUPPORTED_GAME_LANGUAGE', 'Copied item is not in English.', { language: langHit.language });
    }
    throw new PobError(
      'ITEM_UNSUPPORTED',
      `No compatible PoB2 equipment or jewel slot found for '${parsed?.display_name || parsed?.category || 'item'}'.`,
      { category: parsed?.category || '', item: parsed?.item || null },
    );
  }

  const evalRes = host.dispatchBridge('evaluate_item_slots', {
    slots: compatibleSlots,
    item_raw: itemRaw,
    context: params.context || buildMeta.context || 'MAP',
  });

  const baselineRaw = evalRes?.baseline?.metrics || {};
  const itemSummary = parsed?.item || {};
  const itemType = String(itemSummary.type || parsed?.category || '');
  const jewelSockets = [];
  const slots = [];

  for (const rawEntry of evalRes?.slots || []) {
    const pobSlot = String(rawEntry.slot || '');
    let label = pobSlot;
    if (isJewelSocketSlot(pobSlot)) {
      if (!jewelSockets.includes(pobSlot)) jewelSockets.push(pobSlot);
      label = `Socket ${jewelSockets.indexOf(pobSlot) + 1}`;
    }
    const productSlot = mapProductSlot(pobSlot, itemType);

    if (rawEntry.error || !rawEntry.candidate) {
      const errMsg = rawEntry.error?.message || 'Could not evaluate item in this slot.';
      slots.push({
        pob_slot: pobSlot,
        product_slot: productSlot,
        label,
        is_recommended: false,
        presentation: {
          item_name: itemSummary.name && itemSummary.name !== '?' ? itemSummary.name : itemSummary.base_name || 'Item',
          base_type: itemSummary.base_name || '',
          rarity: itemSummary.rarity || 'RARE',
          baseline_line: rawEntry.slot_item?.title || '',
          baseline_meta: `${label} · ${params.context || buildMeta.context || 'MAP'}`,
          rows: [],
          compact_notes: [errMsg],
          warnings: [],
          verdict: 'NOT_EVALUATED',
          verdict_label: "Couldn't evaluate",
          verdict_explanation: errMsg,
          why_reasons: [],
          tradeoff_lines: [],
        },
        _rankKey: [Infinity],
      });
      continue;
    }

    slots.push(
      evaluateSlotEntry({
        parsedItem: itemSummary,
        pobSlot,
        productSlot,
        displayLabel: label,
        baselineRaw,
        candidateRaw: rawEntry.candidate.metrics || {},
        slotItem: rawEntry.slot_item || {},
        buildInfo: buildMeta.buildInfo || {},
        context: params.context || buildMeta.context || 'MAP',
      }),
    );
  }

  let bestIdx = 0;
  for (let i = 1; i < slots.length; i++) {
    if (compareRankKeys(slots[i]._rankKey, slots[bestIdx]._rankKey) < 0) bestIdx = i;
  }
  if (slots[bestIdx]) slots[bestIdx].is_recommended = true;

  const cleanSlots = slots.map(({ _rankKey, ...rest }) => rest);
  const recommended = cleanSlots[bestIdx] || cleanSlots[0];
  const output = {
    presentation: recommended?.presentation || {},
    recommended_slot: recommended?.pob_slot || '',
    slots: cleanSlots,
    timings: {
      total_ms: Date.now() - started,
      parse_ms: parseMs,
    },
    build: {
      path: buildMeta.buildPath || '',
      context: params.context || buildMeta.context || 'MAP',
      item_set: buildMeta.itemSet || '',
      tree_set: buildMeta.treeSet || '',
      reloaded: !!buildMeta.reloaded,
    },
  };

  if (cache && cacheKey) cache.set(cacheKey, output);
  return output;
}

module.exports = {
  normalizeMetrics,
  evaluateItem,
  ItemEvaluationCache,
};
