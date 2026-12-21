import type { Vec2 } from './types';
import type { Segment } from './types';

/** Town landmarks are offsets from the unchanged depot center, in world pixels. */
export const TOWN_LAYOUT = {
  street: { width: 1500, length: 270, y: 70 },
  corral: { x: -350, y: -380, width: 620, depth: 400 },
  outfitter: { x: -500, y: 185, width: 440, depth: 150 },
  saloon: { x: -500, y: 390, width: 380, depth: 250 },
  barn: { x: -455, y: -435, width: 170, depth: 125 },
  depotClearance: 165,
} as const;

export function townHorseSpots(center: Vec2): readonly { x: number; y: number; angle: number }[] {
  return [-105, 0, 105, 210].map(x => ({
    x: center.x + TOWN_LAYOUT.corral.x + x,
    y: center.y + TOWN_LAYOUT.corral.y + 95,
    angle: Math.PI / 2,
  }));
}

/** District's street and occupied footprints, for excluding random scenery placement. */
export function townGroundContains(center: Vec2, point: Vec2, padding = 0): boolean {
  const x=point.x-center.x, y=point.y-center.y;
  const inRect=(r:{x:number;y:number;width:number;depth:number})=>
    Math.abs(x-r.x)<=r.width/2+padding && Math.abs(y-r.y)<=r.depth/2+padding;
  return inRect({x:0,y:TOWN_LAYOUT.street.y,width:TOWN_LAYOUT.street.width,depth:TOWN_LAYOUT.street.length})
    || inRect(TOWN_LAYOUT.corral) || inRect(TOWN_LAYOUT.saloon);
}

/** Solid fence/building edges in world pixels; the Corral's south edge has a 180px gate. */
export function townBarriers(center: Vec2): Segment[] {
  const rectEdges = (r: { x: number; y: number; width: number; depth: number }): Segment[] => {
    const l=center.x+r.x-r.width/2, right=center.x+r.x+r.width/2;
    const top=center.y+r.y-r.depth/2, bottom=center.y+r.y+r.depth/2;
    return [{ax:l,ay:top,bx:right,by:top},{ax:l,ay:top,bx:l,by:bottom},{ax:right,ay:top,bx:right,by:bottom}];
  };
  const r=TOWN_LAYOUT.corral, l=center.x+r.x-r.width/2, right=center.x+r.x+r.width/2;
  const bottom=center.y+r.y+r.depth/2, gate=180;
  return [
    ...rectEdges(r),
    {ax:l,ay:bottom,bx:center.x+r.x-gate/2,by:bottom},
    {ax:center.x+r.x+gate/2,ay:bottom,bx:right,by:bottom},
    ...rectEdges(TOWN_LAYOUT.saloon),
    {ax:center.x+TOWN_LAYOUT.saloon.x-TOWN_LAYOUT.saloon.width/2,ay:center.y+TOWN_LAYOUT.saloon.y+TOWN_LAYOUT.saloon.depth/2,
      bx:center.x+TOWN_LAYOUT.saloon.x+TOWN_LAYOUT.saloon.width/2,by:center.y+TOWN_LAYOUT.saloon.y+TOWN_LAYOUT.saloon.depth/2},
    ...rectEdges(TOWN_LAYOUT.barn),
    {ax:center.x+TOWN_LAYOUT.barn.x-TOWN_LAYOUT.barn.width/2,ay:center.y+TOWN_LAYOUT.barn.y+TOWN_LAYOUT.barn.depth/2,
      bx:center.x+TOWN_LAYOUT.barn.x+TOWN_LAYOUT.barn.width/2,by:center.y+TOWN_LAYOUT.barn.y+TOWN_LAYOUT.barn.depth/2},
  ];
}

export type TownPlace = 'corral' | 'outfitter';
export function townPlaceAt(center: Vec2, point: Vec2): TownPlace | null {
  const x = point.x - center.x, y = point.y - center.y;
  const inRect = (r: { x: number; y: number; width: number; depth: number }) =>
    Math.abs(x - r.x) <= r.width / 2 && Math.abs(y - r.y) <= r.depth / 2;
  if (Math.hypot(x, y) <= TOWN_LAYOUT.depotClearance) return null;
  if (inRect(TOWN_LAYOUT.corral)) return 'corral';
  if (inRect(TOWN_LAYOUT.outfitter)) return 'outfitter';
  return null;
}
