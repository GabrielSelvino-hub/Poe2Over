'use strict';
/**
 * Reads the gem setups and passive trees of a Path of Building 2 build file (XML), for the gems and passive tree
 * overlays. Pure: no Electron, no file access, no other app module. Follows what PoB2 itself reads
 * (Classes/SkillsTab.lua LoadSkill, Classes/PassiveSpec.lua Load):
 *   <Skills activeSkillSet="1"><SkillSet id="1" title="..."><Skill enabled label slot><Gem nameSpec gemId skillId level quality enabled/>
 *   <Tree activeSpec="1"><Spec title treeVersion classId ascendClassId nodes="1,2,3">
 * Builds saved before skill sets existed keep their <Skill> straight under <Skills>: they become set 1.
 */

function decodeXml(val) {
  return String(val || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

/** Attributes of one tag ("a="1" b='x'") as a plain object, decoded. */
function attrsOf(text) {
  const out = {};
  for (const m of String(text || '').matchAll(/([A-Za-z_][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = decodeXml(m[2] ?? m[3] ?? '');
  return out;
}

/** Inside of the first <tag ...>...</tag> (or '' for a self-closed or missing tag) and its attributes. */
function block(xml, tag) {
  const re = new RegExp(`<${tag}\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/${tag}>)`);
  const m = re.exec(String(xml || ''));
  return m ? { attrs: attrsOf(m[1]), body: m[3] || '' } : null;
}

/** Every <tag ...>...</tag> or <tag .../> at any depth, in order. */
function blocks(xml, tag) {
  const re = new RegExp(`<${tag}\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/${tag}>)`, 'g');
  return [...String(xml || '').matchAll(re)].map((m) => ({ attrs: attrsOf(m[1]), body: m[3] || '' }));
}

function numberOr(v, fallback) {
  const n = Number(v);
  return v !== undefined && v !== '' && v !== 'nil' && Number.isFinite(n) ? n : fallback;
}

function parseGem(attrs) {
  const gemId = attrs.gemId || '';
  const skillId = attrs.skillId || '';
  return {
    name: attrs.nameSpec || '',
    support: /SupportGem/i.test(gemId) || /^Support/.test(skillId),
    enabled: attrs.enabled === undefined ? true : attrs.enabled === 'true',
    level: numberOr(attrs.level, null),
    quality: numberOr(attrs.quality, 0),
    gemId,
  };
}

function parseGroup(skill) {
  const a = skill.attrs;
  return {
    label: a.label || '',
    enabled: a.enabled === 'true' || a.active === 'true',
    slot: a.slot || '',
    // Skills granted by an item or a passive (not socketed by the player) have a source.
    source: a.source || '',
    gems: [...skill.body.matchAll(/<Gem\b([^>]*?)\/?>/g)].map((m) => parseGem(attrsOf(m[1]))),
  };
}

/**
 * Gem setups of the build.
 * @param {string} xml PoB2 build XML
 * @returns {{ id: number, title: string, active: boolean, groups: { label: string, enabled: boolean, slot: string, source: string, gems: { name: string, support: boolean, enabled: boolean, level: number | null, quality: number, gemId: string }[] }[] }[]}
 */
function parseSkillSets(xml) {
  const skills = block(xml, 'Skills');
  if (!skills) return [];
  const activeId = numberOr(skills.attrs.activeSkillSet, 1);
  const sets = blocks(skills.body, 'SkillSet');
  const raw = sets.length ? sets.map((s, i) => ({ id: numberOr(s.attrs.id, i + 1), title: s.attrs.title || '', body: s.body })) : [{ id: 1, title: '', body: skills.body }];
  return raw.map((s) => ({
    id: s.id,
    title: s.title,
    active: s.id === activeId,
    groups: blocks(s.body, 'Skill').map(parseGroup),
  }));
}

/**
 * Passive trees of the build.
 * @param {string} xml PoB2 build XML
 * @returns {{ id: number, title: string, active: boolean, treeVersion: string, classId: number, ascendClassId: number, nodes: number[] }[]}
 */
function parseTreeSpecs(xml) {
  const tree = block(xml, 'Tree');
  if (!tree) return [];
  const activeId = numberOr(tree.attrs.activeSpec, 1);
  return blocks(tree.body, 'Spec').map((s, i) => {
    const a = s.attrs;
    const nodes = String(a.nodes || '')
      .split(',')
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    return {
      id: i + 1,
      title: a.title || '',
      active: i + 1 === activeId,
      treeVersion: a.treeVersion || '',
      classId: numberOr(a.classId, 0),
      ascendClassId: numberOr(a.ascendClassId, 0),
      nodes,
    };
  });
}

/** Header of the build (<Build className ascendClassName level targetVersion>). */
function parseBuildMeta(xml) {
  const b = block(xml, 'Build');
  const a = b ? b.attrs : {};
  return { className: a.className || '', ascendClassName: a.ascendClassName || '', level: numberOr(a.level, 0), targetVersion: a.targetVersion || '' };
}

/** True when the text is a PoB build file (PoE2 or the older root name). */
function isPobXml(xml) {
  return /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<PathOfBuilding2?\b/.test(String(xml || ''));
}

/** Everything the gems and passive tree overlays need from one build. */
function parseBuildData(xml) {
  return { meta: parseBuildMeta(xml), skillSets: parseSkillSets(xml), treeSpecs: parseTreeSpecs(xml) };
}

Object.assign(exports, { parseSkillSets, parseTreeSpecs, parseBuildMeta, parseBuildData, isPobXml });
