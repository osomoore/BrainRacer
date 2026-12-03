import type { GardenEdge, GardenTile, Hex } from './world';

export interface GardenCorner { x: number; y: number }
const CORNERS = [[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]] as const;
const tileKey = ({q,r}: Hex) => `${q},${r}`;
const cornerKey = ({x,y}: GardenCorner) => `${x},${y}`;

export function gardenTileCorners({q,r}: Hex): GardenCorner[] {
  return CORNERS.map(([x,y]) => ({ x: 2*q+r+x, y: 3*r+y }));
}

/** Integer coordinates on the corner lattice. One unit is 24 px in x and 8 px in y in the map. */
export function gardenEdgeCorners(a: Hex, b: Hex): GardenCorner[] {
  const other = new Set(gardenTileCorners(b).map(cornerKey));
  return gardenTileCorners(a).filter(corner => other.has(cornerKey(corner)));
}

interface Walkway {
  edge: GardenEdge;
  first: string;
  second: string;
  boundary: boolean;
}

function connectWalkways(paths: readonly Walkway[]) {
  const at = new Map<string, Walkway[]>();
  for (const path of paths) for (const end of [path.first, path.second]) {
    const group = at.get(end) ?? [];
    group.push(path);
    at.set(end, group);
  }
  const otherEnd = (path: Walkway, end: string) => path.first === end ? path.second : path.first;
  const destinations = paths.filter(path => path.edge.walkway).flatMap(path => [path.first, path.second]);
  const first = destinations[0];
  if (!first) return;
  const reached = new Set([first]);

  function followPaved(seed: string) {
    const queue = [seed];
    for (const end of queue) for (const path of at.get(end) ?? []) {
      const next = otherEnd(path, end);
      if (!path.edge.walkway || reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }

  followPaved(first);
  // Stitch isolated boundary paths to the network along the shortest gap.
  while (destinations.some(end => !reached.has(end))) {
    const targets = new Set(destinations.filter(end => !reached.has(end)));
    const queue = [...reached];
    const previous = new Map<string, Walkway>();
    let hit: string | undefined;
    for (const end of queue) {
      if (targets.has(end)) { hit = end; break; }
      for (const path of at.get(end) ?? []) {
        const next = otherEnd(path,end);
        if (reached.has(next) || previous.has(next)) continue;
        previous.set(next,path);
        queue.push(next);
      }
    }
    if (!hit) break;
    let end = hit;
    while (!reached.has(end)) {
      const path = previous.get(end)!;
      path.edge.walkway = true;
      end = otherEnd(path,end);
    }
    followPaved(end);
  }
}

/** Mark dirt along regional boundaries and connect it to the cottage and the bridge landings. */
export function planGardenWalkways(tiles: readonly GardenTile[], edges: GardenEdge[], origin: Hex) {
  const byId = new Map(tiles.map(tile => [tileKey(tile), tile]));
  const landings = new Set([tileKey(origin), '0,0']);
  for (const edge of edges) if (edge.water && edge.bridge) {
    landings.add(edge.a);
    landings.add(edge.b);
  }
  const banks = new Map<number, Walkway[]>();
  for (const edge of edges) {
    if (edge.water) continue;
    const a = byId.get(edge.a)!, b = byId.get(edge.b)!;
    const [first, second] = gardenEdgeCorners(a,b).map(cornerKey);
    const paths = banks.get(a.territory) ?? [];
    paths.push({edge,first,second,boundary:a.region !== b.region});
    banks.set(a.territory,paths);
  }
  for (const paths of banks.values()) {
    const boundaries = paths.filter(path => path.boundary);
    const start = boundaries[Math.floor(boundaries.length * .39)];
    if (start) {
      let end = start.first;
      let segment: Walkway | undefined = start;
      for (let length=0; segment && length<5; length++) {
        segment.edge.stream = true;
        end = segment.first === end ? segment.second : segment.first;
        segment = boundaries.find(path => !path.edge.stream && (path.first === end || path.second === end));
      }
    }
    for (const path of paths) {
      path.edge.walkway = !path.edge.stream && (path.boundary || landings.has(path.edge.a) || landings.has(path.edge.b));
    }
    connectWalkways(paths);
  }
}
