import { DECORATIONS } from './art';
import { gardenMapArtKey } from './mapAssets';

const DESCRIPTIONS: Record<(typeof DECORATIONS)[number],string> = {
  Fountain: 'A fountain that splashes in the center of the plaza.',
  Bench: 'A garden bench for resting among the plants.',
  Gazebo: 'A roofed gazebo with shade for visitors.',
  Sculpture: 'A carved sculpture on a stone pedestal.',
  Birdbath: 'A shallow pool where visiting birds can bathe.',
  Trellis: 'A lattice for climbing vines and flowers.',
};

/** Display names, descriptions, and artwork for plaza features. */
export const GARDEN_FEATURES = DECORATIONS.map(name=>({
  name, description:DESCRIPTIONS[name], illustration:gardenMapArtKey(name.toLowerCase()),
}));
