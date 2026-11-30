/** Run plan: where the car is over time for a given answer. Pure; pass/crash decided up front. */
import { STUNT, STUNT_GEOM } from '../config';
import type { Answer, PanelGeometry, Panel, PathSample, RunPlan } from '../core/types';
import { FEATURE_GEOM } from './features';
import { PROBLEM_KINDS } from './problems';
import { STYLE_GEOM } from './styles';

interface Pose { x: number; y: number; angle: number; airborne: boolean }
interface Piece { seg: number; t0: number; dur: number; at(tau: number): Pose }

/** Seconds for the car to level out after landing a jump. */
const LAND_TAU = 0.07;

export interface RunOptions { carHalfLen?: number }

export function planRun(panel: Panel, geom: PanelGeometry, answer: Answer, opts: RunOptions = {}): RunPlan {
  const outcome = PROBLEM_KINDS[panel.problem.ask].evaluate(panel.problem, answer);
  const half = opts.carHalfLen ?? STUNT.carFitUnits * geom.unitPx * 1.4;
  const speed = STUNT_GEOM.speed;
  const up = geom.unitPx;
  const yOf = (h: number): number => geom.groundY - h * up;

  const pieces: Piece[] = [];
  let t = 0;
  const add = (seg: number, dur: number, at: Piece['at']): void => {
    if (dur <= 0) return;
    pieces.push({ seg, t0: t, dur, at });
    t += dur;
  };
  let landing: { t: number; angle: number } | null = null;
  const featureTimes: { segment: number; feature: NonNullable<PanelGeometry['segments'][number]['feature']>; enter: number; leave: number }[] = [];

  geom.segments.forEach((s, i) => {
    const len = s.x1 - s.x0;
    if (s.kind === 'entry' || s.kind === 'exit') {
      const startS = s.kind === 'entry' ? Math.min(len, half) : 0;
      add(i, (len - startS) / speed, (tau) => ({ x: s.x0 + startS + tau * speed, y: yOf(s.h0), angle: 0, airborne: false }));
    } else if (s.kind === 'feature' && s.feature) {
      const fg = FEATURE_GEOM[s.feature];
      const dur = fg.pathLength / (speed * fg.speed);
      const enter = t;
      add(i, dur, (tau) => {
        const u = tau / dur;
        const o = fg.offset(u);
        return { x: s.x0 + u * fg.length + o.dx, y: yOf(s.h0) - o.dyUp, angle: o.angle, airborne: fg.airborne(u) };
      });
      featureTimes.push({ segment: i, feature: s.feature, enter, leave: t });
    } else {
      const sg = STYLE_GEOM[geom.style];
      const span = { x0: s.x0, x1: s.x1, h0: s.h0, h1: s.h1, unitPx: up, groundY: geom.groundY };
      const dur = sg.duration(span, speed);
      add(i, dur, (tau) => sg.carPath(span, tau / dur, speed));
      if (geom.style === 'jump') landing = { t: t, angle: sg.carPath(span, 1, speed).angle };
    }
  });
  const driveEnd = t;
  const lastSeg = geom.segments.length - 1;
  const arrivalH = geom.segments[lastSeg].h1;

  if (outcome.pass) {
    const x0 = geom.exitWallX;
    const x1 = geom.exitWallX + geom.wallThick + STUNT_GEOM.passRunOn;
    add(lastSeg, (x1 - x0) / speed, (tau) => ({ x: x0 + tau * speed, y: yOf(arrivalH), angle: 0, airborne: false }));
  }

  const poseAt = (time: number): { pose: Pose; seg: number } => {
    let p = pieces[0];
    for (const q of pieces) { if (q.t0 <= time) p = q; else break; }
    const tau = Math.min(p.dur, Math.max(0, time - p.t0));
    const pose = p.at(tau);
    // After a jump the car settles level over a moment instead of snapping.
    if (landing && time > landing.t) pose.angle = landing.angle * Math.exp(-(time - landing.t) / LAND_TAU);
    return { pose, seg: p.seg };
  };

  const dt = 1 / STUNT_GEOM.sampleHz;
  const samples: PathSample[] = [];
  const mk = (time: number): PathSample => {
    const { pose, seg } = poseAt(time);
    return { t: time, x: pose.x, y: pose.y, angle: pose.angle, airborne: pose.airborne, segment: seg };
  };

  let end = t;
  let impact: RunPlan['impact'];
  if (!outcome.pass) {
    end = driveEnd;
    const wallX = geom.exitWallX - half;
    let hit = -1;
    for (let k = 0; k * dt <= driveEnd; k++) if (poseAt(k * dt).pose.x >= wallX) { hit = k; break; }
    if (hit > 0) {
      let a = (hit - 1) * dt;
      let b = hit * dt;
      for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (poseAt(m).pose.x >= wallX) b = m; else a = m; }
      end = b;
    }
  }

  for (let k = 0; k * dt < end - 1e-9; k++) samples.push(mk(k * dt));
  const final = mk(end);
  if (samples.length === 0 || end - samples[samples.length - 1].t > 1e-9) samples.push(final);

  if (!outcome.pass) {
    const e = 1e-3;
    const p0 = poseAt(Math.max(0, end - e)).pose;
    const p1 = poseAt(end).pose;
    const span = Math.min(e, end) || e;
    impact = { x: p1.x + half, y: p1.y, vx: (p1.x - p0.x) / span, vy: (p1.y - p0.y) / span, t: end };
  }

  // Unwrap rotation so it is continuous (a loop leaves the car at -2π, not 0).
  let turn = 0;
  for (let i = 1; i < samples.length; i++) {
    const raw = samples[i].angle;
    const prevRaw = samples[i - 1].angle - turn;
    turn += Math.round((prevRaw - raw) / (2 * Math.PI)) * 2 * Math.PI;
    samples[i] = { ...samples[i], angle: raw + turn };
  }

  return { outcome, samples, duration: end, impact, featureTimes };
}
