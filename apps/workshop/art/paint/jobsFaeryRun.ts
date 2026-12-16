import { rainShelter } from '../faery/rainShelter';
import { Q, type PartSpec } from '../bake';
import { balletArt } from '../faery/balletArt';
import { faeryBuddyArt } from '../faery/buddyArt';
import { faeryDarkWoodArt } from '../faery/darkWoodArt';
import { faeryMagicArt } from '../faery/lateMagicArt';
import { faeryTravelArt } from '../faery/lateTravelArt';
import { faeryWindArt } from '../faery/lateWindArt';
import { faeryNewCast } from '../faery/newCastArt';
import { faeryNewStructures } from '../faery/newStructuresArt';
import { faeryThawArt } from '../faery/newThawArt';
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
    ...buddy, spec: faeryBuddyArt.firefly, part: 'firefly',
    subject: 'single tiny friendly firefly with a softly glowing amber tail lantern, olive green head, pale open wings, side view facing right',
    detail: 'warm glow confined to the tail end, soft cel shading, preserve the existing face',
  },
  {
    ...buddy, spec: faeryBuddyArt.bumblebee, part: 'bumblebee',
    subject: 'single plump friendly bumblebee, golden yellow body with two dark stripes, pale rounded wings, side view facing right',
    detail: 'soft fuzzy edge and gentle gold shading, preserve the existing face and the two stripes',
  },
  {
    ...buddy, spec: faeryBuddyArt.seahorse, part: 'seahorse',
    subject: 'single small friendly pale blue seahorse with a curled tail, rosy pink crest and fins, upright side view facing right',
    detail: 'soft aqua cel shading and a smooth curled tail, preserve the existing face and crest',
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
  { spec: littleMouse(true), aspect: 'Mouse’s Little Door', part: 'mouse at the doorway',
    face: true, subject: 'little soft taupe mouse with pink interior ears and a curved pink tail, facing right with a raised paw', detail: 'match the waiting mouse colors and preserve the friendly face' },
  { spec: palaceGate(), aspect: 'Palace Ball', part: 'palace gate',
    genLong: 768, subject: 'storybook palace gate with violet and gold columns and a wide arch, side stage view', detail: 'golden trim with simple floral detail' },
  { spec: slipperDisplay(), aspect: 'Palace Ball', part: 'glass slipper stand',
    subject: 'one pale blue glass high-heeled court shoe in side profile on a velvet pedestal, with a low rounded toe, open instep, and distinct heel', detail: 'clean crystal highlights and velvet shading' },
  { spec: palaceGuest(false), aspect: 'Palace Ball', part: 'guest clapping',
    face: true, subject: 'one small smiling palace guest in violet and gold formal dress with hands lifted to clap', detail: 'restrained soft cel shading, preserve the face and two simple rounded hands, no finger lines' },
  { spec: palaceGuest(true), aspect: 'Palace Ball', part: 'guest waving',
    face: true, subject: 'one small smiling palace guest in violet and gold formal dress with one hand lifted to wave', detail: 'restrained soft cel shading, preserve the face and the small rounded waving hand' },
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
    genLong: 768, subject: 'single tall slim rounded fairy tale stone tower, dusky blue slate roof and one arched upper window', detail: 'blue gray stonework, continuous roof edge above the wall highlights, one clear arched window' },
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
    subject: 'single round orange pumpkin with strong rounded ribs and a curled green stem', detail: 'bright central lobe overlaps the darker ribs at either side' },
  { spec: faeryMagicArt.coach, aspect: 'The Pumpkin Coach', part: 'pumpkin coach',
    genLong: 704, exclude: 'characters, faces, horses, second coach, straight chassis stripe, scene, background landscape, text',
    subject: 'one fairy tale pumpkin coach with a round bright orange ribbed pumpkin body, curled green stem, side window and two wooden wheels', detail: 'deep orange rib shading, rounded lower edge above the wheels' },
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

