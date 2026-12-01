/**
 * Run plan: a small deterministic stunt sim of the car over the panel's ground (pure, fixed step).
 * The car drives fast, leaves the ground over crests and kicker lips, flies, bounces on hard landings, rides loops
 * and bounce pads. Pass/fail is decided up front by the problem kind; the geometry guarantees every route ends on
 * the flat exit platform at the arrival height, so the car meets the gate exactly there.
 * World px, y down; angles in Phaser convention (pitching up is negative).
 */
import { STUNT, STUNT_GEOM, STUNT_SILLY } from '../config';
import type { Answer, CarState, FeatureId, PanelGeometry, Panel, PathSample, Pt, RunPlan } from '../core/types';
import { PROBLEM_KINDS } from './problems';

export interface RunOptions {
  carHalfLen?: number;
  /** Ground speed at the start (a chained leg carries the previous panel's speed). */
  startSpeed?: number;
  /** Carry-over from the previous leg (its `exit`). Default: the geometry's `handover` (panels after the first), else a standing start. */
  startState?: CarState;
  /** Last panel of the track: after a pass the car lands on a flat finish run and rolls `passRunOn`. Default: a pass ends at the hand-over plane and returns `exit`. */
  final?: boolean;
  /** Isolated piece probe: record air transitions and stop when grounded past the piece. */
  probeEndX?: number;
  /** Super Silly Strong: scales cruise, kicker, boost, pad and cannon speeds (1 = normal play). */
  speedScale?: number;
  /** Super Silly Strong: a car that reaches the exit wall outside the opening bounces off it (no crash, the run goes on). */
  gateWall?: boolean;
  /** Super Silly Strong: world y of the top of the drawn exit pillar; above it the car sails over (no wall there). */
  gateWallTopY?: number;
  /** Super Silly Strong: a car with a little air near a loop is still caught into it. */
  loopCatch?: boolean;
}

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

const wrapPi = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export function carHalfLen(geom: PanelGeometry): number { return STUNT.carFitUnits * geom.unitPx * 1.4; }

export function planRun(panel: Panel, geom: PanelGeometry, answer: Answer, opts: RunOptions = {}): RunPlan {
  const outcome = PROBLEM_KINDS[panel.problem.ask].evaluate(panel.problem, answer);
  return simulate(geom, outcome, opts);
}

/**
 * Plain physics over the panel (no hidden forces). Pass: the car drives through the gate and on; crash: it stops at
 * the wall face. The layout (logic/geometry.ts) is planned around these flights, so the car is always back on its
 * wheels before a kicker, a loop and the gate.
 */
