/** Playback of a Super Silly Strong run: walks the driver's attempts in time and reports what happened (no Phaser). */
import type { PathSample } from '../core/types';
import { SillyDriver, type SillyAttempt } from '../logic/silly';

export type SillyEvent =
  | { kind: 'leg'; index: number }
  | { kind: 'reset'; index: number }
  | { kind: 'done' };

export interface SillyStep { sample: PathSample; attempt: SillyAttempt; events: SillyEvent[] }

export class SillyPlayback {
  attempt: SillyAttempt;
  private t = 0;
  constructor(private readonly driver: SillyDriver) { this.attempt = driver.attempt(); }

  get index(): number { return this.attempt.index; }

  /** Last sample at or before the playback time. */
  private at(): PathSample {
    const s = this.attempt.samples;
    let lo = 0, hi = s.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m].t <= this.t) lo = m; else hi = m - 1; }
    return s[lo];
  }

  /** The first pose of the current attempt (where the car waits after a reset). */
  first(): PathSample { return this.attempt.samples[0]; }

  tick(dt: number): SillyStep {
    this.t += dt;
    const events: SillyEvent[] = [];
    if (this.t >= this.attempt.duration) {
      const last = this.attempt.samples[this.attempt.samples.length - 1];
      const prev = this.attempt;
      const v = this.driver.settle(prev);
      if (v.kind === 'done') { events.push({ kind: 'done' }); return { sample: last, attempt: prev, events }; }
      this.attempt = this.driver.attempt();
      this.t = 0;
      events.push(v.kind === 'next' ? { kind: 'leg', index: this.attempt.index } : { kind: 'reset', index: this.attempt.index });
    }
    return { sample: this.at(), attempt: this.attempt, events };
  }
}
