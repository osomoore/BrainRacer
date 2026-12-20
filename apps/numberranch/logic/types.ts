/** Phaser-free shared types for Number Ranch's pure logic (logic/*). */
export type Op = 'add' | 'subtract' | 'multiply';

export interface Vec2 { x: number; y: number }

/** Any circular thing a mover can collide with. */
export interface Circle { x: number; y: number; radius: number }

/** A circle with velocity and mass, used by the collision foundation. Obstacles use a very large mass
 *  so they never move; riders and (later) horses use a normal mass. */
export interface MovingCircle extends Circle {
  vx: number;
  vy: number;
  mass: number;
}

/** A solid wall/cliff edge: circles push out of it and slide along it, never catching on an end. */
export interface Segment { ax: number; ay: number; bx: number; by: number }
