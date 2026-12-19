import type Phaser from 'phaser';
import { animateBuddyIdle, buddyPulse, BUDDY_KINDS, buddyTexture, type BuddyKind } from '../../../../shared/buddies';
import { partImage } from '../../art/bake';
import { faeryFriendArt, friendHops } from '../../art/faery/buddyArt';
import { WS_BUDDIES, WS_FRIEND } from '../../config';
import type { WorkshopBuddies } from '../../core/types';
import { COLORS, makeText, roundedTexture } from '../../ui/style';
import {
  advanceOrbit, advancePace, advanceTurnSkew, BUDDY_ORBIT, flightPose, friendDepth, hopPhase, hopMetrics, initOrbitState,
  initPaceState, initTurnSkew, pointAngle, travelFacing, type FlightPoint, type OrbitState, type PaceState, type TurnSkew,
} from './buddyFlight';
import type { Rect } from './layout';

export function buddyImage(scene: Phaser.Scene, kind: BuddyKind, x: number, y: number, size: number): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, buddyTexture(kind));
  return image.setScale(size / Math.max(image.width, image.height));
}

export function buddyBar(scene: Phaser.Scene, at: Rect, buddies: WorkshopBuddies): Phaser.GameObjects.Container {
  return winBar(scene, at, buddies.progress, buddies.unlocked.length < BUDDY_KINDS.length, 'buddy-progress');
}

/**
 * The shared "wins until the next thing" meter: `WS_BUDDIES.winsPerUnlock` segments that fill one per win, plus a
 * "?" for the prize still to come. Buddies (race/dino) and Faery's room backgrounds both run on the same cadence
 * and must read identically to a child, so they draw from this one function rather than two lookalikes.
 */
export function winBar(
  scene: Phaser.Scene, at: Rect, progress: number, more: boolean, name: string,
): Phaser.GameObjects.Container {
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
      children.push(scene.add.image(x, 0, i < progress ? filled : empty));
    }
    if (more) {
      children.push(makeText(scene, w / 2 - inset - iconW / 2, 0, '?', { size: 46, color: COLORS.paper }));
    }
    return scene.add.container(at.x, at.y, children).setName(name);
  }
  const empty = roundedTexture(scene, w - 22, stepHeight, 0x586091, segmentStyle);
  const filled = roundedTexture(scene, w - 22, stepHeight, COLORS.yellow, segmentStyle);
  for (let i = 0; i < steps; i++) {
    const y = h / 2 - 13 - stepHeight / 2 - i * (stepHeight + gap);
    children.push(scene.add.image(0, y, i < progress ? filled : empty));
  }
  if (more) {
    children.push(makeText(scene, 0, -h / 2 + 42, '?', { size: 58, color: COLORS.paper }));
  }
  return scene.add.container(at.x, at.y, children).setName(name);
}

export function buddyCelebration(scene: Phaser.Scene, x: number, y: number, kind: BuddyKind): Phaser.GameObjects.Container {
  const panel = scene.add.image(0, 0, roundedTexture(scene, 330, 255, COLORS.yellow, { shadow: 0 }));
  const title = makeText(scene, 0, -80, 'New buddy!', { size: 48 });
  const image = buddyImage(scene, kind, 0, 32, 132);
  animateBuddyIdle(scene, image);
  return scene.add.container(x, y, [panel, title, image]).setDepth(700).setName('buddy-celebration');
}

export interface BuddyPose {
  x: number; y: number; angle: number;
  /** Horizontal scale multiplier for the turn-skew squash (1 outside a turn); see `advanceTurnSkew`. Optional so
   *  existing callers that only track x/y/angle keep compiling; a caller that wants the squash applied reads
   *  this field and multiplies it into the sprite's own base scaleX each frame (see roomScreen.ts). */
  scaleX?: number;
}

/**
 * Flies the buddy along a curved, gently looping path to `to`, tilting along the path and ending pointing at `pointAt`
 * (or at a fixed `endAngle`). Returns the tween so the caller can cancel it.
 *
 * The buddy's facing mirror is driven through a turn-skew (squash, flip, stretch - see `advanceTurnSkew`) rather
 * than an instant `setFlipX`, and the nose tilt is damped (`flightPose`'s optional `prevAngleDeg`/`dtSec`) so
 * following a moving target up and down reads as a gentle lean rather than a steep bank.
 */
