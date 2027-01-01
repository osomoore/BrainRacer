import type { BirthdayLooks } from '../../logic/birthdayRewards';
import { birthdayWearable } from './birthdayTextures';
import type Phaser from 'phaser';
import { bakeCanvas, partImage, Q, type PartSpec } from '../bake';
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
const pendingHeads = new WeakMap<Phaser.Textures.TextureManager, Map<FaeryView, Promise<boolean>>>();

export function preloadFaeryHeads(scene: Phaser.Scene): void {
  for (const view of FAERY_VIEWS) scene.load.image(headKey(view), HEADS[view].url);
}

function loadFaeryHead(textures: Phaser.Textures.TextureManager, view: FaeryView): Promise<boolean> {
  let pending = pendingHeads.get(textures);
  if (!pending) {
    pending = new Map();
    pendingHeads.set(textures, pending);
  }
  const existing = pending.get(view);
  if (existing) return existing;
  const requests = pending;
  const image = new Image();
  const request = new Promise<boolean>((resolve) => {
    image.onload = () => {
      if (textures.game && !textures.exists(headKey(view))) textures.addImage(headKey(view), image);
      resolve(Boolean(textures.game));
    };
    image.onerror = () => resolve(false);
    image.src = HEADS[view].url;
  }).finally(() => requests.delete(view));
  requests.set(view, request);
  return request;
}

/** Where `HatFit.sideHairCurve`'s piecewise-linear `cut` value lands as a head-texture crop row. */
function hairCutRow(cut: number): number {
  return HEAD_NECK_Y + (cut + HAT_DROP) / HEAD_SCALE;
}

function curveCutAt(points: readonly { x: number; cut: number }[], screenX: number): number {
  const pts = [...points].sort((a, b) => a.x - b.x);
  if (screenX <= pts[0].x) return pts[0].cut;
  const last = pts[pts.length - 1];
  if (screenX >= last.x) return last.cut;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (screenX <= b.x) return a.cut + (b.cut - a.cut) * ((screenX - a.x) / (b.x - a.x));
  }
  return last.cut;
}

// Eye patches use coordinates and colours sampled from the supplied head paintings. Their shared origin
// keeps the lids aligned with the eyes, including when the head turns with fitted hair or a hat.
const BLINK_PATHS = {
  front: {
    cover: 'M79 216 Q113 207 143 218 Q156 227 156 247 Q145 263 118 263 Q94 261 86 248 Z M193 241 Q196 213 232 212 Q248 213 267 215 L269 229 Q263 246 248 255 Q227 266 204 260 Z',
    lashes: 'M89 232 Q108 248 141 234 M89 232 Q86 229 83 228 M204 235 Q242 248 260 229 M260 229 L264 225',
  },
  side: {
    cover: 'M232 221 Q254 213 271 211 Q290 213 296 219 L294 234 Q290 247 280 251 Q260 251 243 241 Z',
    lashes: 'M243 230 Q262 240 285 223 M243 230 Q240 226 236 226',
  },
};

function addBlinkLids(scene: Phaser.Scene, view: FaeryView): Phaser.GameObjects.Image {
  const key = `faery:blink:${view}`;
  const { width, neckX } = HEADS[view];
  if (!scene.textures.exists(key)) bakeCanvas(scene, key, width, 396, (g) => {
    const { cover, lashes } = BLINK_PATHS[view];
    g.filter = 'blur(1.6px)';
    const skin = g.createLinearGradient(0, 210, 0, 264);
    skin.addColorStop(0, '#fdc397');
    skin.addColorStop(1, '#fdbd8e');
    g.fillStyle = skin;
    g.fill(new Path2D(cover));
    g.filter = 'none';
    g.strokeStyle = '#292235';
    g.lineWidth = 4.4;
    g.lineCap = 'round';
    g.stroke(new Path2D(lashes));
  });
  return scene.add.image(0, 0, key).setOrigin(neckX / width, HEAD_NECK_Y / 396)
    .setScale(HEAD_SCALE).setAlpha(0).setName('faery-idle-blink-lids');
}

/**
 * Bakes a head texture whose hair is cropped to a piecewise-linear curve across x instead of one flat line
 * (`HatFit.sideHairCurve`): a hat's own underside is rarely a horizontal line (a bonnet's brim dips at the
 * front and rises toward the back; a pointy hat's crown narrows toward the back), so one scalar `hairCut` is
 * only ever right for a single column. Baked once per hat id and cached by key, like every other part texture
 * (CLAUDE.md rule 15: no per-frame redrawing).
 */
function curvedHeadTexture(scene: Phaser.Scene, view: FaeryView, hatId: string,
  points: readonly { x: number; cut: number }[]): string {
  const key = `${headKey(view)}:${hatId}:curve`;
  if (scene.textures.exists(key)) return key;
  const { width, neckX } = HEADS[view];
  const src = scene.textures.get(headKey(view)).getSourceImage() as CanvasImageSource;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 396;
  const g = canvas.getContext('2d');
  if (!g) return headKey(view);
  g.drawImage(src, 0, 0, width, 396);
  for (let x = 0; x < width; x++) {
    const screenX = (x - neckX) * HEAD_SCALE;
    const cutY = Math.round(hairCutRow(curveCutAt(points, screenX)));
    if (cutY > 0) g.clearRect(x, 0, 1, Math.min(cutY, 396));
  }
  scene.textures.addCanvas(key, canvas);
  return key;
}

