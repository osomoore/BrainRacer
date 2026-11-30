import { describe, expect, it } from 'vitest';
import { STUNT_CAMERA } from '../config';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { baseCenterY, frameAim, frameFollow, paneZoom } from './camera';

const geom = panelGeometry(generateTrack(4, 'medium').panels[0], 0, { originX: 0, groundY: 0, maxHeight: 19 });

describe('camera', () => {
  for (const pane of [{ w: 1920, h: 810 }, { w: 960, h: 1080 }, { w: 1920, h: 1080 }]) {
    it(`${pane.w}x${pane.h}: fixed units per screen, gate at gateFrac, 0..19 visible`, () => {
      const f = frameAim(geom, [], pane);
      expect(f.zoom).toBeCloseTo(paneZoom(pane, geom.unitPx));
      expect(pane.h / f.zoom / geom.unitPx).toBeCloseTo(STUNT_CAMERA.unitsPerScreen);
      const left = f.centerX - pane.w / f.zoom / 2;
      expect((geom.exitWallX - left) / (pane.w / f.zoom)).toBeCloseTo(STUNT_CAMERA.gateFrac);
      const top = f.centerY - pane.h / f.zoom / 2, bottom = f.centerY + pane.h / f.zoom / 2;
      expect(top).toBeLessThan(geom.groundY - 19.5 * geom.unitPx);
      expect(bottom).toBeGreaterThan(geom.groundY + 3 * geom.unitPx);
    });
  }
  it('follow converges on the car and rises for a high flight', () => {
    const pane = { w: 1920, h: 1080 };
    let f = frameAim(geom, [], pane);
    const high = { t: 0, x: 3000, y: geom.groundY - 30 * geom.unitPx, angle: 0, airborne: true, segment: 1 };
    for (let i = 0; i < 300; i++) f = frameFollow(high, geom, [], pane, f, 1 / 60);
    expect(f.centerY).toBeLessThan(baseCenterY(geom));
    expect(high.y).toBeGreaterThan(f.centerY - pane.h / f.zoom / 2);
    expect(Math.abs(f.centerX - 3000)).toBeLessThan(pane.w / f.zoom / 2);
  });
});

describe('camera on high tracks', () => {
  it('raises the view so height 19 stays clear of the top HUD row', () => {
    const pane = { w: 1920, h: 1080 };
    const f = frameAim(geom, [19, 13], pane);
    const top = f.centerY - pane.h / f.zoom / 2;
    expect(geom.groundY - 19 * geom.unitPx - top).toBeGreaterThanOrEqual(STUNT_CAMERA.topPadUnits * geom.unitPx - 1);
  });
});
