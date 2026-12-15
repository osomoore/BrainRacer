import Phaser from 'phaser';
import { buildRig } from '../art';
import type { PartSpec } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { preloadFaeryHeads } from '../art/faery/composite';
import { faeryMagicArt } from '../art/faery/lateMagicArt';
import { faeryTravelArt } from '../art/faery/lateTravelArt';
import { faeryNewCast } from '../art/faery/newCastArt';
import { faeryNewStructures } from '../art/faery/newStructuresArt';
import { faeryThawArt } from '../art/faery/newThawArt';
import { faeryPiperArt } from '../art/faery/piperArt';
import { faeryPondArt } from '../art/faery/pondArt';
import { stepTrollAside } from '../art/faery/trollMotion';
import { ensurePaintedTexture, paintedEnabled, paintedManifest, paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, vGradient } from '../run/common/draw';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const HEIGHT = 1080;
const GROUND = 822;
const STORY_ART = {
  escape: [faeryNewStructures.towerLedge, faeryNewStructures.escapeLadder],
  iceCastle: [faeryNewStructures.iceWall, faeryNewStructures.iceTurret, faeryNewStructures.iceGate],
  prince: [faeryNewCast.prince, faeryNewCast.crown],
  stagecoach: [faeryNewCast.pony, faeryNewCast.hitch],
  thaw: [faeryThawArt.curseCrystal, faeryThawArt.frostRim, faeryThawArt.frozenPool],
  troll: [faeryThawArt.trollAside],
} as const;

function backdrop(scene: Phaser.Scene, width: number, winter: boolean): string {
  return bakeKey(scene, `faery:newScenes:${width}:${winter}`, width, HEIGHT, (g) => {
    const sky = winter ? '#a8c7e0' : '#b9d7ed';
    const mist = winter ? '#dceaf3' : '#d5e6c1';
    g.fillStyle = vGradient(g, HEIGHT, sky, winter ? '#eff5fa' : '#f4e7c5', [0.66, mist]);
    g.fillRect(0, 0, width, HEIGHT);
    for (const [y, color, amp] of [[480, winter ? '#d4e4ee' : '#a3c4a9', 54], [590, winter ? '#c5dae8' : '#91b294', 42], [710, winter ? '#b4cfdf' : '#80a57b', 32]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= width; x += 12) g.lineTo(x, y + Math.sin(x / width * Math.PI * 3 + y) * amp);
      g.lineTo(width, HEIGHT);
      g.lineTo(0, HEIGHT);
      g.closePath();
      g.fill();
    }
    fl(g, winter ? '#edf4f5' : '#92ae77', (c) => {
      c.moveTo(0, GROUND - 26);
      c.bezierCurveTo(width * 0.27, GROUND - 47, width * 0.71, GROUND - 12, width, GROUND - 35);
      c.lineTo(width, HEIGHT);
      c.lineTo(0, HEIGHT);
      c.closePath();
    });
    for (let x = 13; x < width; x += 43) {
      const depth = 75 + Math.sin(x * 0.29) * 31;
      fl(g, winter ? '#d6e9ee' : '#789f72', ell(x, GROUND + depth, 11, 3));
    }
  });
}

function pond(scene: Phaser.Scene, x: number, y: number, scale: number): void {
  const water = bakeKey(scene, 'faery:newStory:open-water', 450, 136, (g) => {
    fl(g, '#72adaf', ell(225, 69, 218, 63, -0.01));
    fl(g, '#98c9bf', ell(210, 62, 196, 45, -0.02));
    for (const [lx, ly, length] of [[58, 49, 73], [182, 35, 64], [280, 48, 74], [101, 83, 51], [264, 89, 65]]) {
      line(g, lx, ly, lx + length, ly - 1, 2.8, '#cee5d7');
    }
  });
  scene.add.image(x, y, water).setScale(scale);
}

