/**
 * `?dev=RideCollision` — a fixed-seed two-rider session with Easy Addition and Medium Subtraction.
 * Rider 1: WASD, Space throws the rope straight ahead (and pulls once roped), Q to release.
 * Rider 2: arrows, Enter throws, Backspace to release.
 * There is no target cycling — aiming is the rider's heading (docs/NUMBER_RANCH.md decision 21).
 */
import type { RideSceneData } from '../shell/types';

const data: RideSceneData = {
  seed: 7,
  players: [
    { profile: { id: 'dev-1', name: 'Rider 1', createdAt: 0 }, device: { kind: 'kb', layout: 1 }, setup: { op: 'add', difficulty: 'easy' } },
    { profile: { id: 'dev-2', name: 'Rider 2', createdAt: 0 }, device: { kind: 'kb', layout: 2 }, setup: { op: 'subtract', difficulty: 'medium' } },
  ],
};

export default data;
