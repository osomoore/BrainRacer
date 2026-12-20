import type { DeviceId } from '../../../shared/input/deviceInput';
import type { PlayerProfile } from '../../../shared/profiles';
import type { PlayerSetup } from '../logic/save';

/** One joined player, ready to ride: who they are, what device they're on, and their op/difficulty pick. */
export interface RidePlayer {
  profile: PlayerProfile;
  device: DeviceId;
  setup: PlayerSetup;
}

export interface RideSceneData {
  players: RidePlayer[];
  seed?: number;
}
