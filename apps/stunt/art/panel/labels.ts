/** Pure helpers for ruler labels (no Phaser): counter-scale against camera zoom and thin out overlapping labels. */

/** Scale that keeps a label of `fontPx` at least `minPx` tall on screen at camera `zoom` (never below 1). */
export function labelScale(zoom: number, fontPx: number, minPx = 40, maxScale = 2.6): number {
  const z = Math.max(zoom, 0.01);
  return Math.min(maxScale, Math.max(1, minPx / (fontPx * z)));
}

export interface LabelSlot {
  /** Ruler height this label belongs to. */
  height: number;
  /** World-px vertical nudge (positive = down) so forced labels do not overlap each other. */
  dy: number;
}

/**
 * Which ruler labels to show. `must` heights are always shown (0, the opening / start, 10 ...). Others appear on a
 * step (1, 2, 5, 10 units) wide enough that labels of `labelScreenPx` height do not overlap at this zoom, and are
 * dropped when they sit too close to a forced one. Forced labels that still collide are nudged apart (downwards).
 */
export function layoutLabels(maxHeight: number, zoom: number, unitPx: number, labelScreenPx: number,
  must: readonly number[], spacing = 1.12): LabelSlot[] {
  const unitScreen = Math.max(unitPx * zoom, 0.001);
  const need = labelScreenPx * spacing;
  const step = [1, 2, 5, 10].find((k) => k * unitScreen >= need) ?? 10;
  const forced = [...new Set(must.filter((h) => h >= 0 && h <= maxHeight))].sort((a, b) => a - b);
  const gapUnits = need / unitScreen;
  const out: LabelSlot[] = [];
  for (let h = 0; h <= maxHeight; h++) {
    const isForced = forced.includes(h);
    if (!isForced) {
      if (h % step !== 0) continue;
      if (forced.some((f) => Math.abs(f - h) < gapUnits)) continue;
    }
    out.push({ height: h, dy: 0 });
  }
  // Nudge colliding labels: walk from the top down, pushing lower labels further down.
  const needWorld = need / Math.max(zoom, 0.001);
  for (let i = out.length - 2; i >= 0; i--) {
    const upperY = -out[i + 1].height * unitPx + out[i + 1].dy; // world y relative to ground (up = negative)
    const wantY = upperY + needWorld;
    const myY = -out[i].height * unitPx;
    if (myY < wantY) out[i].dy = wantY - myY;
  }
  return out;
}
