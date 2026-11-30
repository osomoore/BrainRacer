/** Real size of a stunt car in world px (pure, no Phaser): body only, rockets / racks / bumpers reach beyond it. */
import type { Model } from '../../../workshop/core/types';
import { raceGeom, raceLooks } from '../../../workshop/art/race/geometry';
import { STUNT_CAR } from '../../config';

export interface CarDims {
  /** Body length / 2 (tail to nose / 2). */
  halfLength: number;
  /** Wheel bottoms to the roof line (spring lift included), the body only. */
  height: number;
  /** Tire radius. */
  wheelRadius: number;
  /** Wheel centres' x offset from the car's middle (front +, rear -). */
  frontAxle: number; rearAxle: number;
}

/** World-px size of a Race Shop model at `STUNT_CAR.worldScale` (the rig origin is the wheel contact point). */
export function carDims(model: Model, scale: number = STUNT_CAR.worldScale): CarDims {
  const l = raceLooks(model), g = raceGeom(l);
  const k = scale * l.scale;
  return {
    halfLength: ((g.front - g.rear) / 2) * k,
    height: (g.rideRaise - g.roofTop) * k,
    wheelRadius: g.wheelRadius * k,
    frontAxle: g.frontAxle * k, rearAxle: g.rearAxle * k,
  };
}
