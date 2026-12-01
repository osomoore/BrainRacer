/**
 * Car + crash playground. `stunt.html?dev=CarCrash[&model=2][&jump=1][&fast=1][&freezeAt=0.25][&zoom=1.6]`
 * Keys: M = next model, J = toggle crash mid-jump (tilted), 1/2 = slow/fast impact, Space = restart the cycle.
 * `startX` starts the run closer to the wall. `freezeAt` (sim seconds): pause the scene that long after the impact, so a screenshot can catch a scatter frame.
 */
import Phaser from 'phaser';
import { createStuntCar } from '../art/car';
import { STUNT, STUNT_CAR } from '../config';
import type { StuntCar } from '../core/runtime';
import type { PathSample } from '../core/types';

const MODELS: { name: string; set: Record<string, string> }[] = [
  { name: 'default sports car', set: {} },
  { name: 'monster-wheel jeep', set: { body: 'body.jeep', wheels: 'wheels.monster', springs: 'springs.lifted', paint: 'paint.green', bumpers: 'bumpers.pusher', extra: 'extra.winch' } },
  { name: 'rainbow car', set: { body: 'body.car', paint: 'paint.rainbow', shape: 'shape.round', wheels: 'wheels.racing', extra: 'extra.spoiler' } },
  { name: 'van with rocket', set: { body: 'body.van', paint: 'paint.red', extra: 'extra.rocket', engine: 'engine.turbo', bumpers: 'bumpers.big' } },
  { name: 'pickup with floats', set: { body: 'body.truck', paint: 'paint.yellow', extra: 'extra.floats', wheels: 'wheels.snow', springs: 'springs.bouncy', bumpers: 'bumpers.rubber' } },
];

const FLOOR_Y = 900;
const WALL_X = 1400;
let START_X = 520;
const SPEEDS = [520, 900];
const AIR_T = 0.7;
const JUMP_VY = -900;

type Phase = 'park' | 'drive' | 'scatter' | 'reassemble';

export default class CarCrash extends Phaser.Scene {
  private car!: StuntCar;
  private mi = 0;
  private speedIx = 0;
  private jump = false;
  private phase: Phase = 'park';
  private t = 0;
  private label!: Phaser.GameObjects.Text;
  private freezeAt = -1;
  private halfLen = 130;
  /** Completed crash cycles (read by tests / screenshots). */
  cycles = 0;

  constructor() { super('CarCrash'); }

  create(): void {
    const q = new URLSearchParams(location.search);
    this.jump = q.get('jump') === '1';
    this.speedIx = q.get('fast') === '1' ? 1 : 0;
    this.freezeAt = q.has('freezeAt') ? Number(q.get('freezeAt')) : -1;
    const want = Number(q.get('model'));
    if (Number.isFinite(want) && q.has('model')) this.mi = ((Math.round(want) % MODELS.length) + MODELS.length) % MODELS.length;
    if (q.has('startX')) START_X = Number(q.get('startX'));
    const zoom = Number(q.get('zoom') ?? 1.6);
    this.cameras.main.setZoom(zoom).centerOn(960, 700).setBackgroundColor('#8fd3ff');

    const fit = STUNT.carFitUnits * STUNT.unitPx; // the default van is this tall; every model uses the same world scale (STUNT_CAR.worldScale)
    this.add.rectangle(960, FLOOR_Y + 80, 3000, 160, 0x6b8f3a).setDepth(1);
    this.add.rectangle(960, FLOOR_Y + 5, 3000, 10, 0x3f5d22).setDepth(2);
    this.add.rectangle(WALL_X + 30, FLOOR_Y - 260, 60, 520, 0xb06a3b).setDepth(3).setStrokeStyle(4, 0x5a3318);
    // Guide band: the default van is exactly this tall; sports car / pickup differ, accessories stick out, wheels sit on the floor.
    this.add.rectangle(960, FLOOR_Y - fit / 2, 3000, fit, 0xffffff, 0.22).setDepth(0);
    this.add.rectangle(960, FLOOR_Y - fit, 3000, 3, 0xff3b6b, 0.8).setDepth(0);
    this.label = this.add.text(960, 420, '', { fontSize: `${Math.round(40 / zoom)}px`, color: '#1b1b3a', fontStyle: 'bold', backgroundColor: '#ffffffcc', padding: { x: 10, y: 4 } }).setOrigin(0.5, 0).setDepth(200);

    if (q.get('lineup') === '1') {
      // Every model parked side by side at one scale: wheels on the floor line.
      this.cameras.main.setZoom(1).centerOn(960, 700);
      for (const [i, m] of MODELS.entries()) createStuntCar(this, { model: m.set, fitHeight: fit }).park(260 + i * 350, FLOOR_Y);
    }
    this.car = createStuntCar(this, { model: MODELS[this.mi].set, fitHeight: fit });
    const k = this.input.keyboard!;
    k.on('keydown-M', () => { this.mi = (this.mi + 1) % MODELS.length; this.car.setModel(MODELS[this.mi].set); this.restart(); });
    k.on('keydown-J', () => { this.jump = !this.jump; this.restart(); });
    k.on('keydown-ONE', () => { this.speedIx = 0; this.restart(); });
    k.on('keydown-TWO', () => { this.speedIx = 1; this.restart(); });
    k.on('keydown-SPACE', () => this.restart());
    (window as unknown as { __carCrash?: unknown }).__carCrash = this;
    this.restart();
  }

  private restart(): void {
    this.phase = 'park';
    this.t = 0;
    this.car.park(START_X, FLOOR_Y);
    this.halfLen = this.car.root.getBounds().width / 2;
    this.label.setText(`${MODELS[this.mi].name}  |  ${this.jump ? 'mid-jump' : 'ground'} @ ${SPEEDS[this.speedIx]}  |  guide = fitHeight`);
  }

  private sample(): { s: PathSample; vx: number; vy: number } {
    const v = SPEEDS[this.speedIx];
    const launchX = WALL_X - this.halfLen - v * AIR_T;
    const x = START_X + v * this.t;
    if (!this.jump || x < launchX) return { s: { t: this.t, x, y: FLOOR_Y, angle: 0, airborne: false, segment: 0 }, vx: v, vy: 0 };
    const ta = (x - launchX) / v;
    const vy = JUMP_VY + STUNT_CAR.gravity * ta;
    const y = FLOOR_Y + JUMP_VY * ta + 0.5 * STUNT_CAR.gravity * ta * ta;
    return { s: { t: this.t, x, y, angle: Math.atan2(vy, v), airborne: true, segment: 0 }, vx: v, vy };
  }

  update(_time: number, dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;
    this.t += dt;
    if (this.phase === 'park' && this.t > 0.6) { this.phase = 'drive'; this.t = 0; }
    else if (this.phase === 'scatter' && this.freezeAt >= 0 && this.t >= this.freezeAt) { this.scene.pause(); }
    else if (this.phase === 'drive') {
      const { s, vx, vy } = this.sample();
      if (s.x + this.halfLen >= WALL_X) {
        this.phase = 'scatter';
        this.car.pose({ ...s, x: WALL_X - this.halfLen });
        const crashed = this.car.scatter(vx, vy, FLOOR_Y);
        this.t = 0;
        void crashed.then(() => {
          this.phase = 'reassemble';
          return this.car.reassemble(START_X, FLOOR_Y);
        }).then(() => {
          this.cycles++;
          this.phase = 'park'; this.t = 0;
        });
      } else this.car.pose(s);
    }
  }
}
