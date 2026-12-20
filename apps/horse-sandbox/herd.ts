import { MathUtils } from 'three';
import { Rng } from '../../src/core/rng';
import type { Gait } from './controls';
import { CYCLES_PER_SECOND } from '../../shared/horse-renderer/poses';

const WILD_FENCE = 32;
const RIDER_FENCE = 35;
const cycle = Math.PI * 2;
const gaitSpeeds = { stand: 0, walk: 1.1, trot: 2.5, gallop: 4.7 } satisfies Record<Gait, number>;
const wildGaits: Gait[] = ['stand', 'walk', 'walk', 'walk', 'trot', 'trot', 'gallop'];

export interface RidingInput {
  steer: number;
  throttle: number;
  sprint: boolean;
}

export interface Horse {
  x: number;
  z: number;
  heading: number;
  speed: number;
  width: number;
  height: number;
  length: number;
  gait: Gait;
  phase: number;
  pose: number;
  targetHeading: number;
  targetGait: Gait;
  decideIn: number;
}

const rng = new Rng(20261219);
function horse(x: number, z: number, player: boolean): Horse {
  const heading = player ? 0 : rng.range(-Math.PI, Math.PI);
  return {
    x, z, heading, speed: 0,
    width: player ? 1 : rng.range(0.82, 1.25),
    height: player ? 1 : rng.range(0.85, 1.14),
    length: player ? 1 : rng.range(0.88, 1.12),
    gait: 'stand', phase: rng.next(), pose: 0,
    targetHeading: heading, targetGait: 'stand', decideIn: 0,
  };
}

export const riders = [horse(-1.4, -1, true), horse(1.4, -1, true)];
export const wild = Array.from({ length: 200 }, (_, index) => {
  const distance = Math.sqrt(rng.next()) * (index < 60 ? 14 : 27) + 2.0;
  const angle = rng.range(0, cycle);
  const actor = horse(Math.sin(angle) * distance, Math.cos(angle) * distance, false);
  actor.targetGait = rng.pick(wildGaits);
  actor.speed = gaitSpeeds[actor.targetGait];
  actor.decideIn = rng.range(0.4, 4.6);
  return actor;
});

export function standardPad(pad: Gamepad | undefined): RidingInput {
  const axis = (value = 0) => Math.abs(value) < 0.17 ? 0 : Math.sign(value) * (Math.abs(value) - 0.17) / 0.83;
  const pressed = (index: number) => pad?.buttons[index]?.pressed ?? false;
  const steer = axis(pad?.axes[0]) || Number(pressed(15)) - Number(pressed(14));
  const throttle = -axis(pad?.axes[1]) || Number(pressed(12)) - Number(pressed(13));
  return { steer, throttle, sprint: pressed(0) || pressed(7) };
}

function move(actor: Horse, targetSpeed: number, dt: number, fence: number) {
  actor.speed = MathUtils.damp(actor.speed, targetSpeed, targetSpeed === 0 ? 7 : 4.5, dt);
  const speed = Math.abs(actor.speed);
  actor.gait = speed < 0.13 ? 'stand' : speed < 1.45 ? 'walk' : speed < 3.25 ? 'trot' : 'gallop';
  const x = actor.x + Math.sin(actor.heading) * actor.speed * dt;
  const z = actor.z + Math.cos(actor.heading) * actor.speed * dt;
  const distance = Math.hypot(x, z);
  const bound = Math.min(1, fence / Math.max(distance, 0.001));
  actor.x = x * bound;
  actor.z = z * bound;
}

export function ride(actor: Horse, input: RidingInput, dt: number) {
  actor.heading += -input.steer * (Math.abs(actor.speed) > 3 ? 1.7 : 2.7) * dt;
  const target = input.throttle * (input.throttle < 0 ? 1.0 : input.sprint ? gaitSpeeds.gallop : gaitSpeeds.trot);
  move(actor, target, dt, RIDER_FENCE);
}

export function roam(actor: Horse, dt: number) {
  actor.decideIn -= dt;
  if (actor.decideIn <= 0) {
    actor.targetHeading += rng.range(-1.7, 1.7);
    actor.targetGait = rng.pick(wildGaits);
    actor.decideIn = rng.range(1.8, 5.8);
  }
  if (Math.hypot(actor.x, actor.z) > WILD_FENCE - 4) {
    actor.targetHeading = Math.atan2(-actor.x, -actor.z);
    if (actor.targetGait === 'stand') actor.targetGait = 'walk';
  }
  const turn = MathUtils.euclideanModulo(actor.targetHeading - actor.heading + Math.PI, cycle) - Math.PI;
  actor.heading += MathUtils.clamp(turn, -2.1 * dt, 2.1 * dt);
  move(actor, gaitSpeeds[actor.targetGait], dt, WILD_FENCE);
}

export function advancePose(actor: Horse, elapsed: number) {
  actor.phase = MathUtils.euclideanModulo(actor.phase + elapsed * CYCLES_PER_SECOND[actor.gait] * (actor.speed < 0 ? -1 : 1), 1);
}
