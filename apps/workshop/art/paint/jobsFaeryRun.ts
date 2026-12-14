import { rainShelter } from '../faery/rainShelter';
import { Q, type PartSpec } from '../bake';
import { balletArt } from '../faery/balletArt';
import { faeryBuddyArt } from '../faery/buddyArt';
import { faeryDarkWoodArt } from '../faery/darkWoodArt';
import { faeryMagicArt } from '../faery/lateMagicArt';
import { faeryTravelArt } from '../faery/lateTravelArt';
import { faeryWindArt } from '../faery/lateWindArt';
import { faeryPiperArt } from '../faery/piperArt';
import { faeryPondArt } from '../faery/pondArt';
import { hashStr } from '../geom';
import { WS_RUN } from '../../config';
import { frostedArch, iceSeal, woodenDoor } from '../../run/faery/kit/frozenDoorArt';
import { bramble } from '../../run/faery/kit/hedgeArt';
import { littleMouse, mousePlug, mouseTree } from '../../run/faery/kit/mouseDoorArt';
import { palaceGate, palaceGuest, slipperDisplay } from '../../run/faery/kit/palaceArt';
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
const pond = { ...scenery, aspect: 'Frog Pond', exclude: 'characters, frog, faces, buildings, water surface, scenery, text' };
const darkWood = { ...scenery, aspect: 'Dark Wood', exclude: 'people, faces, animals, horror, glowing eyes, moon, background landscape, text' };
const village = { ...scenery, aspect: 'Mice Follow the Tune', exclude: 'people, faces, animals, extra houses, background landscape, text' };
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
  {
    ...pond, spec: faeryPondArt.lilyPad, part: 'lily pad',
    subject: 'single large green lily pad, low three-quarter side angle, wide flattened leaf with a wedge notch and pale veins',
    detail: 'crisp leaf edge, slightly darker underside, subtle dew beads, plain leaf without a bloom',
  },
  {
    ...pond, spec: faeryPondArt.waterLily, part: 'water lily', genLong: 576,
    subject: 'one open pink water lily blossom from the side, layered pointed pink petals and golden center',
    detail: 'blush highlights with gentle cel shading, single bloom without a stem, no leaf underneath',
  },
  {
    ...pond, spec: faeryPondArt.cattails, part: 'cattails',
    subject: 'three pond cattails seen from the side, chestnut seed heads on slim olive stalks with long curved green blades',
    detail: 'clear space around each seed head, small soft highlight on each seed head',
  },
  {
    ...pond, spec: faeryPondArt.steppingStone, part: 'stepping stone', genLong: 544,
    subject: 'single low rounded blue grey stepping stone, broad flat top, small moss patch at the edge, viewed from the side',
    detail: 'soft teal cel shading and rounded wet edges, simple surface with one broad highlight',
  },
  {
    ...darkWood, spec: faeryDarkWoodArt.forkedOak, part: 'forked oak', genLong: 768,
    subject: 'single tall storybook oak with a forked dark plum trunk and broad deep teal crown, whole tree side view',
    detail: 'muted dusk colors, soft silhouette, gentle blue green cel shading, readable bark lines',
  },
  {
    ...darkWood, spec: faeryDarkWoodArt.fern, part: 'forest fern', genLong: 544,
    subject: 'one small teal and sage forest fern with five curved fronds and individual round leaflets, side view',
    detail: 'soft pale green leaf highlights with a simple readable silhouette',
  },
  {
    ...darkWood, spec: faeryDarkWoodArt.hollowLog, part: 'hollow log',
    subject: 'low fallen log from the side, rounded mossy bark and a hollow opening visible on the right end',
    detail: 'soft muted russet bark, sage green moss along its top edge, warm bark around the dark opening',
  },
  {
    ...darkWood, spec: faeryDarkWoodArt.breadcrumbs, part: 'breadcrumbs', genLong: 512,
    subject: 'three small golden brown bread crumb pieces scattered individually, slight side angle, each piece a separate low irregular lump',
    detail: 'one simple toasted crust edge and a soft warm bread-colored highlight, no glowing lights or magic',
  },
  {
    ...village, spec: faeryPiperArt.cottageDoor, part: 'cottage doorway', genLong: 640,
    subject: 'one tiny storybook mouse cottage frontage, rounded warm stucco wall under a scalloped terracotta eave with an open arch and low stone doorstep',
    detail: 'warm cream plaster, softly shaded red roof, keep doorway interior empty, dark plum and clear',
  },
  {
    ...buddy, aspect: village.aspect, spec: faeryPiperArt.walkingMouse, part: 'walking mouse', genLong: 608,
    subject: 'single little warm grey beige mouse in mid-step facing right with large round pink ears, slender curled pink tail and small rosy nose',
    detail: 'simple soft cel shading, preserve the existing facial expression and paw positions',
  },
  {
    ...village, spec: faeryPiperArt.cobbledEdge, part: 'cobbled lane edge', genLong: 576,
    subject: 'two staggered rows of small softly rounded grey and sand cobblestones at a village lane edge, low three-quarter side view',
    detail: 'little sunlit stone highlights, preserve space between each stone',
  },
];

