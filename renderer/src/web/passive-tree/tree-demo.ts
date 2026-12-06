/**
 * Browser test only (#/tree?demo=1, never in the app): a small made-up tree and three sample trees grown from the
 * class start, so the drawing can be checked without the game, PoB2 or a build. `&src=` loads a tree in the app's
 * format (Pob2Tree) from the dev server instead (same origin only).
 */
import type { Pob2Tree, Pob2TreeNode, PobTreeSpec } from '../background/bridge';

const DEMO_CLASS = 2;
const RING = 24;

function node(id: number, group: number, orbit: number, orbitIndex: number, extra: Partial<Pob2TreeNode> = {}): Pob2TreeNode {
  return { id, group, orbit, orbitIndex, connections: [], name: '', ...extra };
}

function link(nodes: Record<string, Pob2TreeNode>, a: number, b: number, orbit = 0): void {
  nodes[a].connections = [...nodes[a].connections, { id: b, orbit }];
}

/** Made-up tree with every kind of connector: arcs on an orbit, lines between groups, an orbit arc between groups. */
export function demoTree(): Pob2Tree {
  const groups: Record<string, { x: number; y: number }> = { 1: { x: 0, y: 0 } };
  const nodes: Record<string, Pob2TreeNode> = { 1: node(1, 1, 0, 0, { classesStart: ['Ranger'] }) };
  // Ring around the start: 24 slots on orbit 2, linked one after the other (arcs).
  for (let i = 0; i < RING; i++) nodes[10 + i] = node(10 + i, 1, 2, i);
  for (let i = 0; i < RING - 1; i++) link(nodes, 10 + i, 11 + i);
  for (const i of [0, 6, 12, 18]) link(nodes, 1, 10 + i);
  // Six groups around it, each a half ring on orbit 1 with a notable in the middle, joined to the big ring by a line.
  for (let g = 0; g < 6; g++) {
    const gid = 2 + g;
    const a = ((30 + 60 * g) * Math.PI) / 180;
    groups[gid] = { x: Math.sin(a) * 1400, y: -Math.cos(a) * 1400 };
    const base = 100 + g * 10;
    for (let k = 0; k < 6; k++) nodes[base + k] = node(base + k, gid, 1, (k * 2 + (g * 2 + 6)) % 12);
    for (let k = 0; k < 5; k++) link(nodes, base + k, base + k + 1);
    nodes[base + 9] = node(base + 9, gid, 0, 0, { notable: true, name: 'Notable' });
    link(nodes, base + 2, base + 9);
    link(nodes, 10 + ((g * 4 + 2) % RING), base);
  }
  // A keystone reached by an arc of orbit 3 from the first group.
  groups[20] = { x: 1200, y: -2600 };
  nodes[200] = node(200, 20, 0, 0, { keystone: true, name: 'Keystone' });
  link(nodes, 105, 200, 3);
  // Ascendancy far away, as in tree.json.
  groups[30] = { x: 6000, y: -6000 };
  nodes[300] = node(300, 30, 0, 0, { ascendancy: 'Pathfinder', ascendancyStart: true });
  for (let k = 0; k < 8; k++) nodes[301 + k] = node(301 + k, 30, 2, k * 3, { ascendancy: 'Pathfinder', notable: k % 3 === 2 });
  link(nodes, 300, 301);
  for (let k = 0; k < 7; k++) link(nodes, 301 + k, 302 + k);
  return {
    version: 'demo',
    versions: ['demo'],
    bounds: { minX: -3000, minY: -7000, maxX: 7000, maxY: 3000 },
    constants: { orbitRadii: [0, 82, 162, 335, 493], skillsPerOrbit: [1, 12, 24, 24, 72] },
    classes: [{ id: DEMO_CLASS, name: 'Ranger', startNode: 1, ascendancies: [{ id: 'Pathfinder', name: 'Pathfinder' }] }],
    groups,
    nodes,
  };
}

/** Nodes in the order a walk from `start` reaches them (both directions of every connection). */
function walk(tree: Pob2Tree, start: number, keep: (n: Pob2TreeNode) => boolean): number[] {
  const next = new Map<number, number[]>();
  const add = (a: number, b: number) => next.set(a, [...(next.get(a) ?? []), b]);
  for (const n of Object.values(tree.nodes)) for (const c of n.connections) if (tree.nodes[c.id]) (add(n.id, c.id), add(c.id, n.id));
  const seen = new Set([start]);
  const order = [start];
  for (let i = 0; i < order.length; i++) {
    for (const id of next.get(order[i]) ?? []) {
      if (seen.has(id) || !keep(tree.nodes[id])) continue;
      seen.add(id);
      order.push(id);
    }
  }
  return order;
}

/** Three trees like a leveling build: 25 points, then 40 with 3 taken back, then 60 (plus a few ascendancy points). */
export function demoSpecs(tree: Pob2Tree, classId = DEMO_CLASS): PobTreeSpec[] {
  const cls = tree.classes.find((c) => c.id === classId) ?? tree.classes[0];
  const start = cls?.startNode;
  if (start == null) return [];
  const main = walk(tree, start, (n) => !n.ascendancy && !n.onlyImage);
  const ascIndex = Math.max(0, cls.ascendancies.findIndex((a) => Object.values(tree.nodes).some((n) => n.ascendancy === a.id && n.ascendancyStart)));
  const ascId = cls.ascendancies[ascIndex]?.id;
  const ascStart = Object.values(tree.nodes).find((n) => n.ascendancyStart && n.ascendancy === ascId)?.id;
  const asc = ascStart != null ? walk(tree, ascStart, (n) => n.ascendancy === ascId) : [];
  const spec = (id: number, title: string, nodes: number[], active = false): PobTreeSpec => ({
    id,
    title,
    active,
    treeVersion: tree.version,
    classId: cls.id,
    ascendClassId: ascIndex + 1,
    nodes,
  });
  const second = main.slice(0, 40).filter((_, i) => i < 20 || i > 22);
  return [
    spec(1, 'Act 1', [...main.slice(0, 25), ...asc.slice(0, 3)]),
    spec(2, 'Act 3', [...second, ...asc.slice(0, 5)], true),
    spec(3, '', [...main.slice(0, 60), ...asc.slice(0, 8)]),
  ];
}

/**
 * Test tree from the dev server itself (the page only connects to its own origin), e.g. `&src=/tree-test.json` with
 * a file written by pob2-data's treeJson() into renderer/public for the test and deleted right after (never committed).
 */
export async function fetchDemoTree(src: string): Promise<Pob2Tree | null> {
  let url: URL;
  try {
    url = new URL(src, location.origin);
  } catch {
    return null;
  }
  if (url.origin !== location.origin) return null;
  try {
    const r = await fetch(url);
    const j = r.ok ? ((await r.json()) as Pob2Tree) : null;
    return j && j.nodes && j.groups && j.constants ? j : null;
  } catch {
    return null;
  }
}
