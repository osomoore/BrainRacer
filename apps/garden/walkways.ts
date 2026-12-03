import type { Hex } from './world';

export interface GardenCorner { x: number; y: number }
const CORNERS = [[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]] as const;
const cornerKey = ({x,y}: GardenCorner) => `${x},${y}`;

export function gardenTileCorners({q,r}: Hex): GardenCorner[] {
  return CORNERS.map(([x,y]) => ({ x: 2*q+r+x, y: 3*r+y }));
}

/** Integer coordinates on the corner lattice. One unit is 24 px in x and 8 px in y in the map. */
export function gardenEdgeCorners(a: Hex, b: Hex): GardenCorner[] {
  const other = new Set(gardenTileCorners(b).map(cornerKey));
  return gardenTileCorners(a).filter(corner => other.has(cornerKey(corner)));
}