const STANDARD_PROP = { exclude: 'characters, faces, vehicles, scene, background landscape, text', genLong: 576, face: false };
const LEGACY = [
  { spec: bramble(410, WS_RUN.thornHedge.canopyHeight[0], 71), aspect: 'Thorn Hedge', part: 'bramble',
    genLong: 704, subject: 'friendly rounded bramble hedge with thick overlapping green leaves, amber thorns and tiny rose berries', detail: 'preserve the existing low arch and thorn tips' },
  { spec: frostedArch(), aspect: 'Frozen Door', part: 'frosted arch',
    genLong: 736, subject: 'rounded blue gray fieldstone portal arch with snow cap, seen straight on', detail: 'cold blue mortar lines and soft snow' },
  { spec: woodenDoor(), aspect: 'Frozen Door', part: 'wooden door',
    subject: 'small arched golden wood door with horizontal iron bands', detail: 'warm grain and rounded bronze fittings' },
  { spec: iceSeal(WS_RUN.faeryWand.frozenDoor.iceWidth[0], WS_RUN.faeryWand.frozenDoor.iceHeight[0]), aspect: 'Frozen Door', part: 'ice seal',
    subject: 'arched translucent pale blue ice seal with frosted facets, thin crack lines and icy blue edges', detail: 'clear ice, gentle white reflections' },
  { spec: mouseTree(), aspect: 'Mouse’s Little Door', part: 'door tree',
    genLong: 832, subject: 'warm rich chestnut stump with leafy green rounded crown and a tiny arched mouse door at its roots', detail: 'preserve the cozy wood grain and current door trim position' },
  { spec: mousePlug(), aspect: 'Mouse’s Little Door', part: 'mouse door',
    subject: 'single little round mouse door, warm honey wood planks and tiny brass knob', detail: 'storybook bark grain and clear plank separation' },
  { spec: littleMouse(), aspect: 'Mouse’s Little Door', part: 'waiting mouse',
    face: true, subject: 'little soft taupe mouse with pink interior ears and a curved pink tail, sitting and facing right', detail: 'preserve the friendly face, the eye and pink nose' },
  { spec: palaceGate(), aspect: 'Palace Ball', part: 'palace gate',
    genLong: 768, subject: 'storybook palace gate with violet and gold columns and a wide arch, side stage view', detail: 'golden trim with simple floral detail' },
  { spec: slipperDisplay(), aspect: 'Palace Ball', part: 'glass slipper stand',
    subject: 'single pale blue glass slipper displayed on a lavender velvet cushion and gold edged pedestal', detail: 'clean crystal highlights and velvet shading' },
  { spec: palaceGuest(false), aspect: 'Palace Ball', part: 'guest clapping',
    face: true, subject: 'one small smiling palace guest in violet and gold formal dress with hands lifted to clap', detail: 'restrained soft cel shading, preserve the face and hand positions' },
  { spec: palaceGuest(true), aspect: 'Palace Ball', part: 'guest waving',
    face: true, subject: 'one small smiling palace guest in violet and gold formal dress with one hand lifted to wave', detail: 'restrained soft cel shading, preserve the face and hand positions' },
].map(({ face, ...recipe }) => ({
  ...STANDARD_PROP, ...recipe, face: face ?? false,
  exclude: face ? 'extra characters, extra animals, additional limbs, landscape, text' : STANDARD_PROP.exclude,
}));

