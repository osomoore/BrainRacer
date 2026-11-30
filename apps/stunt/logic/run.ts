/**
 * Run plan: a small deterministic stunt sim of the car over the panel's ground (pure, fixed step).
 * The car drives fast, leaves the ground over crests and kicker lips, flies, bounces on hard landings, rides loops
 * and bounce pads. Pass/fail is decided up front by the problem kind; the geometry guarantees every route ends on
 * the flat exit platform at the arrival height, so the car meets the gate exactly there.
 * World px, y down; angles in Phaser convention (pitching up is negative).
 */
import { STUNT, STUNT_GEOM } from '../config';
import type { Answer, FeatureId, PanelGeometry, Panel, PathSample, Pt, RunPlan } from '../core/types';
import { PROBLEM_KINDS } from './problems';

export interface RunOptions { carHalfLen?: number }

const G = STUNT_GEOM;

/** Ground lookup over a polyline with gaps. */
export class Ground {
  private readonly pts: Pt[];
  constructor(top: readonly Pt[], private readonly gaps: readonly [number, number][], extra: Pt[] = []) {
    this.pts = [...top, ...extra].filter((p, i, a) => i === 0 || p.x > a[i - 1].x - 1e-9);
  }

  inGap(x: number): boolean { return this.gaps.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6); }

  /** Ground y and slope angle at x, or null over a gap or outside the track. */
  at(x: number): { y: number; angle: number } | null {
    const p = this.pts;
    if (x < p[0].x || x > p[p.length - 1].x || this.inGap(x)) return null;
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].x <= x) lo = m; else hi = m; }
    const a = p[lo], b = p[hi];
    const dx = b.x - a.x;
    if (dx < 1e-9) return { y: Math.min(a.y, b.y), angle: 0 };
    const u = (x - a.x) / dx;
    return { y: a.y + (b.y - a.y) * u, angle: Math.atan2(b.y - a.y, dx) };
  }
}

interface Car {
  x: number; y: number; vx: number; vy: number; speed: number; angle: number;
  air: boolean; land: number;
}