export function flyBuddy(
  scene: Phaser.Scene, buddy: Phaser.GameObjects.Image, pose: BuddyPose, to: { x: number; y: number },
  target: { pointAt?: { x: number; y: number }; endAngle?: number; endFlipX?: boolean; holdFacing?: boolean },
): Phaser.Tweens.Tween {
  const from = { x: pose.x, y: pose.y };
  const facing = target.pointAt ? travelFacing(to, target.pointAt, buddy.flipX) : undefined;
  const endFlipX = facing ? facing.endFlipX : target.endFlipX ?? (to.x < from.x ? true : to.x > from.x ? false : buddy.flipX);
  const endAngle = target.pointAt ? pointAngle(to, target.pointAt, endFlipX) : target.endAngle ?? 0;
  const side = to.x < from.x ? 1 : -1;
  const opts = { side, startAngle: pose.angle, startFlipX: buddy.flipX, endAngle, endFlipX } as const;
  const progress = { t: 0 };
  const turn: TurnSkew = initTurnSkew(buddy.flipX);
  // Opt-in (see `target.holdFacing`'s doc / `travelFacing`): when this particular travel doesn't need a genuine
  // left-right reversal, hold the committed facing fixed for the WHOLE flight rather than letting flightPose's
  // moment-to-moment tangent re-decide it frame to frame - that used to read as a flip immediately followed by
  // a flip back for an overall-vertical move (e.g. two menu options stacked on the same side).
  const holdFacing = !!target.holdFacing && (facing ? facing.holdsFacing : endFlipX === buddy.flipX);
  let prevElapsedMs = 0;
  let prevAngleDeg = pose.angle;
  pose.scaleX = 1;
  return scene.tweens.add({
    targets: progress, t: 1, duration: WS_BUDDIES.driftMs, ease: 'Sine.easeInOut',
    onUpdate: (tween) => {
      const deltaMs = Math.max(0, tween.elapsed - prevElapsedMs);
      prevElapsedMs = tween.elapsed;
      // `turn.flipX` (the previous frame's COMMITTED facing, which lags a turn in progress) is the dead-zone
      // hysteresis arg; `prevAngleDeg`/`dtSec` opt in to the swoop's angle damping (see flightPose's doc).
      const p = flightPose(from, to, progress.t, opts, turn.flipX, prevAngleDeg, deltaMs / 1000);
      prevAngleDeg = p.angle;
      pose.x = p.x; pose.y = p.y; pose.angle = p.angle;
      const desiredFlipX = holdFacing ? opts.startFlipX : p.flipX;
      pose.scaleX = advanceTurnSkew(turn, desiredFlipX, deltaMs);
      buddy.setFlipX(turn.flipX);
    },
    onComplete: () => {
      pose.x = to.x; pose.y = to.y; pose.angle = endAngle; pose.scaleX = 1;
      buddy.setFlipX(endFlipX);
    },
  });
}

export interface FriendPreviewHandle {
  /** Swap the previewed creature - e.g. as the kid arrows to a new highlighted option, or focus moves to a new
   *  station. "Just Me" (no art) hides the image. No-op if the variant is already showing. */
  setVariant(variantId: string): void;
  /** Stops the loop and removes the image. Safe to call more than once. */
  destroy(): void;
}

/** The two anchors a Friend preview can be pinned to: the aerial orbit circles `center` (chest/wing height),
 *  while a `friend:ground` creature paces back and forth at `ground` (floor level) instead - see `friendIsGrounded`. */
export interface FriendAnchors { center: () => FlightPoint; ground: () => FlightPoint }

/**
 * Mounts a live creature preview that continuously moves beside `anchors` (functions, so they can track a moving
 * or zooming model) rather than sitting still: used both for the Friend select screen, so the highlighted
 * creature shows up immediately instead of only after confirming and returning to the room, and as a drop-in
 * replacement for the room's static "parked at home" idle pose so the Friend visibly keeps its owner company.
 * `facing` biases which side counts as the front arc the aerial orbit hurries through (see `BUDDY_ORBIT.frontArcDeg`)
 * so the loop can be told to stay clear of a face known to be looking in that direction; defaults to the right.
 *
 * A `friend:ground` variant (Squirrel today, via `friendIsGrounded`) paces at floor level instead of flying the
 * aerial orbit; switching variants via `setVariant` picks the right mode for the new creature automatically.
 * Depth is recomputed every frame from `friendDepth` so the creature passes behind the faery rig (depth 100)
 * crossing one way and in front crossing the other, instead of sitting at one fixed depth for the whole preview.
 */
