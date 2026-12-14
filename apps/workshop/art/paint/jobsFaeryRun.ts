import { rainShelter } from '../faery/rainShelter';
import { Q, type PartSpec } from '../bake';
import { faeryBuddyArt } from '../faery/buddyArt';
import { hashStr } from '../geom';
import { artFile, FACE_NEGATIVE, HOUSE_STYLE, jobSpecHash, NEGATIVE, PAINT_TUNE, PICKS, type ArtJob } from './jobs';

export function rainShelterJob(specs: Map<string, PartSpec>): ArtJob {
  const { key, w, h } = rainShelter;
  specs.set(key, rainShelter);
  const subject = 'side view of a tiny woodland rain shelter made of four overlapping broad green leaves on two curved brown stems, open doorway between stems, visible leaf veins';
  const defaultSeed = hashStr(key);
  const pick = PICKS[key]?.pick;
  const job: ArtJob = {
    key, file: artFile(key), kind: 'shape', workshop: 'scene', view: 'side', aspect: 'scenery',
    part: 'shelter', subject, prompt: `${HOUSE_STYLE}, ${subject}, water beads on the foliage`,
    negative: `${NEGATIVE}, characters, faces, flowers, solid wall, house, cloth, furniture`,
    defaultSeed, seed: typeof pick === 'number' ? pick : defaultSeed,
    w: Math.ceil(w * Q), h: Math.ceil(h * Q),
    denoise: PAINT_TUNE.denoise, control: PAINT_TUNE.control, sticker: PAINT_TUNE.sticker, specHash: '',
  };
  job.specHash = jobSpecHash(job);
  return job;
}

const buddy = { aspect: 'animal buddies', exclude: 'saddle, reins, clothes, hat, rider, glow, additional animals', genLong: 608, face: true };
const scenery = { aspect: 'Sunny Field', exclude: 'characters, faces, buildings, scene, text', genLong: 640, face: false };
const RECIPES = [
  {
    ...buddy, spec: faeryBuddyArt.frog, part: 'frog',
    subject: 'single tiny friendly crouching spring green frog, cream belly and rosy cheek, three quarter side view facing right',
    detail: 'soft green cel shading, preserve the existing facial expression',
  },
  {
    ...buddy, spec: faeryBuddyArt.squirrel, part: 'squirrel',
    subject: 'single tiny warm rust squirrel sitting, bushy curled tail, light peach belly, side view facing right',
    detail: 'soft auburn cel shading and subtle tufts, preserve the existing face',
  },
  {
    ...buddy, spec: faeryBuddyArt.wren, part: 'wren',
    subject: 'single plump tiny chestnut brown wren, raised wing, short beak, cream belly, flying toward the right, side view',
    detail: 'soft layered feather accents, preserve the existing face',
  },
  {
    spec: faeryBuddyArt.butterfly, aspect: 'butterflies', part: 'wallet icon', genLong: 512, face: false,
    subject: 'single symmetrical golden yellow butterfly currency icon with outstretched amber wings, simple rounded silhouette, straight-on view, bold icon',
    detail: 'clean warm gold highlights readable at small size',
    exclude: 'face, eyes, letters, numbers, circle frame, coin rim, sparkles around icon',
  },
  {
    spec: faeryBuddyArt.pendant, aspect: 'jewelry', part: 'pendant', genLong: 544, face: false,
    subject: 'single small lavender gemstone pendant on a fine curved golden chain, straight-on view',
    detail: 'simple faceted violet gem and neat golden bezel, full chain visible',
    exclude: 'face, person, neck, mannequin, additional jewels, clasp in foreground',
  },
  {
    ...scenery, spec: faeryBuddyArt.shadeTree, part: 'shade tree', genLong: 832,
    subject: 'single storybook shade tree with broad lopsided moss green crown and warm brown curved trunk, whole tree seen from the side',
    detail: 'sunlit upper leaves, soft green cel shading, simple silhouette',
  },
  {
    ...scenery, spec: faeryBuddyArt.meadowFlowers, part: 'meadow flowers',
    subject: 'three small meadow flowers with green stalks, soft lilac, yellow cream and rose petals, side view',
    detail: 'subtle petal shading, each blossom clearly separate',
  },
  {
    ...scenery, spec: faeryBuddyArt.warmRock, part: 'basking stone', genLong: 544,
    subject: 'single rounded warm grey and dusty rose meadow stone with a little soft moss at the base, side view',
    detail: 'one broad sunlit facet, clean edge, simple cel shading',
  },
];

export function faeryBuddyJobs(specs: Map<string, PartSpec>): ArtJob[] {
  return RECIPES.map(({ spec, part, aspect, subject, detail, exclude, genLong, face }) => {
    const { key, w, h } = spec;
    specs.set(key, spec);
    const defaultSeed = hashStr(key);
    const pick = PICKS[key]?.pick;
    const job: ArtJob = {
      key, file: artFile(key), kind: 'shape', workshop: 'scene',
      part, aspect, subject, prompt: `${HOUSE_STYLE}, ${subject}, ${detail}`,
      negative: `${NEGATIVE}, ${exclude}${face ? `, ${FACE_NEGATIVE}` : ''}`,
      defaultSeed, seed: typeof pick === 'number' ? pick : defaultSeed,
      w: Math.ceil(w * Q), h: Math.ceil(h * Q), genLong,
      denoise: face ? PAINT_TUNE.faceDenoise : PAINT_TUNE.denoise,
      control: face ? PAINT_TUNE.faceControl : PAINT_TUNE.control,
      sticker: face ? PAINT_TUNE.faceSticker : PAINT_TUNE.sticker,
      ...(face ? { protect: 'features' } : {}),
      specHash: '',
    };
    job.specHash = jobSpecHash(job);
    return job;
  });
}
