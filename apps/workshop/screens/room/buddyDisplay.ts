import type Phaser from 'phaser';
import { animateBuddyIdle, buddyPulse, BUDDY_KINDS, buddyTexture, type BuddyKind } from '../../../../shared/buddies';
import { partImage } from '../../art/bake';
import { faeryFriendArt } from '../../art/faery/buddyArt';
import { WS_BUDDIES } from '../../config';
import type { WorkshopBuddies } from '../../core/types';
import { COLORS, makeText, roundedTexture } from '../../ui/style';
import { advanceOrbit, facesLeft, flightPose, initOrbitState, pointAngle, type FlightPoint, type OrbitState } from './buddyFlight';
import type { Rect } from './layout';

export function buddyImage(scene: Phaser.Scene, kind: BuddyKind, x: number, y: number, size: number): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, buddyTexture(kind));
  return image.setScale(size / Math.max(image.width, image.height));
}

export function buddyBar(scene: Phaser.Scene, at: Rect, buddies: WorkshopBuddies): Phaser.GameObjects.Container {
  const children: Phaser.GameObjects.GameObject[] = [];
  const { w, h } = at;
  const bg = roundedTexture(scene, w, h, 0x232a66, { shadow: 0, gloss: false });
  children.push(scene.add.image(0, 0, bg));
  const steps = WS_BUDDIES.winsPerUnlock;
  const stepHeight = 36;
  const gap = 6;
  const segmentStyle = { shadow: 0, gloss: false, strokeW: 2, radius: 8 };
  if (w > h) {
    const inset = 14, iconW = 54;
    const stepW = Math.floor((w - 2 * inset - iconW - (steps - 1) * gap) / steps);
    const empty = roundedTexture(scene, stepW, stepHeight, 0x586091, segmentStyle);
    const filled = roundedTexture(scene, stepW, stepHeight, COLORS.yellow, segmentStyle);
    for (let i = 0; i < steps; i++) {
      const x = -w / 2 + inset + stepW / 2 + i * (stepW + gap);
      children.push(scene.add.image(x, 0, i < buddies.progress ? filled : empty));
    }
    if (buddies.unlocked.length < BUDDY_KINDS.length) {
      children.push(makeText(scene, w / 2 - inset - iconW / 2, 0, '?', { size: 46, color: COLORS.paper }));
    }
    return scene.add.container(at.x, at.y, children).setName('buddy-progress');
  }
  const empty = roundedTexture(scene, w - 22, stepHeight, 0x586091, segmentStyle);
  const filled = roundedTexture(scene, w - 22, stepHeight, COLORS.yellow, segmentStyle);
  for (let i = 0; i < steps; i++) {
    const y = h / 2 - 13 - stepHeight / 2 - i * (stepHeight + gap);
    children.push(scene.add.image(0, y, i < buddies.progress ? filled : empty));
  }
  if (buddies.unlocked.length < BUDDY_KINDS.length) {
    children.push(makeText(scene, 0, -h / 2 + 42, '?', { size: 58, color: COLORS.paper }));
  }
  return scene.add.container(at.x, at.y, children).setName('buddy-progress');
}

export function buddyCelebration(scene: Phaser.Scene, x: number, y: number, kind: BuddyKind): Phaser.GameObjects.Container {
  const panel = scene.add.image(0, 0, roundedTexture(scene, 330, 255, COLORS.yellow, { shadow: 0 }));
  const title = makeText(scene, 0, -80, 'New buddy!', { size: 48 });
  const image = buddyImage(scene, kind, 0, 32, 132);
  animateBuddyIdle(scene, image);
  return scene.add.container(x, y, [panel, title, image]).setDepth(700).setName('buddy-celebration');
}

export interface BuddyPose { x: number; y: number; angle: number }

/**
 * Flies the buddy along a curved, gently looping path to `to`, tilting along the path and ending pointing at `pointAt`
 * (or at a fixed `endAngle`). Returns the tween so the caller can cancel it.
 */
