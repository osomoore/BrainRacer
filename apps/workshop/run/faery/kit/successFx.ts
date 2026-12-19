import type { ModelRig } from '../../../core/runtime';
import { WS_FAERY_FX } from '../../../config';
import { positionedAnchor } from '../../common/elementTrailMath';
import type { FxKind } from '../../common/fx';
import type { SideStage } from '../../common/side';
import type { FaeryFxAnchorName } from '../../../art/faery/fxAnchors';

/** Small success punctuation at a changed object or a named, transformed faery anchor. */
export function successFx(stage: SideStage, point: { x: number; y: number }, kind: FxKind = 'sparkle'): void {
  const { count, scale, speed } = WS_FAERY_FX.success;
  stage.fx.burst(stage.layers.front, kind, point.x, point.y, count, { scale, speed });
}

export function successAnchor(stage: SideStage, rig: ModelRig, name: FaeryFxAnchorName, kind: FxKind = 'sparkle'): void {
  successFx(stage, positionedAnchor(rig.anchor(name), rig.root), kind);
}
