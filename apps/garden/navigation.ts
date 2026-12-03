import { GARDEN } from '../../src/config/gardenConfig';
import { gardenEdgeCorners, gardenTileCorners, type GardenCorner } from './walkways';
import type { GardenEdge, GardenTile, GardenWorld, Hex } from './world';

export type GardenRouteStep = Hex & { walkway?: boolean; bridge?: boolean };

type Point = { x: number; y: number };
type RouteNode = {
  id: string;
  hex: Hex;
  point: Point;
};
type Arc = { to: string; cost: number; walkway?: boolean; bridge?: boolean };

const TILE_KEY = ({ q, r }: Hex) => `${q},${r}`;
const CENTER_ID = (hex: Hex) => `tile:${TILE_KEY(hex)}`;
const CORNER_ID = (territory: number, corner: GardenCorner) => `corner:${territory}:${corner.x},${corner.y}`;
/** Tile centers and walkway corners share the lattice used by gardenEdgeCorners. */
function centerPoint({ q, r }: Hex): Point {
  return { x: 2 * q + r, y: 3 * r };
}

function cornerHex(corner: GardenCorner): Hex {
  const r = corner.y / 3;
  return { q: (corner.x - r) / 2, r };
}

function projectedDistance(a: Point, b: Point): number {
  return Math.hypot((a.x - b.x) * 24, (a.y - b.y) * 8);
}

function addArc(graph: Map<string, Arc[]>, from: string, arc: Arc) {
  const list = graph.get(from) ?? [];
  list.push(arc);
  graph.set(from, list);
}

/** Small binary heap so routes over the full Garden stay practical. */
class MinQueue {
  private values: Array<{ id: string; cost: number }> = [];

  get size() { return this.values.length; }

  push(value: { id: string; cost: number }) {
    const values = this.values;
    values.push(value);
    let index = values.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (values[parent].cost <= value.cost) break;
      values[index] = values[parent];
      index = parent;
    }
    values[index] = value;
  }

  pop(): { id: string; cost: number } | undefined {
    const values = this.values;
    const first = values[0];
    const last = values.pop();
    if (!first || !last || values.length === 0) return first;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= values.length) break;
      const child = right < values.length && values[right].cost < values[left].cost ? right : left;
      if (values[child].cost >= last.cost) break;
      values[index] = values[child];
      index = child;
    }
    values[index] = last;
    return first;
  }
}

function shortestPath(
  graph: Map<string, Arc[]>,
  nodes: Map<string, RouteNode>,
  start: string,
  goal: string,
): GardenRouteStep[] | null {
  const distances = new Map([[start, 0]]);
  const previous = new Map<string, { id: string; arc: Arc }>();
  const pending = new MinQueue();
  pending.push({ id: start, cost: 0 });

  while (pending.size) {
    const current = pending.pop()!;
    if (current.cost !== distances.get(current.id)) continue;
    if (current.id === goal) break;
    for (const arc of graph.get(current.id) ?? []) {
      const cost = current.cost + arc.cost;
      if (cost >= (distances.get(arc.to) ?? Infinity)) continue;
      distances.set(arc.to, cost);
      previous.set(arc.to, { id: current.id, arc });
      pending.push({ id: arc.to, cost });
    }
  }

  if (!distances.has(goal)) return null;
  const route: Array<{ node: RouteNode; arrival?: Arc }> = [];
  let at = goal;
  while (at !== start) {
    const node = nodes.get(at);
    const prev = previous.get(at);
    if (!node || !prev) return null;
    route.push({ node, arrival: prev.arc });
    at = prev.id;
  }
  route.push({ node: nodes.get(start)! });
  route.reverse();
  return route.map(({ node, arrival }) => ({
    ...node.hex,
    ...(arrival?.walkway ? { walkway: true } : {}),
    ...(arrival?.bridge ? { bridge: true } : {}),
  }));
}

/**
 * Find a route across tile centers, and optionally along the paved corner network.
 * Without `hasPath`, this preserves the simple legacy center-to-center navigation.
 */
export function findGardenRoute(
  world: GardenWorld,
  from: Hex,
  to: Hex,
  canEnter: (tile: GardenTile) => boolean = () => true,
  hasPath?: (edge: GardenEdge) => boolean,
): GardenRouteStep[] | null {
  const byTile = new Map(world.tiles.map(tile => [TILE_KEY(tile), tile]));
  const startTile = byTile.get(TILE_KEY(from));
  const goalTile = byTile.get(TILE_KEY(to));
  if (!startTile || !goalTile) return null;

  const start = CENTER_ID(startTile), goal = CENTER_ID(goalTile);
  if (start === goal) return [{ q: from.q, r: from.r }];

  const nodes = new Map<string, RouteNode>();
  const graph = new Map<string, Arc[]>();
  for (const tile of world.tiles) {
    const id = CENTER_ID(tile);
    if (id !== start && !canEnter(tile)) continue;
    const hex = { q: tile.q, r: tile.r };
    nodes.set(id, { id, hex, point: centerPoint(hex) });
  }
  if (!nodes.has(goal)) return null;

  const connect = (a: RouteNode, b: RouteNode, walkway = false, bridge = false) => {
    const length = projectedDistance(a.point, b.point);
    const cost = length / (walkway ? GARDEN.walkwaySpeedMultiplier : 1);
    addArc(graph, a.id, { to: b.id, cost, walkway, bridge });
    addArc(graph, b.id, { to: a.id, cost, walkway, bridge });
  };
  const cornerNode = (territory: number, corner: GardenCorner) => {
    const id = CORNER_ID(territory, corner);
    const existing = nodes.get(id);
    if (existing) return existing;
    const node = { id, hex: cornerHex(corner), point: corner };
    nodes.set(id, node);
    return node;
  };

  for (const edge of world.edges) {
    const a = byTile.get(edge.a), b = byTile.get(edge.b);
    if (!a || !b || edge.water && !edge.bridge) continue;
    const left = nodes.get(CENTER_ID(a)), right = nodes.get(CENTER_ID(b));
    if (left && right) connect(left, right, false, edge.water && edge.bridge);
    if (!edge.water && hasPath?.(edge)) {
      const [first, second] = gardenEdgeCorners(a, b);
      connect(cornerNode(a.territory, first), cornerNode(a.territory, second), true);
    }
  }
  if (hasPath) {
    // Enter and leave the dirt at the corners of any traversable hex that touches it.
    for (const tile of world.tiles) {
      const center = nodes.get(CENTER_ID(tile));
      if (!center) continue;
      for (const corner of gardenTileCorners(tile)) {
        const junction = nodes.get(CORNER_ID(tile.territory, corner));
        if (junction) connect(center, junction);
      }
    }
  }
  return shortestPath(graph, nodes, start, goal);
}
