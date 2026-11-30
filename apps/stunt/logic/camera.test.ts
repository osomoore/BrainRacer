import { describe, expect, it } from 'vitest';
import { STUNT_CAMERA } from '../config';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { frameAim, frameFollow } from './camera';
import { planRun } from './run';
import { PROBLEM_KINDS } from './problems';

const panes = [{ w: 1920, h: 1080 }, { w: 960, h: 1080 }];

describe('camera', () => {
  it('aim fits panel width and heights when zoom allows', () => {
    const t = generateTrack(2, 'easy');
    const p = t.panels[0];
    const g = panelGeometry(p, 2, { originX: 500, groundY: 2000, maxHeight: 9 });
    for (const pane of panes) {
      const f = frameAim(g, [0, 9], pane);
      expect(f.zoom).toBeGreaterThanOrEqual(STUNT_CAMERA.minZoom);
      expect(f.zoom).toBeLessThanOrEqual(STUNT_CAMERA.maxZoom);
      if (f.zoom > STUNT_CAMERA.minZoom + 1e-9) {
        expect(g.width * f.zoom + 2 * STUNT_CAMERA.margin).toBeLessThanOrEqual(pane.w + 1e-6);
        const hPx = (9 + 1.6) * g.unitPx * f.zoom;
        expect(hPx + 2 * STUNT_CAMERA.margin).toBeLessThanOrEqual(pane.h + 1e-6);
      }
    }
  });
  it('aim zooms out for tall height ranges and clamps at min', () => {
    const t = generateTrack(2, 'hard');
    const g = panelGeometry(t.panels[0], 0, { originX: 0, groundY: 5000, maxHeight: 19 });
    const narrow = { w: 600, h: 400 };
    const f = frameAim(g, [0, 19], narrow);
    expect(f.zoom).toBe(STUNT_CAMERA.minZoom);
    const small = frameAim(g, [3, 4], panes[0]);
    expect(small.zoom).toBeGreaterThanOrEqual(f.zoom);
    // exit end is visible when the width cannot fit
    expect(f.centerX + narrow.w / f.zoom / 2).toBeGreaterThan(g.exitWallX);
  });
  it('follow converges toward the car and stays finite', () => {
    const t = generateTrack(4, 'medium');
    const p = t.panels[0];
    const k = PROBLEM_KINDS[p.problem.ask];
    const ans = k.correct(p.problem);
    const g = panelGeometry(p, k.evaluate(p.problem, ans).rampDelta, { originX: 0, groundY: 3000, maxHeight: 19 });
    const run = planRun(p, g, ans);
    for (const pane of panes) {
      let f = frameAim(g, [0, 19], pane);
      let prevX = f.centerX;
      for (const s of run.samples) {
        f = frameFollow(s, g, [0, 19], pane, f, 1 / 60);
        expect(Number.isFinite(f.zoom + f.centerX + f.centerY)).toBe(true);
        expect(f.zoom).toBeGreaterThanOrEqual(STUNT_CAMERA.minZoom - 1e-9);
        expect(f.zoom).toBeLessThanOrEqual(STUNT_CAMERA.maxZoom + 1e-9);
        expect(Math.abs(f.centerX - prevX)).toBeLessThan(80);
        prevX = f.centerX;
      }
    }
  });
  it('follow with no time passing keeps the previous frame', () => {
    const t = generateTrack(4, 'easy');
    const g = panelGeometry(t.panels[0], 1, { originX: 0, groundY: 3000, maxHeight: 9 });
    const prev = { zoom: 0.5, centerX: 100, centerY: 200 };
    const f = frameFollow({ t: 0, x: 900, y: 2800, angle: 0, airborne: false, segment: 0 }, g, [0, 9], panes[0], prev, 0);
    expect(f).toEqual(prev);
  });
});
