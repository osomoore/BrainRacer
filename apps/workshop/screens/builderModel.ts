import type Phaser from 'phaser';
import { FAERY_BUILDER_BOUNDS, FaeryBuilderRig, type BuilderRig } from '../art/faery/builderRig';
import type { FaeryView } from '../art/faery/lineupParts';
import { WS_ROOM } from '../config';
import type { PaneContext } from '../core/runtime';
import type { Model, WorkshopId } from '../core/types';
import { Button, type ButtonOpts } from '../ui/Button';
import { COLORS } from '../ui/style';
import type { LayoutKind, RoomLayout } from './room/layout';

const faeryViews = new WeakMap<Phaser.Scene, FaeryView>();

export const faeryBuilderView = (scene: Phaser.Scene): FaeryView => faeryViews.get(scene) ?? 'front';

export function buildBuilderModel(ctx: PaneContext, ws: WorkshopId, model: Model): BuilderRig {
  if (ws === 'faery') return new FaeryBuilderRig(ctx.scene, model, faeryBuilderView(ctx.scene));
  return ctx.buildRig(ctx.scene, ws, model, 'side');
}

export function builderReferenceBounds(ctx: PaneContext, ws: WorkshopId, model: Model) {
  if (ws === 'faery') return FAERY_BUILDER_BOUNDS;
  const reference = buildBuilderModel(ctx, ws, { ...model, size: ws === 'dino' ? 'size.huge' : 'size.big' });
  const { x, y, width, height } = reference.root.getBounds();
  reference.destroy();
  return { x, y, width, height };
}

/** `_kind` is unused now that the room's toggle lives in a fixed corner of the pane rather than a per-layout
 *  y position, but kept so callers (both layouts) and the avoid-list this feeds `roomReferenceFit` don't need
 *  their own call-site changes. */
export function faeryRoomViewPosition(layout: RoomLayout, _kind: LayoutKind) {
  const { w, h, roomInset } = WS_ROOM.faeryViewToggle;
  return { x: layout.size.w - roomInset, y: layout.size.h - roomInset, w, h };
}

/** Baked rotate-symbol icon (see run/ffIcon.ts's `fastForwardTexture` for the same bake-once-per-scene pattern;
 *  rule 15: never draw paths in a live Graphics) for the view toggle button - a plain circular arrow with one
 *  open end and an arrowhead, rather than a "View: Front/Profile" text label (rule 14: no word popups). */
function rotateIconTexture(scene: Phaser.Scene): string {
  const key = 'ws:faery-view-rotate-icon';
  if (scene.textures.exists(key)) return key;
  const DEG = Math.PI / 180;
  const size = 64, cx = size / 2, cy = size / 2, r = 20, strokeW = 7;
  const start = -40 * DEG, end = 230 * DEG;
  const g = scene.make.graphics({}, false);
  g.lineStyle(strokeW, COLORS.ink, 0.82);
  g.beginPath();
  g.arc(cx, cy, r, start, end, false);
  g.strokePath();
  // Arrowhead at the arc's leading (end) point, tangent to the curve there, so it reads as the direction of spin.
  const hx = cx + Math.cos(end) * r, hy = cy + Math.sin(end) * r;
  const tangent = end + Math.PI / 2;
  const ah = 11;
  g.fillStyle(COLORS.ink, 0.82);
  g.fillTriangle(
    hx + Math.cos(tangent) * ah, hy + Math.sin(tangent) * ah,
    hx + Math.cos(end + 2.1) * ah * 0.62, hy + Math.sin(end + 2.1) * ah * 0.62,
    hx + Math.cos(end - 0.55) * ah * 0.62, hy + Math.sin(end - 0.55) * ah * 0.62,
  );
  g.generateTexture(key, size, size);
  g.destroy();
  return key;
}

export function faeryViewButton(
  ctx: PaneContext, rig: FaeryBuilderRig, position: Pick<ButtonOpts, 'x' | 'y'>,
  allow: () => boolean, change?: () => void,
): Button {
  const { scene } = ctx;
  const { w, h } = WS_ROOM.faeryViewToggle;
  const icon = scene.add.image(0, 0, rotateIconTexture(scene));
  const button = new Button(scene, { ...position, w, h, color: 0xe9dcff, icon, onClick: () => {
    if (!allow()) return;
    const next = faeryBuilderView(scene) === 'front' ? 'side' : 'front';
    faeryViews.set(scene, next);
    rig.setView(next);
    ctx.audio.sfx('click');
    change?.();
  } });
  return button.setName('faery-view-toggle');
}
