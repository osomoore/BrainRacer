import type Phaser from 'phaser';
import { partImage, Q, type PartSpec } from '../bake';
import {
  ELEMENT_GLOW, EXTRA_ART_ANCHOR, HAT_DROP, HAT_FIT, LANTERN_BODY, LANTERN_BODY_TOP, LANTERN_CROP_TOP,
  LANTERN_FLOAT, LANTERN_FLOAT_DROP, OFFHAND, PROFILE_WAND_GRIP, WAND_TIP,
} from './fit';
import { elementTint } from './elementArt';
import { puffTexture } from '../../run/common/fx';
import frontHead from './heads/front.png';
import sideHead from './heads/side.png';
import type { FaeryProfilePose, FaeryView } from './lineupParts';
import { profileFootwear } from './profileFootwear';
import { faeryWardrobe, type FaeryWardrobe } from './wardrobe';

export const FAERY_VIEWS = ['front', 'side'] as const;
const HEADS = {
  front: { url: frontHead, width: 310, neckX: 171 },
  side: { url: sideHead, width: 352, neckX: 182 },
};
const PARTS = { front: faeryWardrobe('front'), side: faeryWardrobe('side') };
const headKey = (view: FaeryView): string => `faery:head:${view}`;
const HEAD_SCALE = 0.32;
const HEAD_NECK_Y = 380;

export function preloadFaeryHeads(scene: Phaser.Scene): void {
  for (const view of FAERY_VIEWS) scene.load.image(headKey(view), HEADS[view].url);
}

function addHead(scene: Phaser.Scene, root: Phaser.GameObjects.Container, view: FaeryView, hatId: string, hat: PartSpec | null): void {
  const { width, neckX } = HEADS[view];
  const head = scene.add.image(0, 0, headKey(view)).setOrigin(neckX / width, HEAD_NECK_Y / 396).setScale(HEAD_SCALE);
  const fit = HAT_FIT[hatId];
  if (!fit || !hat) {
    root.add(head);
    return;
  }
  const hairCut = view === 'side' ? (fit.sideHairCut ?? fit.hairCut) : fit.hairCut;
  const cutY = Math.round(HEAD_NECK_Y + (hairCut + HAT_DROP) / HEAD_SCALE);
  head.setCrop(0, cutY, width, 396 - cutY);
  const seatY = fit.seatY * (1 - fit.scale) + HAT_DROP + (fit.drop ?? 0);
  const seatX = view === 'side' ? (fit.sideX ?? 0) : 0;
  const layer = () => partImage(scene, hat, seatX, seatY).setScale(fit.scale / Q);
  if (view === 'side' && hatId === 'head.pointyHat') {
    // The far brim passes behind the profile hair. The crown and near brim remain in front.
    const split = Math.round((hat.ox - 17) * Q);
    const w = Math.ceil(hat.w * Q);
    const h = Math.ceil(hat.h * Q);
    root.add(layer().setCrop(0, 0, split, h));
    root.add(head);
    root.add(layer().setCrop(split, 0, w - split, h));
    return;
  }
  root.add(head);
  root.add(layer());
}

/**
 * The lantern floats at its own anchor, so it never competes with the Extra for the off hand. The pivot sits
 * above the lantern, which keeps the sway callers already apply reading as a gentle drift.
 */
function attachLantern(scene: Phaser.Scene, view: FaeryView, spec: PartSpec): Phaser.GameObjects.Container {
  const at = LANTERN_FLOAT[view];
  const body = LANTERN_BODY[view];
  const pivot = scene.add.container(at.x, at.y);
  const lantern = partImage(scene, spec, -body.x, LANTERN_FLOAT_DROP - LANTERN_BODY_TOP - body.y);
  const clipTop = Math.round((spec.oy + body.y + LANTERN_CROP_TOP) * Q);
  lantern.setCrop(0, clipTop, Math.ceil(spec.w * Q), Math.ceil(spec.h * Q) - clipTop);
  pivot.add(lantern);
  return pivot;
}

function attachProfileWand(scene: Phaser.Scene, spec: PartSpec, tint: number | null): Phaser.GameObjects.Container {
  const { drawn, leftHand } = PROFILE_WAND_GRIP;
  const grip = scene.add.container(leftHand.x, leftHand.y);
  grip.add(partImage(scene, spec, -drawn.x, -drawn.y));
  if (tint !== null) grip.add(elementMote(scene, -drawn.x + WAND_TIP.side.x, -drawn.y + WAND_TIP.side.y, tint, 0.46, 0.85));
  return grip;
}

