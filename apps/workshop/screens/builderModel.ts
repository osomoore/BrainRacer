import type Phaser from 'phaser';
import { FAERY_BUILDER_BOUNDS, FaeryBuilderRig, type BuilderRig } from '../art/faery/builderRig';
import type { FaeryView } from '../art/faery/lineupParts';
import { WS_ROOM } from '../config';
import type { PaneContext } from '../core/runtime';
import type { Model, WorkshopId } from '../core/types';
import { Button, type ButtonOpts } from '../ui/Button';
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

export function faeryRoomViewPosition(layout: RoomLayout, kind: LayoutKind) {
  const { w, h, roomY } = WS_ROOM.faeryViewToggle;
  return { x: layout.model.x, y: roomY[kind], w, h };
}

export function faeryViewButton(
  ctx: PaneContext, rig: FaeryBuilderRig, position: Pick<ButtonOpts, 'x' | 'y'>,
  allow: () => boolean, change?: () => void,
): Button {
  const { scene } = ctx;
  const label = (view: FaeryView) => view === 'front' ? 'View: Front' : 'View: Profile';
  const { w, h } = WS_ROOM.faeryViewToggle;
  const button = new Button(scene, { ...position, w, h, color: 0xe9dcff, fontSize: 42, label: label(faeryBuilderView(scene)), onClick: () => {
    if (!allow()) return;
    const next = faeryBuilderView(scene) === 'front' ? 'side' : 'front';
    faeryViews.set(scene, next);
    rig.setView(next);
    button.setLabel(label(next));
    ctx.audio.sfx('click');
    change?.();
  } });
  return button.setName('faery-view-toggle');
}
