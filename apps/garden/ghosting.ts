import type { GardenTile } from './world';

/** Group coordinate tile ids by region, omitting tiles without a region. */
export function regionTileIds(tiles: readonly GardenTile[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const tile of tiles) {
    if (tile.region === undefined) continue;
    const ids = grouped.get(tile.region) ?? [];
    ids.push(`${tile.q},${tile.r}`);
    grouped.set(tile.region, ids);
  }
  return grouped;
}

export type GhostTapResult =
  | { type: 'ghost'; region: string }
  | { type: 'open'; region: string }
  | { type: 'dismiss' }
  | { type: 'open-direct' };

/** First tap ghosts a region; tapping it again opens it. An unregional tap dismisses a ghost. */
export function ghostTap({ tileRegion, ghostedRegion }: {
  tileRegion?: string;
  ghostedRegion?: string;
}): GhostTapResult {
  if (tileRegion === undefined) return ghostedRegion === undefined ? { type: 'open-direct' } : { type: 'dismiss' };
  if (tileRegion === ghostedRegion) return { type: 'open', region: tileRegion };
  return { type: 'ghost', region: tileRegion };
}
