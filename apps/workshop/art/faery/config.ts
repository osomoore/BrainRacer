export const WORN_HAT_PROFILE_X = -6;

export const POINTY_HAT = {
  // The crown is the upper arc of the brim, in the hat drawing's coordinates.
  crown: {
    front: [[-69, -77], [-14, -89], [66, -77]],
    side: [[-74, -75], [-14, -90], [71, -75]],
  },
  coneContact: [0.18, 0.85],
  bandContact: [0.28, 0.72],
  bandRise: 5,
  // Start the profile hair inside the opaque brim so the crop edge stays covered.
  hairOverlap: 6,
} as const;