export function planRun(panel: Panel, geom: PanelGeometry, answer: Answer, opts: RunOptions = {}): RunPlan {
  const outcome = PROBLEM_KINDS[panel.problem.ask].evaluate(panel.problem, answer);
  const half = opts.carHalfLen ?? STUNT.carFitUnits * geom.unitPx * 1.4;
  const exitSeg = geom.segments[geom.segments.length - 1];
  const exitY = geom.groundY - exitSeg.h1 * geom.unitPx;
  const runOnEnd = geom.exitWallX + geom.wallThick + G.passRunOn + half;
  const ground = new Ground(geom.ground.top, geom.ground.gaps, outcome.pass ? [{ x: runOnEnd + 400, y: exitY }] : []);
  const { loops, pads, kicks, slows } = geom.stunts;

  const segAt = (x: number): number => {
    let k = 0;
    geom.segments.forEach((s, i) => { if (x >= s.x0) k = i; });
    return k;
  };
  const startX = geom.segments[0].x0 + Math.min(half, geom.segments[0].x1 - geom.segments[0].x0);
  const g0 = ground.at(startX)!;
  const car: Car = { x: startX, y: g0.y, vx: 0, vy: 0, speed: G.minSpeed, angle: 0, air: false, land: 0 };
  const loopsDone = new Set<number>();
  const rescued = new Set<number>();
  const padsDone = new Set<number>();

  const dt = 1 / G.simHz;
  const sampleEvery = Math.max(1, Math.round(G.simHz / G.sampleHz));
  const samples: PathSample[] = [];
  const featureTimes: { segment: number; feature: FeatureId; enter: number; leave: number }[] = [];
  let t = 0;
  let step = 0;
  let pendingLand = 0;
  const wallFace = geom.exitWallX - half;
  const settleX = exitSeg.x0 + (exitSeg.x1 - exitSeg.x0) * G.settleFrac - half;
  const endX = outcome.pass ? geom.exitWallX + geom.wallThick + G.passRunOn : Infinity;
  let impact: RunPlan['impact'];

  const record = (force = false): void => {
    if (!force && step % sampleEvery !== 0) return;
    samples.push({ t, x: car.x, y: car.y, angle: car.angle, airborne: car.air, segment: segAt(car.x), ...(pendingLand > 0 ? { land: pendingLand } : {}) });
    pendingLand = 0;
  };

  const cruiseAt = (x: number): number => {
    const s = slows.find((z) => x >= z.x0 && x <= z.x1);
    return G.cruise * (s ? s.factor : 1);
  };

  /** Drive once around a loop (scripted: the ring is not part of the ground polyline). */
  const rideLoop = (lp: { x: number; y: number; r: number }): void => {
    const v = Math.max(car.speed, G.loopMinSpeed);
    const total = (2 * Math.PI * lp.r) / v;
    for (let tau = dt; tau <= total + 1e-9; tau += dt) {
      const phi = (tau / total) * 2 * Math.PI;
      car.x = lp.x + lp.r * Math.sin(phi);
      car.y = lp.y - lp.r * (1 - Math.cos(phi));
      car.angle = -phi;
      t += dt; step++;
      record();
    }
    car.x = lp.x; car.y = lp.y; car.angle = -2 * Math.PI; car.speed = v;
  };

  const maxSteps = G.simHz * 40;
  record(true);
  while (step < maxSteps) {
    // ------------------------------------------------ crash / finish checks
    if (!outcome.pass && car.x >= wallFace) {
      car.x = wallFace;
      const gw = ground.at(car.x);
      if (gw && !car.air) car.y = gw.y;
      if (samples.length) samples[samples.length - 1] = { ...samples[samples.length - 1], x: Math.min(samples[samples.length - 1].x, wallFace) };
      impact = { x: geom.exitWallX, y: car.y, vx: car.air ? car.vx : car.speed * Math.cos(car.angle), vy: car.air ? car.vy : car.speed * Math.sin(car.angle), t };
      break;
    }
    if (car.x >= endX) break;

    if (!car.air) {
      const here = ground.at(car.x);
      const ang = here ? here.angle : 0;
      // Loops and pads trigger from the ground.
      const lpI = loops.findIndex((lp, i) => !loopsDone.has(i) && car.x >= lp.x && car.x < lp.x + 40);
      if (lpI >= 0) { loopsDone.add(lpI); rideLoop(loops[lpI]); continue; }
      const pdI = pads.findIndex((pd, i) => !padsDone.has(i) && car.x >= pd.x0 && car.x <= pd.x1);
      if (pdI >= 0) {
        padsDone.add(pdI);
        car.air = true; car.vx = G.cruise * G.padVx; car.vy = -pads[pdI].vy;
        continue;
      }
      // Speed: motor toward cruise, slopes help or slow a little, kickers set the exact launch speed.
      const kick = kicks.find((k) => car.x >= k.x0 && car.x <= k.x1);
      if (kick) car.speed = kick.speed;
      else {
        const target = cruiseAt(car.x);
        const dv = target - car.speed;
        car.speed += Math.sign(dv) * Math.min(Math.abs(dv), G.accel * dt);
        // Downhill (angle > 0, y down) speeds up, uphill slows a little.
        car.speed = Math.max(G.minSpeed, car.speed + G.gravity * G.slopeGain * Math.sin(ang) * dt);
      }
      const vx = car.speed * Math.cos(ang), vy = car.speed * Math.sin(ang);
      const nx = car.x + vx * dt;
      const ballisticY = car.y + vy * dt + 0.5 * G.gravity * dt * dt;
      const next = ground.at(nx);
      // Leave the ground over a gap, off a kicker lip, or where the ground falls away faster than gravity.
      const lip = kick && nx > kick.x1;
      if (!next || lip || ballisticY < next.y - 0.75) {
        car.air = true; car.vx = vx; car.vy = vy;
        car.x = nx; car.y = car.y + vy * dt;
      } else {
        car.x = nx; car.y = next.y; car.angle = next.angle;
      }
    } else {
      // ------------------------------------------------ airborne
      const nearLoop = loops.some((lp, i) => !loopsDone.has(i) && car.x > lp.x - G.loopSettle && car.x < lp.x);
      // Settle zone: the last part of the landing platform pulls the car down so it meets the gate on its wheels.
      const settle = car.x > settleX;
      // Land before a kicker (so it can launch the car properly) instead of flying past it.
      const nearKick = kicks.some((k) => car.x > k.x0 - G.kickSettle && car.x < k.x0);
      car.vy += G.gravity * (settle ? G.settleGravity : nearLoop || nearKick ? 3 : 1) * dt;
      // Safety: a car over a gap that would fall short of the far edge gets aimed onto it (once per gap).
      for (let gi = 0; gi < geom.ground.gaps.length; gi++) {
        const [a, b] = geom.ground.gaps[gi];
        if (rescued.has(gi) || car.x <= a || car.x >= b || car.vx <= 0) continue;
        const far = ground.at(b + 24);
        if (!far) continue;
        const tt = (b + 24 - car.x) / car.vx;
        if (car.y + car.vy * tt + 0.5 * G.gravity * tt * tt > far.y - 2) {
          rescued.add(gi);
          car.vy = (far.y - 40 - car.y - 0.5 * G.gravity * tt * tt) / tt;
        }
      }
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      const velAng = Math.atan2(car.vy, car.vx);
      car.angle += (velAng - car.angle) * (1 - Math.exp(-dt / G.airTurnTau));
      // Flying over a loop (or a pad) is a stunt of its own: it no longer triggers after landing.
      loops.forEach((lp, i) => { if (car.x >= lp.x) loopsDone.add(i); });
      pads.forEach((pd, i) => { if (car.x > pd.x1) padsDone.add(i); });
      const gr = ground.at(car.x);
      if (gr && car.y >= gr.y) {
        const tx = Math.cos(gr.angle), ty = Math.sin(gr.angle);
        const nX = ty, nY = -tx; // ground normal (up)
        const vt = car.vx * tx + car.vy * ty;
        const vn = car.vx * nX + car.vy * nY; // negative = into the ground
        car.y = gr.y;
        pendingLand = Math.min(1, Math.abs(vn) / (G.bounceVn * 3));
        if (vn >= 0) {
          // Ground rose into a car moving away from it: just ride it.
          car.air = false; car.speed = Math.max(G.minSpeed, vt); car.angle = gr.angle; pendingLand = 0;
        } else if (-vn > G.bounceVn && car.x < settleX) {
          // Bounce: keep the slide, flip and damp the hit.
          car.vx = vt * tx - vn * G.restitution * nX;
          car.vy = vt * ty - vn * G.restitution * nY;
          car.y = gr.y - 0.5;
        } else {
          car.air = false; car.speed = Math.max(G.minSpeed, vt); car.angle = gr.angle;
        }
      }
      if (car.y > geom.groundY + 4000) break; // safety: never fall forever
    }
    t += dt; step++;
    record();
  }
  record(true);

  // Feature enter/leave times from the samples.
  geom.segments.forEach((s, i) => {
    if (s.kind !== 'feature' || !s.feature) return;
    const inside = samples.filter((p) => p.x >= s.x0 && p.x <= s.x1);
    if (inside.length) featureTimes.push({ segment: i, feature: s.feature, enter: inside[0].t, leave: inside[inside.length - 1].t });
  });

  // Unwrap rotation so it stays continuous (a loop leaves the car at -2π, not 0).
  let turn = 0;
  for (let i = 1; i < samples.length; i++) {
    const raw = samples[i].angle;
    const prev = samples[i - 1].angle - turn;
    turn += Math.round((prev - raw) / (2 * Math.PI)) * 2 * Math.PI;
    samples[i] = { ...samples[i], angle: raw + turn };
  }

  return { outcome, samples, duration: samples[samples.length - 1].t, impact, featureTimes };
}
