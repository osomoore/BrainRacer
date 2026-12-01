import { describe, expect, it } from 'vitest';
import { STUNT_CAMERA } from '../config';
import { aimNeedsPan, aimPan, AIM_PAN_SETTLED, baseCenterY, frameAim, frameFollow, paneZoom } from './camera';
import { generateTrack } from './generator';
import { panelGeometry, startGateOf } from './geometry';
import { mkPanel, panelCases } from './panelFixtures';

const at = { originX: 0, groundY: 0, maxHeight: 20 };
const build = (start: number, result: number, features: Parameters<typeof mkPanel>[4] = ['kicker', 'snow', 'hill']) =>
  panelGeometry(mkPanel(1, start, result, 'jump', features), result - start, at);
const geom = build(8, 8);

describe('camera', () => {
  it('1P: the whole panel (entry gate to exit gate, with ruler labels) fits at aim, never zoomed in past unitsPerScreen', () => {
    const pane = { w: 1920, h: 1080 };
    for (const p of panelCases()) {
      const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      const f = frameAim(g, [], pane);
      expect(f.zoom).toBeLessThanOrEqual(paneZoom(pane, g.unitPx) + 1e-9);
      const left = f.centerX - pane.w / f.zoom / 2, right = f.centerX + pane.w / f.zoom / 2;
      if (f.zoom > STUNT_CAMERA.minZoom + 1e-9) {
        expect(left).toBeLessThanOrEqual(g.originX - STUNT_CAMERA.labelPad + 1);
        expect(right).toBeGreaterThanOrEqual(g.originX + g.width + STUNT_CAMERA.labelPad - 1);
      }
    }
  });
  it('frames both baselines and the gate control band under the exit gate', () => {
    const pane = { w: 1920, h: 1080 };
    for (const [s, r] of [[4, 15], [16, 3], [10, 10]]) {
      const g = build(s, r);
      const f = frameAim(g, [], pane);
      const top = f.centerY - pane.h / f.zoom / 2, bottom = f.centerY + pane.h / f.zoom / 2;
      for (const h of [s, r]) {
        expect(g.groundY - h * g.unitPx).toBeGreaterThan(top);
        expect(g.groundY - h * g.unitPx).toBeLessThan(bottom);
      }
      // The band below the opening floor is on screen.
      const bandPx = STUNT_CAMERA.controlBandUnits * (pane.h / f.zoom / STUNT_CAMERA.unitsPerScreen);
      expect(bottom).toBeGreaterThanOrEqual(g.groundY - r * g.unitPx + bandPx - 1);
    }
  });
  it('keeps the opening and the lowest ground above the bottom equation strip band', () => {
    const pane = { w: 1920, h: 1080 };
    for (const [s, r] of [[4, 15], [16, 3], [10, 10], [1, 19]]) {
      const g = build(s, r);
      const f = frameAim(g, [], pane);
      const bottom = f.centerY + pane.h / f.zoom / 2;
      const stripPx = STUNT_CAMERA.stripUnits * (pane.h / f.zoom / STUNT_CAMERA.unitsPerScreen);
      const lowest = Math.max(...g.ground.top.map((p) => p.y));
      expect(lowest).toBeLessThanOrEqual(bottom - stripPx + 1);
      expect(g.groundY - r * g.unitPx).toBeLessThanOrEqual(bottom - stripPx + 1);
    }
  });
  it('panels are short enough to fit one 1P screen at about 24 units per screen height', () => {
    const pane = { w: 1920, h: 1080 };
    let fit = 0, n = 0;
    for (const p of panelCases()) {
      const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      n++; if (frameAim(g, [], pane).zoom >= paneZoom(pane, g.unitPx) * 0.5) fit++;
    }
    expect(fit / n).toBeGreaterThan(0.9);
  });
  it('split pane: minimum zoom keeps both walls visible even when the full label padding does not fit', () => {
    const pane = { w: 960, h: 1080 };
    const width = 2700;
    const g = { ...geom, width, exitWallX: geom.originX + width - geom.wallThick };
    const f = frameAim(g, [], pane);
    expect(f.zoom).toBe(STUNT_CAMERA.minZoom);
    expect(f.centerX).toBe(g.originX + width / 2);
  });
  it('split pane: a course wider than the viewport puts the gate at gateFrac', () => {
    const pane = { w: 960, h: 1080 };
    const width = 3100;
    const g = { ...geom, width, exitWallX: geom.originX + width - geom.wallThick };
    const f = frameAim(g, [], pane);
    const visW = pane.w / f.zoom;
    expect(f.zoom).toBe(STUNT_CAMERA.minZoom);
    expect((g.exitWallX - (f.centerX - visW / 2)) / visW).toBeCloseTo(STUNT_CAMERA.gateFrac);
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
  it('playback lead keeps the car further left (more track ahead) than the normal follow', () => {
    const pane = { w: 1920, h: 1080 };
    const start = frameAim(geom, [], pane);
    const car = { t: 0, x: start.centerX + 1800, y: geom.groundY - 8 * geom.unitPx, angle: 0, airborne: false, segment: 1 };
    let a = start, b = start;
    for (let i = 0; i < 400; i++) { a = frameFollow(car, geom, [], pane, a, 1 / 60); b = frameFollow(car, geom, [], pane, b, 1 / 60, true); }
    const frac = (f: typeof a): number => (car.x - (f.centerX - pane.w / f.zoom / 2)) / (pane.w / f.zoom);
    expect(frac(b)).toBeCloseTo(STUNT_CAMERA.followLead, 2);
    expect(frac(b)).toBeLessThan(frac(a) - 0.1);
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
    const g = build(14, 15);
    const f = frameAim(g, [14, 15, 15], pane);
    expect(bottomUnits(f, g)).toBeLessThanOrEqual(14 - STUNT_CAMERA.belowStart + 1e-6);
    expect(bottomUnits(f, g)).toBeGreaterThan(14 - STUNT_CAMERA.belowStart - 3);
  });
  it('goes lower when the opening (with its controls) would fall off the screen', () => {
    const hi = frameAim(geom, [15, 15, 15], pane), lo = frameAim(geom, [15, 2, 15], pane);
    expect(bottomUnits(lo, geom)).toBeLessThan(bottomUnits(hi, geom));
    const visUnits = pane.h / lo.zoom / geom.unitPx;
    expect(bottomUnits(lo, geom)).toBeLessThanOrEqual(2 - STUNT_CAMERA.controlBandUnits * (visUnits / STUNT_CAMERA.unitsPerScreen) + 1e-6);
  });

  describe('tall (Freestyle) panels', () => {
    const tallAt = { originX: 0, groundY: 0, maxHeight: 100 };
    const tall = panelGeometry(mkPanel(1, 90, 20, 'jump', ['hill']), -70, tallAt);
    const pane = { w: 1920, h: 1080 };
    it('classic panels never pan; a 70-unit drop does and pans from the start to the opening', () => {
      expect(aimNeedsPan(geom, [], pane)).toBe(false);
      expect(aimNeedsPan(tall, [90, 20, 20], pane)).toBe(true);
      const hs = [90, 20, 20];
      const atStart = frameAim(tall, hs, pane, 0), atOpening = frameAim(tall, hs, pane, 1);
      expect(atStart.zoom).toBe(STUNT_CAMERA.minZoom);
      expect(atStart.centerY).toBeLessThan(atOpening.centerY - 1000);
      const visH = pane.h / atStart.zoom;
      // the start height is in view at pan 0, the opening at pan 1
      expect(tall.groundY - 90 * tall.unitPx).toBeGreaterThan(atStart.centerY - visH / 2);
      expect(tall.groundY - 20 * tall.unitPx).toBeLessThan(atOpening.centerY + visH / 2);
      expect(tall.groundY - 20 * tall.unitPx).toBeGreaterThan(atOpening.centerY - visH / 2);
    });
    it('the pan clock rests on the start, glides to the opening, holds and glides back', () => {
      expect(aimPan(0)).toBe(0);
      expect(aimPan(AIM_PAN_SETTLED)).toBe(1);
      expect(aimPan(AIM_PAN_SETTLED + STUNT_CAMERA.panOpenHold / 2)).toBe(1);
      expect(aimPan(STUNT_CAMERA.panStartHold + STUNT_CAMERA.panMoveSec / 2)).toBeCloseTo(0.5);
    });
    it('the follow camera keeps a fast falling car inside the view', () => {
      let f = frameAim(tall, [90, 20, 20], pane, 0);
      const visH = pane.h / f.zoom;
      for (let i = 0; i <= 120; i++) {
        const car = { t: i / 60, x: f.centerX, y: tall.groundY - (90 - 70 * (i / 120) ** 2) * tall.unitPx, angle: 0, airborne: true, segment: 1 };
        f = frameFollow(car, tall, [90, 20, 20], pane, f, 1 / 60);
        expect(car.y).toBeGreaterThan(f.centerY - visH / 2);
        expect(car.y).toBeLessThan(f.centerY + visH / 2);
      }
    });
  });
});

describe('independent start gate', () => {
  const track = generateTrack(7, 'mid', { independent: true });
  const panel = track.panels.find((p) => p.index > 0 && p.entryFrom !== undefined)!;
  const g = panelGeometry(panel, 0, { originX: 3000, groundY: 0, maxHeight: 20, minHeight: 1 });
  it('has a start gate after the entry ramp, only on independent panels', () => {
    const sg = startGateOf(g)!;
    expect(sg).toBeDefined();
    expect(sg.h).toBe(panel.problem.eq.start);
    expect(sg.x1).toBeLessThanOrEqual(g.segments[0].x1);
    expect(sg.x1).toBeGreaterThan(g.segments[0].x1 - 100);
    expect(startGateOf(build(8, 8))).toBeUndefined();
  });
  it('aim: the view starts at the start gate (left edge a little before it, exit gate in view)', () => {
    const pane = { w: 960, h: 1080 };
    const sg = startGateOf(g)!, f = frameAim(g, [], pane);
    const left = f.centerX - pane.w / f.zoom / 2;
    expect(left).toBeLessThanOrEqual(sg.x0);
    expect(left).toBeGreaterThan(sg.x0 - Math.max(STUNT_CAMERA.gateLeftPad, STUNT_CAMERA.labelPadPx / f.zoom) - 1);
    expect(left).toBeGreaterThan(g.entryWallX);
  });
});
