import { describe, expect, it } from 'vitest';
import { STUNT_CAMERA } from '../config';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { baseCenterY, frameAim, frameFollow, paneZoom } from './camera';

const geom = panelGeometry(generateTrack(4, 'medium').panels[0], 0, { originX: 0, groundY: 0, maxHeight: 19 });

describe('camera', () => {
  it('1P: the whole panel (car start to gate, with ruler labels) fits at the start, never zoomed in past unitsPerScreen', () => {
    const pane = { w: 1920, h: 1080 };
    for (let seed = 1; seed <= 30; seed++) for (const level of ['easy', 'hard'] as const) {
      const t = generateTrack(seed, level);
      for (const panel of t.panels) {
        const g = panelGeometry(panel, 0, { originX: 0, groundY: 0, maxHeight: t.maxHeight });
        const f = frameAim(g, [], pane);
        expect(f.zoom).toBeLessThanOrEqual(paneZoom(pane, g.unitPx) + 1e-9);
        const left = f.centerX - pane.w / f.zoom / 2, right = f.centerX + pane.w / f.zoom / 2;
        if (f.zoom > STUNT_CAMERA.minZoom + 1e-9) {
          expect(left).toBeLessThanOrEqual(g.originX - STUNT_CAMERA.labelPad + 1);
          expect(right).toBeGreaterThanOrEqual(g.originX + g.width + STUNT_CAMERA.labelPad - 1);
        }
      }
    }
  });
  it('panels are packed to fit one 1P screen at about 24 units per screen height', () => {
    const pane = { w: 1920, h: 1080 };
    let fit = 0, n = 0;
    for (let seed = 1; seed <= 30; seed++) for (const panel of generateTrack(seed, 'medium').panels) {
      const g = panelGeometry(panel, 0, { originX: 0, groundY: 0, maxHeight: 19 });
      n++; if (frameAim(g, [], pane).zoom >= paneZoom(pane, g.unitPx) * 0.92) fit++;
    }
    expect(fit / n).toBeGreaterThan(0.9);
  });
  it('split pane: zoom stays at or above minZoom; a panel too wide puts the gate at gateFrac', () => {
    const pane = { w: 960, h: 1080 };
    const f = frameAim(geom, [], pane);
    expect(f.zoom).toBeGreaterThanOrEqual(STUNT_CAMERA.minZoom);
    const visW = pane.w / f.zoom;
    if (geom.width + 2 * STUNT_CAMERA.labelPad > visW) {
      const left = f.centerX - visW / 2;
      expect((geom.exitWallX - left) / visW).toBeCloseTo(STUNT_CAMERA.gateFrac);
    }
  });
  it('follow converges on the car and rises for a high flight', () => {
    const pane = { w: 1920, h: 1080 };
    let f = frameAim(geom, [], pane);
    const high = { t: 0, x: f.centerX + 2500, y: geom.groundY - 30 * geom.unitPx, angle: 0, airborne: true, segment: 1 };
    for (let i = 0; i < 300; i++) f = frameFollow(high, geom, [], pane, f, 1 / 60);
    expect(f.centerY).toBeLessThan(baseCenterY(geom));
    expect(high.y).toBeGreaterThan(f.centerY - pane.h / f.zoom / 2);
    expect(Math.abs(f.centerX - high.x)).toBeLessThan(pane.w / f.zoom / 2);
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

describe('camera bottom edge', () => {
  const pane = { w: 1920, h: 1080 };
  const bottomUnits = (f: { zoom: number; centerY: number }, g: typeof geom) => (g.groundY - (f.centerY + pane.h / f.zoom / 2)) / g.unitPx;
  it('starts about belowStart units under the start height', () => {
    const t = generateTrack(12, 'medium');
    const p = t.panels.find((q) => q.problem.eq.start >= 12 && q.problem.eq.result >= q.problem.eq.start)!;
    if (!p) return;
    const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, { originX: 0, groundY: 0, maxHeight: 19 });
    const f = frameAim(g, [p.problem.eq.start, p.problem.eq.result, p.problem.eq.result], pane);
    expect(bottomUnits(f, g)).toBeLessThanOrEqual(p.problem.eq.start - STUNT_CAMERA.belowStart + 1e-6);
    expect(bottomUnits(f, g)).toBeGreaterThan(p.problem.eq.start - STUNT_CAMERA.belowStart - 3);
  });
  it('goes lower when the opening (with its controls) would fall off the screen', () => {
    const g = geom;
    const hi = frameAim(g, [15, 15, 15], pane), lo = frameAim(g, [15, 2, 15], pane);
    expect(bottomUnits(lo, g)).toBeLessThan(bottomUnits(hi, g));
    expect(bottomUnits(lo, g)).toBeLessThanOrEqual(2 - STUNT_CAMERA.controlBandUnits + 1e-6);
  });
});