const NEW_STORIES = [
  { spec: faeryNewStructures.towerLedge, aspect: 'Escape from the Tower', part: 'tower ledge',
    subject: 'one broad rounded blue gray storybook tower balcony ledge with a low stone rim, from the side',
    detail: 'soft slate highlights and distinct warm mortar seams' },
  { spec: faeryNewStructures.escapeLadder, aspect: 'Escape from the Tower', part: 'rope ladder', genLong: 640,
    subject: 'one hanging rope ladder, two tan ropes and evenly spaced golden wood rungs, straight-on side stage view',
    detail: 'simple twisted rope colors and completely open gaps between rungs' },
  { spec: faeryNewStructures.iceWall, aspect: 'Build an Ice Castle', part: 'ice wall',
    subject: 'one small modular ice castle wall with softly faceted pale blue violet blocks and rounded crenellations',
    detail: 'teal blue undersides, icy white highlights and visible block pattern' },
  { spec: faeryNewStructures.iceTurret, aspect: 'Build an Ice Castle', part: 'ice turret', genLong: 640,
    subject: 'one bright fairy tale ice castle turret, cool blue violet crystalline shaft and an icy teal roof',
    detail: 'friendly outlines, wide pale blue facets with a soft pearl highlight' },
  { spec: faeryNewStructures.iceGate, aspect: 'Build an Ice Castle', part: 'open ice gate',
    subject: 'one blue violet castle gate frame made of smooth ice blocks, with a completely empty open round arch in the middle',
    detail: 'light teal arch, white frosted edges, translucent blue panels around the open arch' },
  { spec: faeryNewCast.prince, aspect: 'The Frog Prince', part: 'prince', face: true,
    exclude: 'frog, crown, hat, child, extra person, extra limbs, sword, background landscape, text',
    subject: 'gentle smiling adult fairy tale prince, green tunic, light cream accents and simple soft boots, side view facing right',
    detail: 'preserve his face and head silhouette, green colors echo the frog who wore the same crown' },
  { spec: faeryNewCast.crown, aspect: 'The Frog Prince', part: 'green jewel crown', genLong: 512,
    subject: 'one small gold circlet with soft rounded tines and a bright leaf green jewel, no head or body',
    detail: 'clear pearl light on warm gold, tiny and legible' },
  { spec: faeryNewCast.pony, aspect: 'The Pumpkin Stagecoach', part: 'coach pony', face: true,
    exclude: 'people, rider, extra horse, wings, weapon, coach, extra limbs, landscape, text',
    subject: 'single small strong gentle cream and chestnut pony, side profile facing right, rounded muzzle and little hooves',
    detail: 'coat highlights in warm cream and a chestnut mane, preserve the eye and mild expression' },
  { spec: faeryNewCast.hitch, aspect: 'The Pumpkin Stagecoach', part: 'coach hitch', genLong: 512,
    subject: 'single simple strip of brown leather coach tack with small rounded golden buckles from the side',
    detail: 'visible warm leather and restrained brass details, keep open space around the strap' },
  { spec: faeryThawArt.curseCrystal, aspect: 'The Frozen Land', part: 'curse crystal', genLong: 640,
    subject: 'single storybook blue ice crystal cluster with a violet magical jewel in the center, on a small frozen base',
    detail: 'clear sky blue and violet facets, keep the jewel distinct from the rest of the ice' },
  { spec: faeryThawArt.frostRim, aspect: 'The Frozen Land', part: 'frosted bank',
    subject: 'one low patch of snowy frost with small blue white crystals standing above a frozen pond bank, from the side',
    detail: 'milky white frost specks and ice blue highlights' },
  { spec: faeryThawArt.frozenPool, aspect: 'The Frozen Land', part: 'frozen pool', genLong: 640,
    subject: 'one shallow blue pond frozen over with clear pale cyan cracks, wide oval patch seen from a low side angle',
    detail: 'soft frosty highlights and blue translucent depth, no snow mounds or objects' },
  { spec: faeryThawArt.trollAside, aspect: 'Troll pose study', part: 'troll steps aside', face: true,
    exclude: 'scary, fangs, spikes, weapons, extra features, extra limbs, background landscape, text',
    subject: 'one big stumpy gentle sage green troll with round cheeks in a brown tunic, reaching one hand out to show the way',
    detail: 'match the existing troll colors and features, one low extended arm and soft highlights' },
].map((recipe) => ({ ...STANDARD_PROP, ...recipe }));

export function faeryPropJobs(specs: Map<string, PartSpec>): ArtJob[] {
  return [...RECIPES, ...LEGACY, ...LATE, ...NEW_STORIES].map(({ spec, part, aspect, subject, detail, exclude, genLong, face }) => {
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
