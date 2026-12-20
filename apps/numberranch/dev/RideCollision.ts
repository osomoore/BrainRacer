/**
 * `?dev=RideCollision` — riding + the collision foundation, 2 players (keyboard layout 1 = WASD,
 * layout 2 = arrows), no setup screen. Inspect: direct-translation movement, the spinning lariat,
 * split-screen rotated cameras, and rider/rock/cactus/cliff collisions.
 */
import { RideScene } from '../play/RideScene';
import type { RideSceneData } from '../shell/types';

const DATA: RideSceneData = {
  seed: 7,
  players: [
    { profile: { id: 'dev-1', name: 'Rider 1', createdAt: 0 }, device: { kind: 'kb', layout: 1 }, setup: { op: 'add', difficulty: 'easy' } },
    { profile: { id: 'dev-2', name: 'Rider 2', createdAt: 0 }, device: { kind: 'kb', layout: 2 }, setup: { op: 'subtract', difficulty: 'medium' } },
  ],
};

export default class RideCollisionDev extends RideScene {
  init(): void {
    super.init(DATA);
  }
}
