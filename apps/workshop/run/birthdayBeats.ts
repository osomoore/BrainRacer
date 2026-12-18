import type Phaser from 'phaser';
import { bakeCanvas, ensureTexture, type PartSpec } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { faeryMagicArt } from '../art/faery/lateMagicArt';
import { faeryTravelArt } from '../art/faery/lateTravelArt';
import { faeryNewCast } from '../art/faery/newCastArt';
import { faeryNewStructures } from '../art/faery/newStructuresArt';
import { faeryThawArt } from '../art/faery/newThawArt';
import { faeryPondArt } from '../art/faery/pondArt';
import { faeryPiperArt } from '../art/faery/piperArt';
import { starTexture } from '../screens/room/icons';
import { P } from './common/props';
import { iceSeal, woodenDoor } from './faery/kit/frozenDoorArt';
import { bramble } from './faery/kit/hedgeArt';
import { mousePlug } from './faery/kit/mouseDoorArt';
import { palaceGate, palaceGuest, slipperDisplay } from './faery/kit/palaceArt';

type Motion = 'grow' | 'dash' | 'dance' | 'climb' | 'dispel' | 'light' | 'sneak' | 'carry' | 'sing' | 'melt' | 'shrink' | 'bloom' | 'wobble';
type Beat = readonly [motion: Motion, before: PartSpec, after: PartSpec];

const hedge = bramble(410, 255, 71);
const gate = palaceGate();
const guest = palaceGuest(true);
const door = woodenDoor();
const seal = iceSeal(250, 295);
const lock = mousePlug();
const { meadowFlowers: flowers, butterfly, firefly, seahorse } = faeryBuddyArt;
const { pumpkin, coach } = faeryMagicArt;
const { tower, beanstalk, cloudPlatform, troll } = faeryTravelArt;
const { curseCrystal: crystal, frozenPool } = faeryThawArt;
const { crown, prince } = faeryNewCast;
const { lilyPad, waterLily } = faeryPondArt;
const { iceGate, iceTurret, escapeLadder, towerLedge } = faeryNewStructures;
const { cottageDoor, walkingMouse } = faeryPiperArt;

const BEATS: Readonly<Record<string, Readonly<Record<string, Beat>>>> = {
  cinderella: {
    coach: ['grow', pumpkin, coach],
    journey: ['dash', coach, gate],
    ball: ['dance', slipperDisplay(), guest],
  },
  rapunzel: {
    brambles: ['dash', hedge, tower],
    window: ['climb', tower, towerLedge],
    spell: ['dispel', crystal, escapeLadder],
  },
  'snow-white': {
    cottage: ['light', firefly, cottageDoor],
    queen: ['sneak', crown, cottageDoor],
    spell: ['dispel', crystal, guest],
  },
  'sleeping-beauty': {
    hedge: ['climb', hedge, gate],
    entrance: ['dispel', crystal, gate],
    court: ['bloom', gate, flowers],
  },
  jack: {
    clouds: ['climb', beanstalk, cloudPlatform],
    giant: ['sneak', troll, cloudPlatform],
    goose: ['carry', P.duck(1, '#fff4dc'), P.duck(1, '#ffe194')],
  },
  'hansel-gretel': {
    house: ['light', firefly, cottageDoor],
    witch: ['sing', cottageDoor, cottageDoor],
    lock: ['shrink', lock, door],
  },
  mermaid: {
    grotto: ['dash', seahorse, P.fish()],
    cavern: ['light', frozenPool, waterLily],
    shell: ['dispel', crystal, seahorse],
    song: ['sing', seahorse, P.fish()],
  },
  'snow-queen': {
    storm: ['wobble', iceTurret, iceGate],
    door: ['melt', seal, door],
    kai: ['sing', iceGate, flowers],
  },
  'beauty-beast': {
    castle: ['dash', gate, door],
    beast: ['sing', troll, troll],
    rose: ['bloom', crystal, prince],
  },
  thumbelina: {
    lily: ['dash', lilyPad, waterLily],
    safety: ['carry', walkingMouse, flowers],
    celebration: ['dance', flowers, butterfly],
  },
};

const ENDS: Readonly<Record<string, PartSpec>> = {
  cinderella: prince, rapunzel: flowers, 'snow-white': guest, 'sleeping-beauty': flowers,
  jack: P.duck(1, '#ffe194'), 'hansel-gretel': cottageDoor, mermaid: P.fish(), 'snow-queen': flowers,
  'beauty-beast': prince, thumbelina: butterfly,
};

const END_PARTNERS: Readonly<Record<string, PartSpec>> = {
  cinderella: guest, rapunzel: guest, 'snow-white': walkingMouse, 'sleeping-beauty': guest,
  mermaid: seahorse, 'beauty-beast': guest,
};

function fittedTexture(scene: Phaser.Scene, spec?: PartSpec): string {
  if (!spec) return starTexture(scene, 256);
  const key = 'birthday:prop:' + spec.key;
  if (!scene.textures.exists(key)) {
    ensureTexture(scene, spec);
    const source = scene.textures.get(spec.key).getSourceImage() as HTMLCanvasElement;
    bakeCanvas(scene, key, 256, 256, (g) => {
      const scale = Math.min(246 / source.width, 246 / source.height);
      const width = source.width * scale;
      const height = source.height * scale;
      g.drawImage(source, (256 - width) / 2, (256 - height) / 2, width, height);
    });
  }
  return key;
}

export function birthdayBeat(scene: Phaser.Scene, story: string, stage?: string, ending = false) {
  const beat = stage ? BEATS[story]?.[stage] : undefined;
  return {
    motion: beat?.[0] ?? 'dispel',
    before: fittedTexture(scene, ending ? ENDS[story] : beat?.[1]),
    after: fittedTexture(scene, beat?.[2]),
    partner: ending && END_PARTNERS[story] ? fittedTexture(scene, END_PARTNERS[story]) : undefined,
  };
}
