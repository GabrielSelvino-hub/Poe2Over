/**
 * What the passive tree overlay draws for one tree of the build: the nodes taken now or in the tree before (with
 * their state) and the lines between them, in tree units, relative to an origin (the class start, or the ascendancy
 * start in the ascendancy view). Only these nodes are drawn, not the whole tree (Exile-UI model): the game shows the
 * rest under the overlay. Pure (tested by scripts/test-tree-geometry.mjs).
 */
import { connector, nodeKind, nodePosition, visibleIn, type GeoTree, type NodeKind, type Point, type Segment } from './tree-geometry';
import { edgeState, stateMap, type NodeState, type TreeDiff } from './tree-diff';

export interface SceneNode {
  id: number;
  x: number;
  y: number;
  kind: NodeKind;
  state: NodeState;
}

export interface SceneEdge {
  seg: Segment;
  state: NodeState;
}

export interface Scene {
  /** Lines first (drawn under the nodes), removed ones first so new and kept lines stay on top. */
  edges: SceneEdge[];
  nodes: SceneNode[];
  /** Point the overlay pins to the player's saved place (tree units). */
  origin: Point;
}

const STATE_ORDER: Record<NodeState, number> = { removed: 0, kept: 1, added: 2 };

/**
 * @param diff nodes of the current tree against the previous one
 * @param ascendancy null = main tree; an ascendancy id = only that ascendancy's nodes
 * @param originNode class start (main view) or ascendancy start; missing = middle of the drawn nodes
 */
export function buildScene(tree: GeoTree, diff: TreeDiff, ascendancy: string | null, originNode: number | null): Scene {
  const states = stateMap(diff);
  const nodes: SceneNode[] = [];
  for (const [id, state] of states) {
    const n = tree.nodes[String(id)];
    if (!n || !visibleIn(n, ascendancy)) continue;
    const p = nodePosition(tree, n);
    if (p) nodes.push({ id, x: p.x, y: p.y, kind: nodeKind(n), state });
  }
  // The start is always marked, even when the saved tree does not list it.
  const startNode = originNode != null ? tree.nodes[String(originNode)] : undefined;
  const startPos = nodePosition(tree, startNode);
  if (startNode && startPos && !states.has(startNode.id)) {
    nodes.push({ id: startNode.id, x: startPos.x, y: startPos.y, kind: 'start', state: 'kept' });
    states.set(startNode.id, 'kept');
  }
  const drawn = new Set(nodes.map((n) => n.id));
  const edges: SceneEdge[] = [];
  for (const id of drawn) {
    const from = tree.nodes[String(id)];
    for (const c of from.connections) {
      const to = tree.nodes[String(c.id)];
      // Lines from the class start are left out, as in Exile-UI (the start is a big circle in the game).
      if (!to || !drawn.has(c.id) || from.classesStart?.length || to.classesStart?.length) continue;
      const seg = connector(tree, from, to, c.orbit);
      if (seg) edges.push({ seg, state: edgeState(states.get(id)!, states.get(c.id)!) });
    }
  }
  edges.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  nodes.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  return { edges, nodes, origin: startPos ?? middleOf(nodes) };
}

function middleOf(nodes: readonly Point[]): Point {
  if (!nodes.length) return { x: 0, y: 0 };
  const sx = nodes.reduce((s, n) => s + n.x, 0);
  const sy = nodes.reduce((s, n) => s + n.y, 0);
  return { x: sx / nodes.length, y: sy / nodes.length };
}

/**
 * Ascendancy the tree really uses: the one most of its ascendancy nodes belong to (a variant like Abyssal Lich has no
 * nodes of its own in tree.json and uses Lich's). Falls back to `fallback` (from the spec's class) without any.
 */
export function ascendancyInNodes(tree: GeoTree, ids: readonly number[], fallback: string | null): string | null {
  const count = new Map<string, number>();
  for (const id of ids) {
    const a = tree.nodes[String(id)]?.ascendancy;
    if (a) count.set(a, (count.get(a) ?? 0) + 1);
  }
  let best = fallback;
  let most = 0;
  for (const [a, n] of count) if (n > most) [best, most] = [a, n];
  return best;
}

/** Ascendancy start node of an ascendancy (the origin of the ascendancy view), or null. */
export function ascendancyStartOf(tree: GeoTree, ascendancy: string): number | null {
  for (const n of Object.values(tree.nodes)) if (n.ascendancyStart && n.ascendancy === ascendancy) return n.id;
  return null;
}
