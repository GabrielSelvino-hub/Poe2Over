/**
 * What changed between two passive trees of a build (Exile-UI model): green = taken in this tree and not in the one
 * before, white = kept, red = in the tree before and not in this one. The first tree has no "before": all of it is new.
 * Pure functions (tested by scripts/test-tree-geometry.mjs).
 */

export type NodeState = 'added' | 'kept' | 'removed';

export interface TreeDiff {
  added: number[];
  kept: number[];
  removed: number[];
}

/** Node sets of the current tree against the previous one (null = no previous tree). Ids keep the current tree's order. */
export function diffSpecs(current: readonly number[], previous: readonly number[] | null): TreeDiff {
  const cur = new Set(current);
  const prev = new Set(previous ?? []);
  const added: number[] = [];
  const kept: number[] = [];
  for (const id of cur) (prev.has(id) ? kept : added).push(id);
  const removed = [...prev].filter((id) => !cur.has(id));
  return { added, kept, removed };
}

/** State of every node in either tree. */
export function stateMap(diff: TreeDiff): Map<number, NodeState> {
  const m = new Map<number, NodeState>();
  for (const id of diff.kept) m.set(id, 'kept');
  for (const id of diff.added) m.set(id, 'added');
  for (const id of diff.removed) m.set(id, 'removed');
  return m;
}

/**
 * A line between two drawn nodes: kept when both ends were already taken, new when both are taken now and one of
 * them is new, removed when one end is no longer taken.
 */
export function edgeState(a: NodeState, b: NodeState): NodeState {
  if (a === 'removed' || b === 'removed') return 'removed';
  return a === 'kept' && b === 'kept' ? 'kept' : 'added';
}

/** Tree specs as the overlay uses them (PobTreeSpec has more fields). */
export interface SpecLike {
  title: string;
  active: boolean;
  nodes: readonly number[];
}

/** Which tree to show first: the one active in PoB2, else the last one. */
export function startIndex(specs: readonly SpecLike[]): number {
  const i = specs.findIndex((s) => s.active);
  return i >= 0 ? i : Math.max(0, specs.length - 1);
}

/** Next index for Q (−1) / E (+1), staying inside the list (Exile-UI stops at the ends). */
export function stepIndex(index: number, step: number, count: number): number {
  if (count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, index + step));
}

/** Class and ascendancy as tree.json names them (classId = class integerId, ascendClassId = 1-based index). */
export interface ClassLike {
  id: number;
  startNode: number | null;
  ascendancies: readonly { id: string; name: string }[];
}

export function classOf(classes: readonly ClassLike[], classId: number): ClassLike | null {
  return classes.find((c) => c.id === classId) ?? null;
}

/** Ascendancy id of a spec ("Pathfinder"), matching the nodes' `ascendancy`; null without one. */
export function ascendancyOf(classes: readonly ClassLike[], classId: number, ascendClassId: number): string | null {
  const c = classOf(classes, classId);
  if (!c || !(ascendClassId >= 1)) return null;
  return c.ascendancies[ascendClassId - 1]?.id ?? null;
}