const LATE = [
  { spec: faeryWindArt.windCloud, aspect: 'Big Bad Wind', part: 'wind cloud',
    subject: 'one low elongated fluffy pale blue cloud stretched by a wind gust', detail: 'ivory highlights and pale sky blue lower shading' },
  { spec: faeryWindArt.windGrass, aspect: 'Big Bad Wind', part: 'bent meadow flowers',
    subject: 'one tuft of windy meadow grass with pale yellow and rosy flowers bent right by a gust', detail: 'soft green and rose cel shading, preserve each blade' },
  { spec: faeryWindArt.windRibbon, aspect: 'Big Bad Wind', part: 'wind curl',
    subject: 'simple long pale aqua wind streak curling at the right end, with one small lower streak', detail: 'clean light blue-white edge, no object inside the curl' },
  { spec: faeryTravelArt.tower, aspect: 'The Tall Tower', part: 'round tower',
    genLong: 768, subject: 'single tall slim rounded fairy tale stone tower, dusky blue slate roof and one arched upper window', detail: 'warm blue gray rounded stone blocks and simple trim, keep window readable' },
  { spec: faeryTravelArt.bridge, aspect: 'The Troll’s Bridge', part: 'wooden bridge',
    genLong: 640, subject: 'one small arched timber bridge with warm chestnut decking and short railings, seen from the side', detail: 'visible plank joints and golden ridges, open space below the arch' },
  { spec: faeryTravelArt.troll, aspect: 'The Troll’s Bridge', part: 'friendly troll',
    face: true, exclude: 'scary, fear, fangs, claws, weapons, horns, extra features and limbs, background landscape, text',
    subject: 'one gentle round sage green storybook troll with broad soft cheeks, kind expression, and simple clothes', detail: 'preserve its small eyes, warm smile and rounded pose' },
  { spec: faeryTravelArt.beanstalk, aspect: 'The Beanstalk', part: 'climbing beanstalk',
    genLong: 768, subject: 'single tall twisting emerald green magical beanstalk with big spaced leaves like steps and little curling tendrils', detail: 'legible leaf steps and warm green veining' },
  { spec: faeryTravelArt.cloudPlatform, aspect: 'The Beanstalk', part: 'cloud landing',
    subject: 'single broad low fluffy white cloud with a flat wide enough top to stand on', detail: 'cream highlights and muted periwinkle shadows' },
  { spec: faeryMagicArt.pumpkin, aspect: 'The Pumpkin Coach', part: 'pumpkin',
    subject: 'single round orange pumpkin with strong rounded ribs, amber center, curled green stem and a green leaf', detail: 'clear pumpkin shape, warm highlights and shading' },
  { spec: faeryMagicArt.coach, aspect: 'The Pumpkin Coach', part: 'pumpkin coach',
    genLong: 704, exclude: 'characters, faces, horses, second coach, scene, background landscape, text',
    subject: 'one fairy tale pumpkin coach with a round bright orange ribbed pumpkin body, curled green stem, side window and two wooden wheels', detail: 'keep the orange pumpkin recognizable, deep orange rib shading with gold edges' },
  { spec: faeryMagicArt.spinningWheel, aspect: 'Straw to Gold', part: 'spinning wheel',
    subject: 'one friendly storybook wooden spinning wheel with a clear hub, large round spokes and a low treadle', detail: 'warm walnut and honey woodgrain, preserve the fine shapes and gaps' },
  { spec: faeryMagicArt.straw, aspect: 'Straw to Gold', part: 'straw bundle',
    subject: 'one loose little bundle of dry straw, individually visible ochre fibers and a simple tied band', detail: 'pale hay highlights, no metallic shine' },
  { spec: faeryMagicArt.gold, aspect: 'Straw to Gold', part: 'spun gold',
    subject: 'one small heap of glowing rich yellow spun gold with defined golden facets', detail: 'clean luminous highlights and a friendly warm glow' },
  { spec: balletArt.far, aspect: 'Ballet shoe study', part: 'far ballet flat', genLong: 512,
    subject: 'single muted dusty rose satin ballet flat from the side with a round toe pointing right', detail: 'matching soft pink ribbon and muted satin highlights, isolated shoe' },
  { spec: balletArt.near, aspect: 'Ballet shoe study', part: 'near ballet flat', genLong: 512,
    subject: 'single light pink satin ballet flat from the side with a round toe pointing right', detail: 'matching soft pink ribbon and clear satin highlights, isolated shoe' },
].map((recipe) => ({ ...STANDARD_PROP, ...recipe }));

export function faeryPropJobs(specs: Map<string, PartSpec>): ArtJob[] {
  return [...RECIPES, ...LEGACY, ...LATE].map(({ spec, part, aspect, subject, detail, exclude, genLong, face }) => {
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
