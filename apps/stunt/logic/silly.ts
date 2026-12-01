/**
 * Super Silly Strong replay (pure): the solved track driven at extra-high speed, leg by leg, with the plain stunt
 * simulator and a speed scale. A leg that does not make it to its gate (fell off, never got there) is reset onto the
 * track at the last good spot and run again at a slightly lower scale; after a few resets the panel restarts from its
 * entry at normal speed, which is the plain pass. So a run always ends at the finish. Nothing here randomises.
 */
import { STUNT_GEOM, STUNT_SILLY } from '../config';
import type { CarState, PanelGeometry, PathSample, RunPlan } from '../core/types';
import { simulate } from './run';

export interface SillyHost {
  geoms: readonly PanelGeometry[];
  /** The solved outcome of each panel (all passes). */
  outcomes: readonly RunPlan['outcome'][];
  /** Where the car waits on panel i's entry flat. */
  rest(i: number): CarState;
  /** World y of the top of panel i's drawn exit pillar (above it the car is not blocked). */
  wallTopY?(i: number): number;
}

export interface SillyAttempt {
  index: number;
  scale: number;
  /** The run to show: a fall is cut once the car is well below the ground. */
  samples: PathSample[];
  duration: number;
  /** The full planned run, for the verdict. */
  plan: RunPlan;
}

export type SillyVerdict =
  | { kind: 'next' }
  | { kind: 'done' }
  | { kind: 'retry'; spot: { x: number; y: number }; scale: number };

export class SillyDriver {
  private i = 0;
  private state: CarState | undefined;
  private fails = 0;
  private scale: number = STUNT_SILLY.speedScale;
  private ended = false;

  constructor(private readonly host: SillyHost) { this.state = host.rest(0); }

  get legIndex(): number { return this.i; }
  get finished(): boolean { return this.ended; }
  get resets(): number { return this.totalResets; }
  private totalResets = 0;

  attempt(): SillyAttempt {
    const g = this.host.geoms[this.i];
    const last = this.i === this.host.geoms.length - 1;
    const plan = simulate(g, this.host.outcomes[this.i], { startState: this.state, final: last, speedScale: this.scale, gateWall: true, loopCatch: true, ...(this.host.wallTopY ? { gateWallTopY: this.host.wallTopY(this.i) } : {}) });
    const floor = g.groundY + STUNT_SILLY.fallShowPx;
    let n = plan.samples.length;
    const fell = plan.samples.findIndex((p) => p.y > floor);
    if (fell >= 0) n = fell + 1;
    const cap = plan.samples.findIndex((p) => p.t > STUNT_SILLY.maxAttemptSec);
    if (cap >= 0 && !this.reached(plan, last, g)) n = Math.min(n, cap);
    const samples = plan.samples.slice(0, Math.max(2, n));
    return { index: this.i, scale: this.scale, samples, duration: samples[samples.length - 1].t, plan };
  }

  private reached(plan: RunPlan, last: boolean, g: PanelGeometry): boolean {
    if (!last) return !!plan.exit;
    const end = g.exitWallX + g.wallThick + STUNT_GEOM.passRunOn;
    return plan.samples[plan.samples.length - 1].x >= end - 1;
  }

  /** What happens after the attempt has been shown. */
  settle(a: SillyAttempt): SillyVerdict {
    const g = this.host.geoms[this.i];
    const last = this.i === this.host.geoms.length - 1;
    if (this.reached(a.plan, last, g)) {
      if (last) { this.ended = true; return { kind: 'done' }; }
      this.i++; this.fails = 0; this.scale = STUNT_SILLY.speedScale; this.state = a.plan.exit;
      return { kind: 'next' };
    }
    this.fails++; this.totalResets++;
    if (this.fails >= STUNT_SILLY.restartAfter) {
      // Back to the panel's entry at normal speed: the plain pass.
      this.scale = 1; this.state = this.host.rest(this.i);
      return { kind: 'retry', spot: { x: this.state.x, y: this.state.y }, scale: 1 };
    }
    this.scale = Math.max(1, this.scale * STUNT_SILLY.scaleDecay);
    this.state = this.spotState(a, g);
    return { kind: 'retry', spot: { x: this.state.x, y: this.state.y }, scale: this.scale };
  }

  /** The last good place on the ground (a little behind where the car left it), as a rolling start. */
  private spotState(a: SillyAttempt, g: PanelGeometry): CarState {
    const ground = a.plan.samples.filter((p) => !p.airborne && p.x >= g.segments[0].x0);
    const lastGround = ground[ground.length - 1];
    const rest = this.host.rest(this.i);
    if (!lastGround) return rest;
    const want = lastGround.x - STUNT_SILLY.resetBackPx;
    const spot = [...ground].reverse().find((p) => p.x <= want);
    if (!spot || spot.x < rest.x) return rest;
    return { x: spot.x, y: spot.y, vx: STUNT_GEOM.minSpeed * Math.cos(spot.angle), vy: STUNT_GEOM.minSpeed * Math.sin(spot.angle), angle: spot.angle, airborne: false, speed: STUNT_GEOM.minSpeed };
  }
}