export default class FaeryNewScenes extends Phaser.Scene {
  constructor() { super('FaeryNewScenes'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const set = (Object.keys(STORY_ART) as (keyof typeof STORY_ART)[])
      .find((story) => story === params.get('set')) ?? 'escape';
    const after = params.get('state') === 'after';
    const winter = set === 'iceCastle' || (set === 'thaw' && !after);
    await paintedReady();
    await loadReviewArt(this, STORY_ART[set], params);
    if (!this.scene.isActive()) return;

    const split = params.get('split') === '1';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    this.add.image(0, 0, backdrop(this, width, winter)).setOrigin(0);
    const center = width * 0.63;
    const put = (spec: PartSpec, x: number, y: number, scale = 1) => placeReviewArt(this, spec, x, y, scale);
    const model = defaultModel(FAERY_CATALOG);
    let faeryX = width * 0.26;
    let faeryY = GROUND;

    if (!winter) {
      put(faeryBuddyArt.meadowFlowers, width * 0.10, GROUND + 111, 0.8);
      put(faeryBuddyArt.meadowFlowers, width * 0.94, GROUND + 86, 0.69).setFlipX(true);
    }

    switch (set) {
      case 'escape': {
        const towerX = width * 0.72;
        const ledgeY = GROUND - 232;
        put(faeryTravelArt.tower, towerX, GROUND + 4, 0.99);
        put(faeryNewStructures.towerLedge, towerX - 26, ledgeY, 0.86).setName('tower-ledge');
        put(faeryTravelArt.troll, width * 0.90, GROUND + 2, 0.86).setFlipX(true);
        if (after) {
          put(faeryNewStructures.escapeLadder, towerX - 85, GROUND + 7, 0.75).setName('escape-ladder');
          faeryX = towerX - 189;
        } else {
          faeryX = towerX - 52;
          faeryY = ledgeY - 32;
        }
        break;
      }
      case 'iceCastle':
        model.element = 'element.ice';
        put(faeryThawArt.frozenPool, center, GROUND + 15, 1.43);
        if (after) {
          put(faeryNewStructures.iceWall, center - 142, GROUND + 11, 0.91).setName('ice-wall');
          put(faeryNewStructures.iceWall, center + 142, GROUND + 11, 0.91).setFlipX(true);
          put(faeryNewStructures.iceTurret, center - 224, GROUND + 12, 1.15).setName('ice-turret');
          put(faeryNewStructures.iceTurret, center + 224, GROUND + 12, 1.15).setFlipX(true);
          put(faeryNewStructures.iceGate, center, GROUND + 13, 1.08).setName('ice-gate');
          faeryX = center - 365;
        }
        break;
      case 'prince':
        model.wand = 'wand.disenchant';
        pond(this, center + 31, GROUND + 8, 1.03);
        put(faeryPondArt.lilyPad, center + 127, GROUND - 10, 0.64);
        put(faeryPondArt.cattails, center + 185, GROUND - 19, 0.62);
        if (after) {
          const crownedArt = ensurePaintedTexture(this, faeryNewCast.prince.key);
          const prince = put(faeryNewCast.prince, center - 116, GROUND + 2, 0.91).setName('frog-prince');
          if (prince.texture.key !== crownedArt) {
            put(faeryNewCast.crown, center - 108, GROUND - 217, 0.83).setName('shared-crown');
          }
        } else {
          put(faeryPondArt.lilyPad, center - 43, GROUND + 4, 0.85);
          put(faeryBuddyArt.frog, center - 43, GROUND - 15, 0.79).setName('prince-frog');
          put(faeryNewCast.crown, center - 39, GROUND - 68, 0.56).setName('shared-crown');
        }
        break;
      case 'stagecoach':
        model.wand = 'wand.enlarge';
        if (after) {
          const coachX = width * 0.53;
          put(faeryNewCast.pony, coachX + 225, GROUND - 23, 0.68).setTint(0xf6dcc9);
          put(faeryNewCast.hitch, coachX + 170, GROUND - 64, 0.87).setName('coach-hitch');
          put(faeryMagicArt.coach, coachX, GROUND + 4, 0.89).setName('stagecoach');
          put(faeryNewCast.pony, coachX + 265, GROUND + 3, 0.73).setName('coach-pony');
        } else {
          put(faeryMagicArt.pumpkin, width * 0.53, GROUND + 5, 0.87).setName('coach-pumpkin');
          put(faeryPiperArt.walkingMouse, width * 0.74, GROUND + 8, 0.54);
          put(faeryPiperArt.walkingMouse, width * 0.84, GROUND + 22, 0.49).setTint(0xf7e6e5);
        }
        break;
      case 'thaw':
        model.wand = 'wand.disenchant';
        if (after) {
          pond(this, center + 31, GROUND + 28, 1.08);
          put(faeryPondArt.lilyPad, center + 30, GROUND + 5, 0.89).setName('thawed-pond');
          put(faeryBuddyArt.meadowFlowers, center - 155, GROUND + 61, 0.68);
          put(faeryPondArt.cattails, center + 181, GROUND + 20, 0.69);
        } else {
          put(faeryThawArt.frozenPool, center + 36, GROUND + 57, 1.37).setName('frozen-pool');
          put(faeryThawArt.frostRim, center - 165, GROUND + 67, 0.93).setName('frost-bank');
          put(faeryThawArt.frostRim, center + 185, GROUND + 102, 0.75).setFlipX(true);
          put(faeryThawArt.curseCrystal, center + 23, GROUND + 15, 0.88).setName('curse-crystal');
        }
        break;
      case 'troll': {
        pond(this, center - 22, GROUND + 13, 0.81);
        put(faeryTravelArt.bridge, center - 22, GROUND + 59, 0.86);
        const troll = put(after ? faeryThawArt.trollAside : faeryTravelArt.troll, center,
          GROUND + 5, after ? 1.05 : 1.21).setFlipX(!after).setName(after ? 'troll-aside' : 'troll-blocking');
        if (after) {
          const supplied = paintedEnabled() && paintedManifest()?.entries[troll.texture.key]?.model === 'supplied';
          stepTrollAside(troll, width * 0.21, supplied);
        }
        break;
      }
    }

    if (faeryY === GROUND) this.add.ellipse(faeryX, GROUND + 7, 138, 18, 0x49624a, 0.24);
    const rig = buildRig(this, 'faery', model, 'side');
    rig.root.setPosition(faeryX, faeryY).setScale(0.76);
  }
}
