import type Phaser from 'phaser';
import { bakeCanvas, ensureTexture, type PartSpec } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { faeryMagicArt } from '../art/faery/lateMagicArt';
import { faeryTravelArt } from '../art/faery/lateTravelArt';
import { faeryNewCast } from '../art/faery/newCastArt';
import { faeryNewStructures } from '../art/faery/newStructuresArt';
import { faeryPondArt } from '../art/faery/pondArt';
import { faeryPiperArt } from '../art/faery/piperArt';
import { awakenedRose, coralArch, enchantedRose, gingerbreadChair, gingerbreadHouse, goldenEgg, lockedCandyDoor, openedCandyDoor, woodlandBed } from '../art/faery/birthdayProps';
import { starTexture } from '../screens/room/icons';
import { ell, fl, line, ol, spec } from './common/draw';
import { doorway, iceSeal, woodenDoor } from './faery/kit/frozenDoorArt';
import { bramble } from './faery/kit/hedgeArt';
import { palaceGate, slipperDisplay } from './faery/kit/palaceArt';

type Motion = 'grow' | 'dash' | 'dance' | 'climb' | 'dispel' | 'light' | 'sneak' | 'carry' | 'sing' | 'melt' | 'shrink' | 'bloom' | 'wobble';
type Beat = readonly [motion: Motion, before: PartSpec, after: PartSpec];

const hedge = bramble(410, 255, 71);
const gate = palaceGate();
const door = woodenDoor();
const openDoor = doorway();
const seal = iceSeal(250, 295);
const { meadowFlowers: flowers, butterfly } = faeryBuddyArt;
const { pumpkin, coach } = faeryMagicArt;
const { tower, beanstalk, cloudPlatform } = faeryTravelArt;
const { crown } = faeryNewCast;
const { lilyPad } = faeryPondArt;
const { iceGate, iceTurret } = faeryNewStructures;
const { cottageDoor } = faeryPiperArt;
const enchantedShell = spec('birthday:enchantedShell', 230, 175, (g) => {
  ol(g, '#be84b6', (c) => { c.moveTo(18, 149); c.quadraticCurveTo(35, 101, 112, 93); c.quadraticCurveTo(191, 100, 212, 149); c.quadraticCurveTo(115, 187, 18, 149); c.closePath(); }, 5);
  for (let x = 48; x < 190; x += 28) line(g, 112, 104, x, 147, 3, '#ebbad7');
  g.beginPath(); g.moveTo(23, 149); g.quadraticCurveTo(116, 165, 207, 149);
  g.lineWidth = 5; g.strokeStyle = '#673b66'; g.stroke();
}, 115, 170);
const enchantedShellOpen = spec('birthday:enchantedShellOpen', 230, 175, (g) => {
  ol(g, '#db9dca', (c) => { c.moveTo(17, 128); c.quadraticCurveTo(30, 83, 112, 64); c.quadraticCurveTo(192, 83, 213, 128); c.quadraticCurveTo(115, 153, 17, 128); c.closePath(); }, 5);
  for (let x = 48; x < 190; x += 28) line(g, 113, 72, x, 128, 3, '#f4c7e3');
  ol(g, '#b976ad', (c) => { c.moveTo(17, 130); c.quadraticCurveTo(113, 109, 213, 130); c.quadraticCurveTo(184, 167, 115, 167); c.quadraticCurveTo(46, 165, 17, 130); c.closePath(); }, 4);
  fl(g, '#fff4c9', ell(115, 137, 18, 18)); fl(g, '#fff', ell(109, 130, 5, 4));
}, 115, 170);

const BEATS: Readonly<Record<string, Readonly<Record<string, Beat>>>> = {
  cinderella: {
    coach: ['grow', pumpkin, coach],
    journey: ['dash', coach, gate],
    ball: ['dance', slipperDisplay(), slipperDisplay()],
  },
  rapunzel: {
    brambles: ['dash', hedge, hedge],
    window: ['climb', tower, tower],
    spell: ['dispel', tower, tower],
  },
  'snow-white': {
    cottage: ['light', cottageDoor, cottageDoor],
    queen: ['sneak', crown, crown],
    spell: ['dispel', woodlandBed, woodlandBed],
  },
  'sleeping-beauty': {
    hedge: ['dash', hedge, hedge],
    entrance: ['dispel', door, gate],
    court: ['sing', flowers, flowers],
  },
  jack: {
    clouds: ['climb', beanstalk, beanstalk],
    giant: ['sneak', cloudPlatform, cloudPlatform],
    goose: ['carry', goldenEgg, goldenEgg],
  },
  'hansel-gretel': {
    house: ['light', gingerbreadHouse, gingerbreadHouse],
    witch: ['sing', gingerbreadChair, gingerbreadChair],
    lock: ['shrink', lockedCandyDoor, openedCandyDoor],
  },
  mermaid: {
    // Never use the faery's seahorse mount as the grotto's target.
    grotto: ['dash', coralArch, coralArch],
    cavern: ['light', enchantedShell, enchantedShell],
    shell: ['dispel', enchantedShell, enchantedShellOpen],
  },
  'snow-queen': {
    storm: ['wobble', iceTurret, iceGate],
    door: ['melt', seal, openDoor],
    kai: ['sing', iceGate, flowers],
  },
  'beauty-beast': {
    castle: ['dash', gate, gate],
    beast: ['sing', enchantedRose, enchantedRose],
    rose: ['dispel', enchantedRose, awakenedRose],
  },
  thumbelina: {
    lily: ['dash', lilyPad, lilyPad],
    safety: ['carry', flowers, flowers],
    celebration: ['dance', flowers, butterfly],
  },
};

function fittedTexture(scene: Phaser.Scene, spec?: PartSpec): string {
  if (!spec) return starTexture(scene, 256);
  const key = 'birthday:prop:' + spec.key;
  if (!scene.textures.exists(key)) {
    ensureTexture(scene, spec);
    const source = scene.textures.get(spec.key).getSourceImage() as HTMLCanvasElement;
    const scale = 256 / Math.max(source.width, source.height);
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    bakeCanvas(scene, key, width, height, (g) => {
      g.drawImage(source, 0, 0, width, height);
    });
  }
  return key;
}

export function birthdayBeat(scene: Phaser.Scene, story: string, stage?: string) {
  const beat = stage ? BEATS[story]?.[stage] : undefined;
  return {
    motion: beat?.[0] ?? 'dispel',
    before: fittedTexture(scene, beat?.[1]),
    after: fittedTexture(scene, beat?.[2]),
  };
}
