/**
 * `?dev=RideCollision` — a fixed-seed two-rider session with Easy Addition and Medium Subtraction.
 * Rider 1: WASD, Tab to cycle targets, Space to lasso, Q to release.
 * Rider 2: arrows, 9 to cycle targets, Enter to lasso, Backspace to release.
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