export function flyBuddy(
  scene: Phaser.Scene, buddy: Phaser.GameObjects.Image, pose: BuddyPose, to: { x: number; y: number },
  target: { pointAt?: { x: number; y: number }; endAngle?: number; endFlipX?: boolean },
): Phaser.Tweens.Tween {
  const from = { x: pose.x, y: pose.y };
  const endFlipX = target.pointAt ? facesLeft(to, target.pointAt, buddy.flipX) : target.endFlipX ?? (to.x < from.x ? true : to.x > from.x ? false : buddy.flipX);
  const endAngle = target.pointAt ? pointAngle(to, target.pointAt, endFlipX) : target.endAngle ?? 0;
  const side = to.x < from.x ? 1 : -1;
  const opts = { side, startAngle: pose.angle, startFlipX: buddy.flipX, endAngle, endFlipX } as const;
  const progress = { t: 0 };
  return scene.tweens.add({
    targets: progress, t: 1, duration: WS_BUDDIES.driftMs, ease: 'Sine.easeInOut',
    onUpdate: () => {
      // NB: flightPose accepts an optional `prevFlipX` that holds the mirror through a near-vertical wobble.
      // Deliberately NOT passed here: flyBuddy is the shared race/dino buddy flight, and this change is scoped
      // to Faery Tale only. Revisit if the same jitter fix is ever wanted for the other two workshops.
      const p = flightPose(from, to, progress.t, opts);
      pose.x = p.x; pose.y = p.y; pose.angle = p.angle;
      buddy.setFlipX(p.flipX);
    },
    onComplete: () => { pose.x = to.x; pose.y = to.y; pose.angle = endAngle; buddy.setFlipX(endFlipX); },
  });
}

export interface FriendPreviewHandle {
  /** Swap the previewed creature - e.g. as the kid arrows to a new highlighted option, or focus moves to a new
   *  station. "Just Me" (no art) hides the image. No-op if the variant is already showing. */
  setVariant(variantId: string): void;
  /** Stops the loop and removes the image. Safe to call more than once. */
  destroy(): void;
}

/**
 * Mounts a live creature preview that continuously circles `owner()` (a function, so the anchor can track a
 * moving or zooming model) rather than sitting still: used both for the Friend select screen, so the highlighted
 * creature shows up immediately instead of only after confirming and returning to the room, and as a drop-in
 * replacement for the room's static "parked at home" idle pose so the Friend visibly keeps its owner company.
 * `facing` biases which side counts as the front arc the orbit hurries through (see `BUDDY_ORBIT.frontArcDeg`)
 * so the loop can be told to stay clear of a face known to be looking in that direction; defaults to the right.
 */
export function mountFriendOrbit(
  scene: Phaser.Scene, owner: () => FlightPoint, size: number, variantId: string, facing: 1 | -1 = 1,
  // The station zooms its model inside a `world` container, so the creature has to live in the same container
  // to share that transform; mounted at scene root it would sit in raw screen space and ignore the zoom.
  parent?: Phaser.GameObjects.Container,
): FriendPreviewHandle {
  let image: Phaser.GameObjects.Image | undefined;
  let baseScale = 1;
  let elapsedSec = 0;
  const state: OrbitState = initOrbitState();

  const setVariant = (id: string) => {
    image?.destroy();
    image = undefined;
    const spec = faeryFriendArt(id);
    if (!spec) return;
    const home = owner();
    image = partImage(scene, spec, home.x, home.y);
    parent?.add(image);
    baseScale = size / Math.max(image.width, image.height);
    image.setScale(baseScale);
  };
  setVariant(variantId);

  const onUpdate = (_time: number, deltaMs: number) => {
    if (!image) return;
    // Clamp dt so a stutter (tab switch, a slow frame while the station camera zooms) can't fling the orbit
    // angle forward in one jump; advanceOrbit is itself continuous, so this only guards the frame-to-frame step.
    const dtSec = Math.min(0.05, deltaMs / 1000);
    elapsedSec += dtSec;
    const pose = advanceOrbit(state, owner(), dtSec, facing);
    const pulse = buddyPulse(elapsedSec, 8, false); // a gentle breathing scale so it reads as alive while circling
    image.setPosition(pose.x, pose.y).setAngle(pose.angle).setFlipX(pose.flipX).setScale(baseScale * pulse);
  };
  scene.events.on('update', onUpdate);

  return {
    setVariant,
    destroy() {
      scene.events.off('update', onUpdate);
      image?.destroy();
      image = undefined;
    },
  };
}