/** A soft additive dot of the element's colour: the wand's spark and her own aura are both this. */
function elementMote(scene: Phaser.Scene, x: number, y: number, tint: number, scale: number, alpha: number): Phaser.GameObjects.Image {
  return scene.add.image(x, y, puffTexture(scene))
    .setTint(tint).setScale(scale).setAlpha(alpha).setBlendMode('ADD');
}

function attachSkirt(scene: Phaser.Scene, root: Phaser.GameObjects.Container, spec: PartSpec): Phaser.GameObjects.Container {
  const hinge = 105;
  const split = Math.round((spec.oy + hinge) * Q);
  const width = Math.ceil(spec.w * Q);
  const height = Math.ceil(spec.h * Q);
  root.add(partImage(scene, spec).setCrop(0, 0, width, split + 7));
  const hem = scene.add.container(0, hinge);
  hem.add(partImage(scene, spec, 0, -hinge).setCrop(0, split, width, height - split));
  root.add(hem);
  return hem;
}

/** Assemble the character at the neck anchor and expose the lantern pivot to movement. */
export function createFaeryComposite(scene: Phaser.Scene, view: FaeryView, build: FaeryWardrobe,
  pose: FaeryProfilePose = 'stand', element?: string) {
  const { core, gear } = PARTS[view];
  // Element is not a wearable, so it arrives separately; it colours her glow, wand tip and wing edges.
  const tint = element ? elementTint(element) : null;
  const root = scene.add.container(0, 0);
  const lantern = gear[build.lantern];
  const extra = gear[build.extra];
  const wand = gear[build.wand];
  const add = (spec: PartSpec | null): void => {
    if (spec) root.add(partImage(scene, spec));
  };
  const wings = gear[build.wings];
  const wingX = view === 'side' ? -18 : 0;
  // The attachment point sits 13 design pixels (5% of the neck-to-floor height) higher.
  const wingPivot = wings ? scene.add.container(wingX, 43) : null;
  if (wingPivot && wings) {
    wingPivot.setAngle(pose === 'hover' ? 12 : 0);
    if (tint !== null) {
      // A slightly larger tinted copy behind the wing reads as a coloured edge without new art.
      const rim = partImage(scene, wings, -wingX, -56).setTint(tint).setAlpha(0.45).setBlendMode('ADD');
      wingPivot.add(rim.setScale(rim.scaleX * 1.07, rim.scaleY * 1.07));
    }
    wingPivot.add(partImage(scene, wings, -wingX, -56));
    root.add(wingPivot);
  }
  const lanternPivot = lantern ? attachLantern(scene, view, lantern) : null;
  if (view === 'side' && wand) {
    root.add(attachProfileWand(scene, wand, tint));
    add(core.profileWandArm);
    if (build.clothes === 'clothes.furCoat') add(core.profileWandSleeve);
  }
  add(view === 'side' ? core.profileBodies[pose] : core.body);
  const shoes = view === 'side' ? profileFootwear(scene, build.shoes, pose) : [];
  if (shoes.length) root.add(shoes);
  else add(gear[build.shoes]);
  addHead(scene, root, view, build.head, gear[build.head]);
  const clothes = gear[build.clothes];
  const skirtMoves = view === 'side' && (build.clothes === 'clothes.ballGown' || build.clothes === 'clothes.furCoat'
    || build.clothes === 'clothes.shadowCloak');
  const hemPivot = clothes && skirtMoves ? attachSkirt(scene, root, clothes) : null;
  if (!hemPivot) add(clothes);
  hemPivot?.setAngle(pose === 'hover' ? 5 : pose === 'step' ? -3 : 0);
  if (view === 'front') {
    // The extra sits in front of the dress and body, but the holding hand (drawn separately from the
    // front body, which has no other arm layer) covers it — matching how the side view's own hand/arm
    // layer already draws over its held extra below.
    add(extra);
    add(core.frontHand);
    add(wand);
    if (wand && tint !== null) root.add(elementMote(scene, WAND_TIP.front.x, WAND_TIP.front.y, tint, 0.46, 0.85));
  }
  // Her own glow sits over the chest, under the arms and head that follow.
  if (tint !== null) root.add(elementMote(scene, ELEMENT_GLOW[view].x, ELEMENT_GLOW[view].y, tint, 1.25, 0.3));
  if (view === 'side') {
    if (extra) {
      const hand = OFFHAND.side;
      const anchor = EXTRA_ART_ANCHOR.side;
      root.add(partImage(scene, extra, hand.x - anchor.x, hand.y - anchor.y));
    }
    add(core.profileArm);
    if (build.clothes === 'clothes.furCoat') add(core.profileSleeve);
    if (build.clothes === 'clothes.barkArmor') add(core.profileBarkPad);
  }
  if (lanternPivot) root.add(lanternPivot);
  return { root, lanternPivot, wingPivot, hemPivot };
}