export function simulate(geom: PanelGeometry, outcome: RunPlan['outcome'], opts: RunOptions = {}): RunPlan {
  const half = opts.carHalfLen ?? carHalfLen(geom);
  const S = opts.speedScale ?? 1;
  const SP = S > 1 ? STUNT_SILLY.padOvershoot : 1; // Silly: pads / cannons launch harder than planned (unscaled velocity x overshoot)
  let padFlight = false; // airborne from a pad / cannon launch (Silly): sample times are stretched (slow motion)
  let tShift = 0;
  const loopTol = opts.loopCatch ? STUNT_SILLY.loopCatchX : 0;
  const wheel = half * G.wheelFrac;
  const exitSeg = geom.segments[geom.segments.length - 1];
  const exitY = geom.groundY - exitSeg.h1 * geom.unitPx;
  const plane = geom.exitWallX + geom.wallThick;
  const handOver = outcome.pass && !opts.final;
  // The geometry includes the pit and touchdown curve. Extend the far bank for the finish roll.
  const ground = new Ground(geom.ground.top, geom.ground.gaps, outcome.pass ? [{ x: plane + Math.max(1600, G.passRunOn + 400), y: exitY }] : []);
  const { loops, pads, kicks, slows } = geom.stunts;
  const flips = geom.stunts.flips ?? [];
  const boosts = geom.stunts.boosts ?? [];

  const segAt = (x: number): number => {
    let k = 0;
    geom.segments.forEach((s, i) => { if (x >= s.x0) k = i; });
    return k;
  };
  const start = opts.startState ?? geom.handover;
  const startX = geom.segments[0].x0 + Math.min(half, geom.segments[0].x1 - geom.segments[0].x0);
  const car: Car = start
    ? { x: start.x, y: start.y, vx: start.vx, vy: start.vy, speed: start.speed, angle: start.angle, air: start.airborne, land: 0 }
    : { x: startX, y: ground.at(startX)!.y, vx: 0, vy: 0, speed: opts.startSpeed ?? G.minSpeed, angle: 0, air: false, land: 0 };
  if (start && !start.airborne) { const gs = ground.at(car.x); if (gs) { car.y = gs.y; car.angle = gs.angle; } }
  const loopsDone = new Set<number>();
  const padsDone = new Set<number>();

  const dt = 1 / G.simHz;
  const entryLanding = geom.handover ? geom.segments[0].x0 : Infinity;
  const exitLanding = opts.final ? geom.ground.gaps.find(([a]) => a === geom.gate?.lipX)?.[1] ?? Infinity : Infinity;
  const groundAngle = (x: number, angle: number): number => {
    const settling = (x >= entryLanding && x < entryLanding + G.gjSettle)
      || (x >= exitLanding && x < exitLanding + G.gjSettle);
    // Ease the pose onto the short touchdown curve so the front wheel doesn't snap down onto the flat.
    return settling ? car.angle + wrapPi(angle - car.angle) * (1 - Math.exp(-dt / G.landTau)) : angle;
  };
  const sampleEvery = Math.max(1, Math.round(G.simHz / G.sampleHz));
  const samples: PathSample[] = [];
  const featureTimes: { segment: number; feature: FeatureId; enter: number; leave: number }[] = [];
  let t = 0;
  let step = 0;
  let pendingLand = 0;
  const wallFace = geom.exitWallX - half;
  const endX = outcome.pass ? (opts.final ? plane + G.passRunOn : plane) : Infinity;
  let impact: RunPlan['impact'];
  let exit: CarState | undefined;
  let prevCar: Car = { ...car };

  /** A rigid car over a dip (landing ramps, pool rims): lift it just enough that neither wheel is inside the ground. */
  const seatLift = (): number => {
    const cs = Math.cos(car.angle), sn = Math.sin(car.angle);
    let lift = 0;
    for (const o of [wheel, -wheel]) {
      const g = ground.at(car.x + o * cs);
      if (g) lift = Math.max(lift, car.y + o * sn - g.y);
    }
    return Math.min(lift, G.maxSeatLift);
  };

  const record = (force = false): void => {
    if (!force && (opts.probeEndX !== undefined || step % sampleEvery !== 0)) return;
    samples.push({ t: t + tShift, x: car.x, y: car.y - (car.air ? 0 : seatLift()), angle: car.angle, airborne: car.air, segment: segAt(car.x), ...(pendingLand > 0 ? { land: pendingLand } : {}) });
    pendingLand = 0;
  };

  const cruiseAt = (x: number): number => {
    const s = slows.find((z) => x >= z.x0 && x <= z.x1);
    return G.cruise * S * (s ? s.factor : 1);
  };

  /** Drive once around a loop (scripted: the ring is not part of the ground polyline). */
  const rideLoop = (lp: { x: number; y: number; r: number }): void => {
    const v = Math.max(car.speed, G.loopMinSpeed);
    // Energy based: speed follows the height above the loop's bottom (slow at the top, fast again coming down).
    const slow = 1 - G.loopTopFrac * G.loopTopFrac;
    let phi = 0;
    while (phi < 2 * Math.PI) {
      const hFrac = (1 - Math.cos(phi)) / 2; // 0 at the bottom, 1 at the top
      phi = Math.min(2 * Math.PI, phi + ((v * Math.sqrt(1 - slow * hFrac)) / lp.r) * dt);
      car.x = lp.x + lp.r * Math.sin(phi);
      car.y = lp.y - lp.r * (1 - Math.cos(phi));
      car.angle = -phi;
      t += dt; step++;
      record();
    }
    car.x = lp.x; car.y = lp.y; car.angle = -2 * Math.PI; car.speed = v;
  };

  /** True when the body (centre or either wheel) is inside the ground at the car's pose. */
  const buried = (): boolean => {
    const cs = Math.cos(car.angle), sn = Math.sin(car.angle);
    for (const o of [0, wheel, -wheel]) {
      const g = ground.at(car.x + o * cs);
      if (g && car.y + o * sn >= g.y) return true;
    }
    return false;
  };

  /** Hand-over: stop exactly on the plane (interpolated within the step) and hand the state to the next leg. */
  const crossPlane = (): boolean => {
    if (!(handOver && car.x >= plane && prevCar.x < plane)) return false;
    const f = (plane - prevCar.x) / (car.x - prevCar.x);
    const lerp = (p: number, q: number): number => p + (q - p) * f;
    car.x = plane; car.y = lerp(prevCar.y, car.y); car.vx = lerp(prevCar.vx, car.vx); car.vy = lerp(prevCar.vy, car.vy);
    car.angle = lerp(prevCar.angle, car.angle); car.speed = lerp(prevCar.speed, car.speed);
    car.air = prevCar.air;
    t += dt * f; step++;
    pendingLand = 0;
    record(true);
    exit = { x: car.x, y: car.y, vx: car.vx, vy: car.vy, angle: wrapPi(car.angle), airborne: car.air, speed: car.speed };
    return true;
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
      impact = { x: geom.exitWallX, y: car.y, vx: car.air ? car.vx : car.speed * Math.cos(car.angle), vy: car.air ? car.vy : car.speed * Math.sin(car.angle), t: t + tShift };
      break;
    }
    if (car.x >= endX) break;
    if (opts.probeEndX !== undefined && car.x >= opts.probeEndX && !car.air) break;
    const prev = { ...car };
    prevCar = prev;
    const wasAir = car.air;
    if (!car.air) padFlight = false;

    if (!car.air) {
      const here = ground.at(car.x);
      const ang = here ? here.angle : 0;
      // Loops and pads trigger from the ground.
      const lpI = loops.findIndex((lp, i) => !loopsDone.has(i) && car.x >= lp.x && car.x < lp.x + Math.max(40, loopTol));
      if (lpI >= 0) { loopsDone.add(lpI); rideLoop(loops[lpI]); continue; }
      const pdI = pads.findIndex((pd, i) => !padsDone.has(i) && car.x + car.speed * dt >= pd.x0 && car.x <= pd.x1);
      if (pdI >= 0) {
        padsDone.add(pdI);
        // Spring from the pad's first x exactly (the landing ground is planned from that flight).
        car.x = Math.max(car.x, pads[pdI].x0); { const gp = ground.at(car.x); if (gp) car.y = gp.y; }
        car.air = true; car.vx = (pads[pdI].vx ?? G.cruise * G.padVx) * SP; car.vy = -pads[pdI].vy * SP;
        padFlight = S > 1;
        record(true);
        continue;
      }
      // Speed: motor toward cruise, slopes help or slow a little, kickers set the exact launch speed.
      const kick = kicks.find((k) => car.x >= k.x0 && car.x <= k.x1);
      const boost = boosts.find((z) => car.x >= z.x0 && car.x <= z.x1);
      if (kick) car.speed = kick.speed * S;
      else if (boost) car.speed = boost.speed * S;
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
      if (!next || lip || ballisticY < next.y - G.crestClearance) {
        // Off a kicker lip the car leaves with exactly the planned velocity (the flight its landing was shaped for).
        const exact = lip && kick.vx !== undefined && kick.vy !== undefined;
        car.air = true; car.vx = exact ? kick.vx! * S : vx; car.vy = exact ? kick.vy! * S : vy;
        if (exact) {
          // Leave from the lip itself, then fly the rest of this step (so the planned flight is hit to the pixel).
          const lipG = ground.at(kick.x1);
          const rest = Math.max(0, (nx - kick.x1) / Math.max(1, vx));
          car.x = kick.x1 + car.vx * rest;
          car.y = (lipG ? lipG.y : car.y) + car.vy * rest + 0.5 * G.gravity * rest * rest;
          car.vy += G.gravity * rest;
        } else { car.x = nx; car.y = car.y + vy * dt; }
        record(true);
      } else if (opts.gateWall && car.y - next.y > STUNT_SILLY.wallRiseUnits * geom.unitPx) {
        // Silly: a sudden tall rise is a wall, not a ramp: bounce off it instead of popping to the top.
        car.air = true; car.vx = -car.speed * STUNT_SILLY.wallRestitution; car.vy = -Math.abs(car.speed) * STUNT_SILLY.wallKeepVy * 0.2;
        car.speed = G.minSpeed; pendingLand = 0.6;
        record(true);
      } else {
        car.x = nx; car.y = next.y; car.angle = groundAngle(nx, next.angle);
      }
    } else {
      // ------------------------------------------------ airborne
      // Exact constant-acceleration step: the planned flights (launch speed solved on paper) are hit exactly.
      if (padFlight) tShift += dt * (1 / STUNT_SILLY.padSlowmo - 1);
      car.x += car.vx * dt;
      car.y += car.vy * dt + 0.5 * G.gravity * dt * dt;
      car.vy += G.gravity * dt;
      if (opts.gateWall && car.vx > 0 && car.x >= wallFace && car.x < plane) {
        const floorY = geom.groundY - outcome.opening * geom.unitPx;
        const drawn = opts.gateWallTopY === undefined || car.y > opts.gateWallTopY;
        if (drawn && (car.y > floorY + STUNT_SILLY.gateSlackPx || car.y < floorY - geom.openingPx - STUNT_SILLY.gateSlackPx)) {
          car.x = wallFace - 0.5; car.vx = -car.vx * STUNT_SILLY.wallRestitution; car.vy *= STUNT_SILLY.wallKeepVy;
          pendingLand = 0.6;
        }
      }
      if (crossPlane()) break;
      const velAng = Math.atan2(car.vy, car.vx);
      // The nose follows the flight; close to the ground the car levels out to the slope it lands on (no wheel digs in).
      let target = velAng, tau = G.airTurnTau;
      const below = ground.at(car.x);
      if (below && car.vy > 1) {
        const w = Math.min(1, Math.max(0, 1 - (below.y - car.y) / car.vy / G.levelSec));
        target = velAng + wrapPi(below.angle - velAng) * w;
        tau = G.airTurnTau + (G.landTau - G.airTurnTau) * w;
      }
      car.angle += wrapPi(target - car.angle) * (1 - Math.exp(-dt / tau));
      // Flying over a loop (or a pad) is a stunt of its own: it no longer triggers after landing.
      if (loopTol) {
        // Silly mode: low enough over a loop's entry, the car is caught into the loop instead of skipping it.
        const lpA = loops.findIndex((lp, i) => !loopsDone.has(i) && car.x >= lp.x - loopTol && car.x <= lp.x + loopTol && car.y >= lp.y - STUNT_SILLY.loopCatchY);
        if (lpA >= 0) {
          const lp = loops[lpA];
          loopsDone.add(lpA);
          car.speed = Math.max(G.minSpeed, Math.hypot(car.vx, car.vy)); car.x = lp.x; car.y = lp.y; car.angle = 0; car.air = false;
          record(true);
          rideLoop(lp);
          continue;
        }
      }
      loops.forEach((lp, i) => { if (car.x >= lp.x + loopTol) loopsDone.add(i); });
      if (S > 1) {
        // Silly: a car that reaches a pad / cannon airborne is fired from it just like a grounded one: snapped onto the pad when low over it, kicked in place when flying high above it.
        const pdA = pads.findIndex((pd, i) => {
          if (padsDone.has(i) || car.x < pd.x0 || prev.x > pd.x1) return false;
          const gp = ground.at(Math.min(Math.max(car.x, pd.x0), pd.x1));
          return !!gp && car.y >= gp.y - STUNT_SILLY.padReachY;
        });
        if (pdA >= 0) {
          const pd = pads[pdA];
          padsDone.add(pdA);
          const gp = ground.at(Math.max(prev.x, pd.x0));
          if (gp && car.y >= gp.y - STUNT_SILLY.padCatchY) { car.x = Math.max(prev.x, pd.x0); car.y = gp.y; }
          car.vx = (pd.vx ?? G.cruise * G.padVx) * SP; car.vy = -pd.vy * SP;
          padFlight = true;
          record(true);
          continue;
        }
      }
      pads.forEach((pd, i) => { if (car.x > pd.x1) padsDone.add(i); });
      const gr = ground.at(car.x);
      if (gr && (car.y >= gr.y || (car.vy > 0 && buried()))) {
        const tx = Math.cos(gr.angle), ty = Math.sin(gr.angle);
        const nX = ty, nY = -tx; // ground normal (up)
        const vt = car.vx * tx + car.vy * ty;
        const vn = car.vx * nX + car.vy * nY; // negative = into the ground
        car.y = gr.y;
        pendingLand = Math.min(1, Math.abs(vn) / (G.bounceVn * 3));
        if (vn >= 0) {
          // Ground rose into a car moving away from it: just ride it.
          car.air = false; car.speed = Math.max(G.minSpeed, Math.min(G.landSpeedCap * S, vt)); car.angle = groundAngle(car.x, gr.angle); pendingLand = 0;
        } else if (-vn > G.bounceVn) {
          // Bounce: keep the slide, flip and damp the hit.
          car.vx = vt * tx - vn * G.restitution * nX;
          car.vy = vt * ty - vn * G.restitution * nY;
          car.y = gr.y - 0.5;
        } else {
          car.air = false; car.speed = Math.max(G.minSpeed, Math.min(G.landSpeedCap * S, vt)); car.angle = groundAngle(car.x, gr.angle);
        }
      }
      if (car.y > geom.groundY + 4000) break; // safety: never fall forever
    }
    if (crossPlane()) break;
    t += dt; step++;
    if (car.air !== wasAir) record(true); else record();
  }
  if (!exit) record(true);

  // Feature enter/leave times from the samples.
  geom.segments.forEach((s, i) => {
    if (s.kind !== 'feature' || !s.feature) return;
    const inside = samples.filter((p) => p.x >= s.x0 && p.x <= s.x1);
    if (inside.length) featureTimes.push({ segment: i, feature: s.feature, enter: inside[0].t, leave: inside[inside.length - 1].t });
  });

  // Flip ramps: one backflip between takeoff and touchdown (extra `spin`, the real angle is untouched).
  for (const f of flips) {
    const i0 = samples.findIndex((p) => p.airborne && p.x >= f.lipX - 1e-6);
    if (i0 < 0) continue;
    let i1 = samples.findIndex((p, i) => i > i0 && (!p.airborne || p.land !== undefined));
    if (i1 < 0) i1 = samples.length - 1;
    const t0 = samples[i0].t, span = Math.max(1e-6, samples[i1].t - t0);
    for (let i = i0; i < samples.length; i++) {
      const u = Math.min(1, Math.max(0, ((samples[i].t - t0) / span - 0.08) / 0.84));
      samples[i] = { ...samples[i], spin: -2 * Math.PI * u * u * (3 - 2 * u) };
    }
  }

  // Unwrap rotation so it stays continuous (a loop leaves the car at -2π, not 0).
  let turn = 0;
  for (let i = 1; i < samples.length; i++) {
    const raw = samples[i].angle;
    const prev = samples[i - 1].angle - turn;
    turn += Math.round((prev - raw) / (2 * Math.PI)) * 2 * Math.PI;
    samples[i] = { ...samples[i], angle: raw + turn };
  }

  return { outcome, samples, duration: samples[samples.length - 1].t, impact, featureTimes, ...(exit ? { exit } : {}) };
}