function addHead(scene: Phaser.Scene, root: Phaser.GameObjects.Container, view: FaeryView, hatId: string, hat: PartSpec | null, blink: boolean) {
  // The entire fitted head (including any hat layers and cropped hair mask) shares this neck pivot. Keeping
  // those pieces together means idle motion cannot loosen the hat fit.
  const headRig = scene.add.container(0, 0).setName(`faery-head-rig-${view}`);
  const { width, neckX } = HEADS[view];
  const fit = HAT_FIT[hatId];
  const curve = view === 'side' && hat ? fit?.sideHairCurve : undefined;
  const head = scene.add.image(0, 0, '__DEFAULT').setScale(HEAD_SCALE).setVisible(false);
  const applyHead = () => {
    if (!head.scene) return;
    const key = curve ? curvedHeadTexture(scene, view, hatId, curve) : headKey(view);
    head.setTexture(key).setOrigin(neckX / width, HEAD_NECK_Y / 396).setVisible(true);
    if (fit && hat && !curve) {
      const hairCut = view === 'side' ? (fit.sideHairCut ?? fit.hairCut) : fit.hairCut;
      const cutY = Math.round(HEAD_NECK_Y + (hairCut + HAT_DROP) / HEAD_SCALE);
      head.setCrop(0, cutY, width, 396 - cutY);
    }
  };
  if (scene.textures.exists(headKey(view))) applyHead();
  else void loadFaeryHead(scene.textures, view).then(loaded => { if (loaded) applyHead(); });
  const blinkLids = blink ? addBlinkLids(scene, view) : undefined;
  const headLayers = blinkLids ? [head, blinkLids] : [head];
  if (!fit || !hat) {
    headRig.add(headLayers);
    root.add(headRig);
    return { headRig, blinkLids };
  }
  const seatY = fit.seatY * (1 - fit.scale) + HAT_DROP + (fit.drop ?? 0);
  const seatX = view === 'side' ? (fit.sideX ?? 0) : 0;
  headRig.add(headLayers);
  headRig.add(partImage(scene, hat, seatX, seatY).setScale(fit.scale / Q));
  root.add(headRig);
  return { headRig, blinkLids };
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
  pose: FaeryProfilePose = 'stand', element?: string, blink = false, looks?: BirthdayLooks) {
  const { core, gear } = PARTS[view];
  const wear = (id: string): PartSpec | null => {
    const spec = gear[id];
    const look = looks?.[id];
    return spec && look ? birthdayWearable(scene, spec, look, view) : spec;
  };
  // Element is not a wearable, so it arrives separately; it colours her glow, wand tip and wing edges.
  const tint = element ? elementTint(element) : null;
  const root = scene.add.container(0, 0);
  const lantern = gear[build.lantern];
  const extra = gear[build.extra];
  const wand = gear[build.wand];
  const add = (spec: PartSpec | null): void => {
    if (spec) root.add(partImage(scene, spec));
  };
  const wings = wear(build.wings);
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
    if (build.clothes === 'clothes.shadowCloak') add(core.profileWandCloakSleeve);
    if (build.clothes === 'clothes.barkArmor') add(core.profileWandBarkPad);
  }
  add(view === 'side' ? core.profileBodies[pose] : core.body);
  const shoes = view === 'side' ? profileFootwear(scene, build.shoes, pose) : [];
  if (shoes.length) root.add(shoes);
  else add(gear[build.shoes]);
  const { headRig: headPivot, blinkLids } = addHead(scene, root, view, build.head, wear(build.head), blink);
  const clothes = wear(build.clothes);
  const skirtMoves = view === 'side' && (build.clothes === 'clothes.ballGown' || build.clothes === 'clothes.furCoat'
    || build.clothes === 'clothes.shadowCloak');
  const hemPivot = clothes && skirtMoves ? attachSkirt(scene, root, clothes) : null;
  if (!hemPivot) add(clothes);
  hemPivot?.setAngle(pose === 'hover' ? 5 : pose === 'step' ? -3 : 0);
  if (view === 'front') {
    // The extra sits in front of the dress and body (so it isn't swallowed by the outfit), but front has no
    // separate arm layer to redraw over it the way the side view's `profileArm` does — the body's own baked-in
    // hand is already under the clothes here. A bare-fist patch drawn over everything was tried and reverted
    // (2026-12-17): it painted skin over the dress even with nothing held, and over any outfit that should
    // cover the arm. Revisit with a proper front arm layer if the held-item silhouette needs fixing.
    add(extra);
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
    if (build.clothes === 'clothes.shadowCloak') add(core.profileCloakSleeve);
  }
  if (lanternPivot) root.add(lanternPivot);
  return { root, lanternPivot, wingPivot, hemPivot, headPivot, blinkLids };
}
