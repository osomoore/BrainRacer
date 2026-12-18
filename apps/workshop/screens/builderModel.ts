import type Phaser from 'phaser';
import { FAERY_BUILDER_BOUNDS, FaeryBuilderRig, type BuilderRig } from '../art/faery/builderRig';
import type { FaeryView } from '../art/faery/lineupParts';
import type { PaneContext } from '../core/runtime';
import type { Model, WorkshopId } from '../core/types';
import type { BirthdayLooks } from '../logic/birthdayRewards';

export const faeryBuilderView = (_scene: Phaser.Scene): FaeryView => 'front';

export function buildBuilderModel(ctx: PaneContext, ws: WorkshopId, model: Model, looks?: BirthdayLooks): BuilderRig {
  if (ws === 'faery') return new FaeryBuilderRig(ctx.scene, model, faeryBuilderView(ctx.scene), looks);
  return ctx.buildRig(ctx.scene, ws, model, 'side');
}

export function builderReferenceBounds(ctx: PaneContext, ws: WorkshopId, model: Model) {
  if (ws === 'faery') return FAERY_BUILDER_BOUNDS;
  const reference = buildBuilderModel(ctx, ws, { ...model, size: ws === 'dino' ? 'size.huge' : 'size.big' });
  const { x, y, width, height } = reference.root.getBounds();
  reference.destroy();
  return { x, y, width, height };
}
