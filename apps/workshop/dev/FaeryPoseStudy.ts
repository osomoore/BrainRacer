import Phaser from 'phaser';
import { BALLET_FIT, balletArt } from '../art/faery/balletArt';
import { createFaeryComposite, preloadFaeryHeads } from '../art/faery/composite';
import type { FaeryProfilePose } from '../art/faery/lineupParts';
import { FAERY_DEFAULT_WARDROBE } from '../art/faery/wardrobe';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const POSES: readonly { id: FaeryProfilePose; label: string; lift: number; sway: number }[] = [
  { id: 'stand', label: 'Stand', lift: 0, sway: 0 },
  { id: 'step', label: 'Step', lift: 0, sway: 5 },
  { id: 'hover', label: 'Hover', lift: 34, sway: -4 },
];

const BUILDS = [
  { label: 'Winter Dress\nPointy Hat', model: { ...FAERY_DEFAULT_WARDROBE, clothes: 'clothes.furCoat', lantern: 'lantern.moonBeam', head: 'head.pointyHat' } },
  { label: 'Ball Gown\nLeaf Bonnet', model: { ...FAERY_DEFAULT_WARDROBE, clothes: 'clothes.ballGown', wings: 'wings.dragonfly', wand: 'wand.shrink', head: 'head.leafBonnet' } },
];

const STYLE = { fontFamily: 'Arial, sans-serif', fontSize: '37px', color: '#272f4c', fontStyle: 'bold' };

/** Review profile poses against the same ground line with the current painted outfits. */
export default class FaeryPoseStudy extends Phaser.Scene {
  constructor() { super('FaeryPoseStudy'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const shoe = params.get('shoes');
    const view = params.get('view') === 'front' ? 'front' : 'side';
    const idle = params.get('idle') ?? 'drift';
    const balletReview = shoe === 'ballet' && params.has('candidate');
    const footwear = ['ballet', 'climbing', 'flippers', 'glass', 'ruby'].find((name) => name === shoe);
    await paintedReady();
    if (balletReview) await loadReviewArt(this, Object.values(balletArt), params);
    if (!this.scene.isActive()) return;
    this.cameras.main.setBackgroundColor('#eeedf6');
    this.add.text(960, 10, `Faery idle study · ${view} · ${idle}  |  view=front/side · idle=off/drift/nod/blink/combo`, {
      ...STYLE, fontSize: '22px',
    }).setOrigin(0.5, 0);
    const scale = 0.94;
    for (const [column, pose] of POSES.entries()) {
      const x = 565 + column * 505;
      this.add.text(x, 54, pose.label, STYLE).setOrigin(0.5, 0);
      for (const [row, { model }] of BUILDS.entries()) {
        const y = 339 + row * 459;
        const ground = y + 186;
        this.add.rectangle(x, y, 478, 439, 0xfafaff).setStrokeStyle(2, 0xd8d7e5);
        this.add.ellipse(x, ground + 7, 160, 22, 0xd9d8e6, pose.lift ? 0.36 : 0.65);
        const outfit = footwear && !balletReview ? { ...model, shoes: 'shoes.' + footwear } : model;
        const { root, lanternPivot, headPivot, blinkLids } = createFaeryComposite(this, view, outfit, pose.id, undefined, true);
        if (idle !== 'off' && pose.id === 'stand') {
          if (idle !== 'blink') {
            const isNod = idle === 'nod' || idle === 'combo';
            this.tweens.add({
              targets: headPivot,
              angle: isNod ? { from: -2.2, to: 2.2 } : { from: -1.2, to: 1.2 },
              y: isNod ? { from: -1.4, to: 2 } : { from: -0.7, to: 1.1 },
              duration: isNod ? 1900 : 3100, yoyo: true, repeat: -1,
              repeatDelay: isNod ? 1100 : 650, ease: 'Sine.inOut',
            });
          }
          if (idle === 'blink' || idle === 'combo') {
            this.tweens.add({ targets: blinkLids, alpha: 1, duration: 65, hold: 35, yoyo: true, repeat: -1,
              delay: 900, repeatDelay: 2700, ease: 'Sine.inOut' });
          }
        }
        if (balletReview) {
          const body = root.list.findIndex((layer) => layer instanceof Phaser.GameObjects.Image
            && layer.texture.key.startsWith('ws:faery:lineup:body'));
          const shoes = [balletArt.far, balletArt.near].map((spec, foot) => {
            const [x, y, shoeScale, angle] = BALLET_FIT[pose.id][foot];
            return placeReviewArt(this, spec, x, y, shoeScale).setAngle(angle).setName('ballet-shoe');
          });
          root.addAt(shoes, body + 1);
        }
        root.setScale(scale).setPosition(x, ground - (261 + pose.lift) * scale);
        lanternPivot?.setAngle(pose.sway);
      }
    }
    for (const [row, { label }] of BUILDS.entries()) {
      this.add.text(295, 339 + row * 459, label, {
        ...STYLE, fontSize: '33px', align: 'right', lineSpacing: 8,
      }).setOrigin(1, 0.5);
    }
  }
}
