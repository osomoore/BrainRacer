import { hashStr } from '../../workshop/art/geom';
import { artFile, HOUSE_STYLE, jobSpecHash, NEGATIVE, PAINT_TUNE, type ArtJob, type ArtPick } from '../../workshop/art/paint/jobs';
import { objectTexture, WORLD_OBJECT_TEXTURE_SIZE, worldObjectKey, worldObjectKinds } from '../render/objectsArt';
import { extraWorldShapes, terrain, type WorldShape } from './extraTextures';
import picksData from './picks.json';

export type WorldArtJob = Omit<ArtJob, 'workshop'> & { workshop: 'world'; terrainColor: string; defaultSpecHash: string };

const subjects: Record<string, [string, string]> = {
  boulder: ['a large uneven gray boulder with broad upward-facing facets', terrain.rock],
  rock: ['a small angular gray rock with pale mineral facets', terrain.rock],
  bush: ['a round green bush canopy with golden berries among clustered leaves', terrain.grass],
  tree: ['a full green tree crown, leafy canopy obscuring the trunk', terrain.leaves],
  log: ['a fallen log lying flat, overhead bark and only the rim of the cut ends visible', terrain.mud],
  iceBlock: ['a translucent blue ice block, its frosted top face filling the silhouette', terrain.snow],
  cactus: ['the tops of a green cactus and its shorter arms, with a peach blossom and small pale spines', terrain.sand],
  vent: ['a round mineral geyser opening with bright blue water and a rough stone rim', terrain.spring],
  appleTree: ['a leafy apple tree canopy dotted with red apples', terrain.leaves],
  crate: ['the square lid of a wooden crate with a diagonal brace over its planks', terrain.path],
  fence: ['a straight wooden fence rail, with the square post tops visible', terrain.grass],
  flower: ['a flat pink five-petaled wildflower with a yellow center', terrain.grass],
  vine: ['a curling green vine with broad leaves spread flat', terrain.leaves],
  item: ['a turquoise diamond-shaped gem on a yellow circular pickup token', terrain.grass],
  giver: ['a friendly honey-brown woodland animal with a round head and two ears seen from overhead', terrain.grass],
  home: ['a round turquoise home pad with a cream house pictogram painted flat on its surface', terrain.grass],
  door: ['a compact workshop entry with a copper roof, the roof and doorstep visible from overhead', terrain.grass],
  treasure: ['the top of a closed wooden treasure chest with two gold straps and a small brass clasp', terrain.path],
  jump: ['a dirt takeoff ramp with bold cream chevron stripes pointing forward, seen from directly above', terrain.rock],
  bridge: ['a bridge deck of warm brown planks, with straight edge rails', terrain.water],
  tunnel: ['a slate gray tunnel roof with rough broad stone facets', terrain.rock],
  cave: ['a dark irregular cave roof with broad stone facets', terrain.cliff],
  narrow: ['two sandy stone ledges framing a clear passage between them', terrain.cliff],
  barn: ['a red barn roof with cream trim, the roof ridge seen from directly overhead', terrain.grass],
  cowPen: ['a rectangular timber cattle pen with two cream and brown cows, their backs visible from overhead', terrain.grass],
  hay: ['a golden straw bale, its top crossed by two straps', terrain.grass],
  bell: ['a small golden farm bell and wooden frame, top of bell and support seen from overhead', terrain.grass],
  bear: ['a curled-up sleeping brown bear, soft round back and ears visible from overhead', terrain.leaves],
  bearAwake: ['an awake brown bear seen from overhead, round ears, head and soft brown back', terrain.leaves],
  frog: ['a little green frog crouching on a lily pad, back and top of eyes visible', terrain.water],
  apple: ['a red apple seen from above, with its stem and little green leaf at the top', terrain.grass],
  doggy: ['a golden puppy seen from overhead, visible back, floppy ears and the top of its head', terrain.grass],
  ripple: ['two pale concentric water ripple outlines viewed straight down, clear center', terrain.water],
};

const picks = picksData as Record<string, ArtPick>;

const shapes: readonly WorldShape[] = [
  ...Object.entries(worldObjectKinds).flatMap(([group, kinds]) => kinds.map(part => {
    const obstacle = group === 'obstacle';
    const [subject, terrainColor] = subjects[part];
    return {
      key: worldObjectKey(part, obstacle), w: WORLD_OBJECT_TEXTURE_SIZE, h: WORLD_OBJECT_TEXTURE_SIZE,
      part, aspect: group, subject, terrainColor, bake: (scene: Parameters<typeof objectTexture>[0]) => objectTexture(scene, part, obstacle),
    };
  })),
  ...extraWorldShapes,
];

export const worldShapes: ReadonlyMap<string, WorldShape> = new Map(shapes.map(shape => [shape.key, shape]));

export function worldArtJobs(): WorldArtJob[] {
  return shapes.map(({ key, part, aspect, subject, terrainColor, w, h }) => {
    const defaultSeed = hashStr(key);
    const picked = picks[key]?.pick;
    const job: WorldArtJob = {
      key, file: artFile(key), workshop: 'world', kind: 'shape', view: 'top', part, aspect, subject, terrainColor, w, h,
      prompt: `top-down overhead view, seen from directly above, orthographic game sprite, ${subject}, ${HOUSE_STYLE}`,
      negative: `side view, horizon, perspective, isometric, three-quarter view, low camera, numbers, ${NEGATIVE}`,
      seed: typeof picked === 'number' ? picked : defaultSeed, defaultSeed,
      denoise: PAINT_TUNE.denoise, control: PAINT_TUNE.control, sticker: PAINT_TUNE.sticker, specHash: '', defaultSpecHash: '',
    };
    job.specHash = jobSpecHash(job);
    job.defaultSpecHash = job.seed === defaultSeed ? job.specHash : jobSpecHash({ ...job, seed: defaultSeed });
    return job;
  });
}
