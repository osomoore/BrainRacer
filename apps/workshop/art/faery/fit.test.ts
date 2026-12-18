import { describe, expect, it } from 'vitest';
import { boxClearance, boxesOverlap, HAT_FIT, lanternFloatBox, wandReachBox, wingTipPoints, type Box } from './fit';
import { POINTY_HAT, WORN_HAT_PROFILE_X } from './config';
import { pointyHatCrownAt, pointyHatPaths } from './pointyHatShape';

/** The lantern's old (pre-fix) float anchors, reproduced here only to document the regression this guards. */
const OLD_LANTERN_FLOAT = { front: { x: 118, y: -14 }, side: { x: 138 /* unused */, y: -40 } };

function oldFrontLanternBox(): Box {
  const { x, y } = OLD_LANTERN_FLOAT.front;
  return { minX: x - 17, maxX: x + 18, minY: y + 42, maxY: y + 93 };
}

function oldSideLanternBox(): Box {
  const x = 116, y = -40; // original side anchor
  return { minX: x - 17, maxX: x + 18, minY: y + 42, maxY: y + 93 };
}

describe('wand/lantern clearance', () => {
  it('the lantern used to overlap the wand in both views (regression guard on the bug being fixed)', () => {
    expect(boxesOverlap(oldFrontLanternBox(), wandReachBox('front'))).toBe(true);
    expect(boxesOverlap(oldSideLanternBox(), wandReachBox('side'))).toBe(true);
  });

  it('the floating lantern no longer overlaps the wand, front view', () => {
    const lantern = lanternFloatBox('front');
    const wand = wandReachBox('front');
    expect(boxesOverlap(lantern, wand)).toBe(false);
    expect(boxClearance(lantern, wand)).toBeGreaterThan(0);
  });

  it('the floating lantern no longer overlaps the wand, profile view', () => {
    const lantern = lanternFloatBox('side');
    const wand = wandReachBox('side');
    expect(boxesOverlap(lantern, wand)).toBe(false);
    expect(boxClearance(lantern, wand)).toBeGreaterThan(0);
  });

  it('profile keeps the lantern further ahead of her than front needed, per the "showing the way" intent', () => {
    // Profile's clearance has much more headroom than front's tight fit against the builder envelope.
    const frontClearance = boxClearance(lanternFloatBox('front'), wandReachBox('front'));
    const sideClearance = boxClearance(lanternFloatBox('side'), wandReachBox('side'));
    expect(sideClearance).toBeGreaterThan(frontClearance);
  });

  it('stays within the static builder envelope half-width (±195) with some margin for the idle sway', () => {
    const ENVELOPE_HALF_WIDTH = 195;
    // lanternDrift (builderRig.ts) swings the pivot angle +/-3.5 degrees; the box's farthest corner from the
    // pivot is ~95 design units away, so the lateral wobble from that swing is ~95 * sin(3.5deg) =~ 5.8.
    const SWAY_BUDGET = 6;
    for (const view of ['front', 'side'] as const) {
      const box = lanternFloatBox(view);
      expect(box.maxX + SWAY_BUDGET).toBeLessThanOrEqual(ENVELOPE_HALF_WIDTH);
    }
  });
});

describe('wingTipPoints', () => {
  it('differs by wings variant instead of assuming the largest pair for every look', () => {
    // wings.leaf (smallest, fly +1) vs wings.dragonfly (largest, fly +4): the old fixed-fraction anchor gave
    // both the identical point regardless of variant.
    const small = wingTipPoints('wings.leaf', 'front')[1];
    const big = wingTipPoints('wings.dragonfly', 'front')[1];
    expect(big.x).toBeGreaterThan(small.x);
  });

  it('front emits both tips, mirrored across x = 0', () => {
    const [left, right] = wingTipPoints('wings.butterfly', 'front');
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.y).toBeCloseTo(right.y);
    expect(right.x).toBeGreaterThan(0);
  });

  it('side emits exactly one point — the near wingtip, not both', () => {
    const points = wingTipPoints('wings.feathery', 'side');
    expect(points).toHaveLength(1);
  });

  it('falls back to wings.leaf for an unknown id rather than throwing', () => {
    expect(() => wingTipPoints('wings.nope', 'front')).not.toThrow();
  });
});

describe('pointy hat profile geometry', () => {
  const views = ['front', 'side'] as const;

  it.each(views)('%s cone base matches the curved brim across the configured contact span', (view) => {
    const [back, near] = POINTY_HAT.coneContact;
    const { base } = pointyHatPaths(view);
    const atBase = (t: number) => {
      const u = 1 - t;
      return [u * u * base[0][0] + 2 * u * t * base[1][0] + t * t * base[2][0],
        u * u * base[0][1] + 2 * u * t * base[1][1] + t * t * base[2][1]];
    };
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const [x, y] = atBase(t);
      const [crownX, crownY] = pointyHatCrownAt(view, near + (back - near) * t);
      expect(x).toBeCloseTo(crownX, 8);
      expect(y).toBeCloseTo(crownY, 8);
    }
    // Guard against accidentally replacing the brim-matched quadratic with a straight chord.
    expect(base[1][1]).not.toBeCloseTo((base[0][1] + base[2][1]) / 2, 5);
  });

  it('profile hair crop points follow the transformed crown and stay under the brim', () => {
    const fit = HAT_FIT['head.pointyHat'];
    const curve = fit.sideHairCurve!;
    const ts = [0, 0.25, 0.5, 0.75, 1];
    expect(curve).toHaveLength(ts.length);
    for (let i = 0; i < ts.length; i++) {
      const [x, y] = pointyHatCrownAt('side', ts[i]);
      expect(curve[i].x).toBeCloseTo((x + WORN_HAT_PROFILE_X) * fit.scale + fit.sideX!, 8);
      expect(curve[i].cut).toBeCloseTo(y * fit.scale + fit.seatY * (1 - fit.scale) + POINTY_HAT.hairOverlap, 8);
      expect(curve[i].cut).toBeGreaterThan(y * fit.scale + fit.seatY * (1 - fit.scale));
    }
  });
});