export function mountFriendOrbit(
  scene: Phaser.Scene, anchors: FriendAnchors, size: number, variantId: string, facing: 1 | -1 = 1,
  // The station zooms its model inside a `world` container, so the creature has to live in the same container
  // to share that transform; mounted at scene root it would sit in raw screen space and ignore the zoom.
  parent?: Phaser.GameObjects.Container,
): FriendPreviewHandle {
  let image: Phaser.GameObjects.Image | undefined;
  let baseScale = 1;
  let elapsedSec = 0;
  let isHopping = false;
  let currentVariantId = '';
  const orbit: OrbitState = initOrbitState();
  const pace: PaceState = initPaceState();
  const turn: TurnSkew = initTurnSkew(false);

  const setVariant = (id: string) => {
    image?.destroy();
    image = undefined;
    const spec = faeryFriendArt(id);
    if (!spec) return;
    isHopping = friendHops(id);
    currentVariantId = id;
    const home = isHopping ? anchors.ground() : anchors.center();
    image = partImage(scene, spec, home.x, home.y);
    parent?.add(image);
    baseScale = size / Math.max(image.width, image.height);
    image.setScale(baseScale);
    // Reset motion state for the (possibly new) mode so switching friends never inherits a stale orbit angle or
    // pacing offset from whatever the previously-previewed creature was doing.
    Object.assign(orbit, initOrbitState());
    Object.assign(pace, initPaceState(image.flipX));
    turn.flipX = image.flipX;
    turn.targetFlipX = undefined;
    turn.elapsedMs = undefined;
  };
  setVariant(variantId);

  const onUpdate = (_time: number, deltaMs: number) => {
    if (!image) return;
    // Clamp dt so a stutter (tab switch, a slow frame while the station camera zooms) can't fling the orbit
    // angle forward in one jump; advanceOrbit is itself continuous, so this only guards the frame-to-frame step.
    const dtSec = Math.min(0.05, deltaMs / 1000);
    elapsedSec += dtSec;
    const pose = isHopping ? advancePace(pace, anchors.ground(), dtSec, true, currentVariantId) : advanceOrbit(orbit, anchors.center(), dtSec, facing);
    // A milder breathing pulse than the shared default's full +/-13% (WS_FRIEND.scale's doc): the full amplitude,
    // stacked with the turn-skew squash below, used to read as the whole creature growing and shrinking rather
    // than gently breathing.
    const rawPulse = buddyPulse(elapsedSec, 8, false);
    const pulse = 1 + (rawPulse - 1) * WS_FRIEND.scale.pulseDamp;
    // A shallower squash floor than flyBuddy's travel turn (BUDDY_TURN.minScaleX = 0.4): that squash is fine for
    // a single "whoosh" turn mid-flight, but the orbit/pace's own facing flip repeats every lap or every ground
    // reversal, so the full squash there read as constant resizing rather than an occasional turn.
    const scaleXMul = advanceTurnSkew(turn, pose.flipX, deltaMs, WS_FRIEND.scale.turnMinScaleX);

    // For hopping creatures, apply squash/stretch during the hop cycle (kept at full strength - this is meant to
    // read as a hop's squash, not damped the way the breathing pulse and turn squash are above).
    let scaleYMul = 1;
    if (isHopping) {
      const hop = hopMetrics(currentVariantId);
      const tCycle = ((pace.hopElapsedMs ?? 0) % hop.duration) / hop.duration;
      const phase = hopPhase(tCycle, currentVariantId);
      scaleYMul = phase.squashY;
    }

    // Safety-net clamp on the FINAL combined multiplier (pulse * squash), so the creature's body never reads as
    // changing size overall even if future tuning pushes the factors above back up (see WS_FRIEND.scale's doc).
    const clamp = (m: number) => Math.max(WS_FRIEND.scale.minMul, Math.min(WS_FRIEND.scale.maxMul, m));

    // A hopper never crosses behind her (it stays on her near side at floor level), so it always reads
    // as in front; the aerial orbit's depth comes from which half of its ellipse it's currently on.
    const depth = isHopping ? WS_FRIEND.depth.front : friendDepth(pose.y, anchors.center().y - BUDDY_ORBIT.liftPx);
    image.setPosition(pose.x, pose.y).setAngle(isHopping ? 0 : pose.angle).setFlipX(turn.flipX)
      .setScale(baseScale * clamp(pulse * scaleXMul), baseScale * clamp(pulse * scaleYMul)).setDepth(depth);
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
