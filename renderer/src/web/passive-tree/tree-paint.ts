/**
 * Paints a tree scene on the overlay canvas (Canvas 2D, once per change). Lines of one state go in a single path, so
 * a whole build is a handful of strokes and one fill per node.
 */
import { LINE_WIDTH, NODE_RADIUS, type Segment } from './tree-geometry';
import type { NodeState } from './tree-diff';
import type { Scene } from './tree-scene';

/** Where the scene goes: page px per tree unit, page px of the scene origin, canvas size in page px, device ratio. */
export interface Viewport {
  width: number;
  height: number;
  unit: number;
  x: number;
  y: number;
  dpr: number;
}

const COLORS: Readonly<Record<NodeState, string>> = { added: '#45d86f', kept: '#f3ede4', removed: '#ff4d4d' };
const START_COLOR = '#e8b04a';
const OUTLINE = 'rgba(0, 0, 0, 0.7)';
/** Smallest sizes on screen (page px), so a zoomed-out tree still shows. */
const MIN_LINE_PX = 2;
const MIN_NODE_PX = 3;
const OUTLINE_PX = 1.5;

function addSegment(ctx: CanvasRenderingContext2D, s: Segment): void {
  if (s.kind === 'line') {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    return;
  }
  ctx.moveTo(s.cx + s.r * Math.cos(s.start), s.cy + s.r * Math.sin(s.start));
  ctx.arc(s.cx, s.cy, s.r, s.start, s.end, s.ccw);
}

export function paintScene(canvas: HTMLCanvasElement, scene: Scene | null, vp: Viewport): void {
  const w = Math.max(1, Math.round(vp.width * vp.dpr));
  const h = Math.max(1, Math.round(vp.height * vp.dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!scene || !(vp.unit > 0)) return;
  const k = vp.unit;
  // Tree units → device px: scale by unit·dpr, the scene origin lands on (x, y).
  ctx.setTransform(k * vp.dpr, 0, 0, k * vp.dpr, (vp.x - scene.origin.x * k) * vp.dpr, (vp.y - scene.origin.y * k) * vp.dpr);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const lineW = Math.max(MIN_LINE_PX / k, LINE_WIDTH);
  for (const state of ['removed', 'kept', 'added'] as const) {
    const edges = scene.edges.filter((e) => e.state === state);
    if (!edges.length) continue;
    ctx.beginPath();
    for (const e of edges) addSegment(ctx, e.seg);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lineW + (OUTLINE_PX * 2) / k;
    ctx.stroke();
    ctx.strokeStyle = COLORS[state];
    ctx.lineWidth = lineW;
    ctx.stroke();
  }

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_PX / k;
  for (const n of scene.nodes) {
    const r = Math.max(MIN_NODE_PX / k, NODE_RADIUS[n.kind]);
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = n.kind === 'start' ? START_COLOR : COLORS[n.state];
    ctx.fill();
    ctx.stroke();
  }
}
