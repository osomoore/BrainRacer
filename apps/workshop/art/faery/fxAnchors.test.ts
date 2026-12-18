/**
 * One assertion per named emission point, in both views. These numbers ARE the contract: the whole reason the
 * wand, lantern and pixie dust kept drifting is that each surface composed them itself, so a wrong answer only
 * showed up on whichever screen nobody had opened lately. The historical value pinned here for
 * `wingTipLocal('wings.leaf', 'front').y` (near -296) is the one that kept the composite-local vs
 * ground-relative frame bug fixed; the rest follow its example.
 */
import { describe, expect, it } from 'vitest';
import { FAERY_GROUND, LANTERN_FLOAT, OFFHAND, WAND_TIP, lanternFloatBox, wingTipPoints } from './fit';
import { faeryFxAnchors, faeryFxAnchorsLocal, type FaeryFxAnchorName } from './fxAnchors';
import { lanternFloatLocal, pixieDustLocal, wandTipLocal, wingTipLocal } from '../../screens/room/elementFx';

const NAMES: FaeryFxAnchorName[] = ['wingTipL', 'wingTipR', 'wandTip', 'lanternBottom', 'pixieHand', 'mouth'];
const VIEWS = ['front', 'side'] as const;

describe.each(VIEWS)('faery fx anchors (%s)', (view) => {
  const at = faeryFxAnchorsLocal(view, { wings: 'wings.leaf' });

  it('reports every named point above her feet', () => {
    for (const name of NAMES) {
      expect(at[name], name).toEqual({ x: expect.any(Number), y: expect.any(Number) });
      // Ground-relative: y = 0 is the floor and everything she emits from is above it. A positive y here is
      // the composite-local frame leaking through, which is exactly how the wand and lantern ended up
      // underneath the floor for two releases.
      expect(at[name].y, `${name} must sit above the ground line`).toBeLessThan(0);
    }
  });

  it('converts each fit.ts constant out of composite-local space exactly once', () => {
    expect(at.pixieHand).toEqual({ x: OFFHAND[view].x, y: OFFHAND[view].y - FAERY_GROUND });
    expect(at.lanternBottom).toEqual({ x: LANTERN_FLOAT[view].x, y: lanternFloatBox(view).maxY - FAERY_GROUND });
    expect(at.wandTip.y).toBeLessThan(WAND_TIP[view].y);
  });

  it('matches the per-variant wingtip geometry', () => {
    const raw = wingTipPoints('wings.leaf', view);
    expect(at.wingTipL).toEqual({ x: raw[0].x, y: raw[0].y - FAERY_GROUND });
    // Profile models both wings as one silhouette behind her back, so the two sides share that single tip.
    if (view === 'side') expect(at.wingTipR).toEqual(at.wingTipL);
    else expect(at.wingTipR.x).toBeCloseTo(-at.wingTipL.x, 5);
  });

  it('reads a different wingtip per wings variant, and only the wingtips', () => {
    const other = faeryFxAnchorsLocal(view, { wings: 'wings.butterfly' });
    expect(other.wingTipL).not.toEqual(at.wingTipL);
    for (const name of ['wandTip', 'lanternBottom', 'pixieHand', 'mouth'] as const) {
      expect(other[name], name).toEqual(at[name]);
    }
  });

  it('scales and translates into screen space without rescaling the anchor', () => {
    const screen = faeryFxAnchors(view, { wings: 'wings.leaf' }, { x: 900, y: 700 }, 0.5);
    for (const name of NAMES) {
      expect(screen[name], name).toEqual({ x: 900 + at[name].x * 0.5, y: 700 + at[name].y * 0.5 });
    }
    // Run scenarios scale the axes independently; `scaleY` defaults to `scaleX`.
    const squashed = faeryFxAnchors(view, { wings: 'wings.leaf' }, { x: 0, y: 0 }, 2, 0.25);
    expect(squashed.wandTip).toEqual({ x: at.wandTip.x * 2, y: at.wandTip.y * 0.25 });
  });
});

describe('the screens keep the points they already shipped with', () => {
  // The historical anchor is described as "-296" and is actually -298; elementFx.test.ts pins it with a +-3
  // tolerance. Repeated here only to assert the refactor did not move it.
  it('leaves the long-tuned front leaf wingtip where it was', () => {
    expect(Math.abs(wingTipLocal('wings.leaf', 'front')[0].y - -296)).toBeLessThan(3);
  });

  it('keeps every elementFx helper agreeing with the shared table', () => {
    for (const view of VIEWS) {
      const at = faeryFxAnchorsLocal(view, { wings: 'wings.leaf' });
      expect(wandTipLocal(view)).toEqual(at.wandTip);
      expect(pixieDustLocal(view)).toEqual(at.pixieHand);
      expect(lanternFloatLocal(view)).toEqual(at.lanternBottom);
      expect(wingTipLocal('wings.leaf', view)).toEqual(
        view === 'side' ? [at.wingTipL] : [at.wingTipL, at.wingTipR],
      );
    }
  });

  it('puts the profile wingtip behind her back, since she faces +x', () => {
    expect(faeryFxAnchorsLocal('side', { wings: 'wings.leaf' }).wingTipL.x).toBeLessThan(0);
  });
});
