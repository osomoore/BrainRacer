/** Swatch pictures for the station strip: a render of the model with ONLY that variant changed, cropped on the part. */
import Phaser from 'phaser';
import type { PaneContext } from '../../core/runtime';
import type { Model, WorkshopId } from '../../core/types';
import type { BirthdayLooks } from '../../logic/birthdayRewards';
import { engine } from '../../logic';
import { friendSwatchTexture } from '../../art/faery/buddyArt';
import { elementSwatchTexture } from '../../art/faery/elementArt';
import { songSwatchTexture } from '../../art/faery/songArt';
import { buildBuilderModel, faeryBuilderView } from '../builderModel';
import { modelKey, withVariant } from './layout';

/** Returns the texture key of the swatch (rendered once, then cached by workshop, aspect, variant and the rest of the model). */
export function swatchTexture(
  ctx: PaneContext, ws: WorkshopId, model: Model, aspect: string, variant: string, size: number,
  looks?: BirthdayLooks,
): string {
  const scene = ctx.scene;
  const viewKey = ws === 'faery' ? `:${faeryBuilderView(scene)}` : '';
  // A part a birthday has repainted must show its earned appearance here too, not the plain one: the child
  // picked that look and expects to recognise it in the strip. It is part of the cache key for the same reason.
  const look = looks?.[variant];
  const key = `ws:sw:${ws}${viewKey}:${aspect}:${variant}:${size}:${look ?? ''}:${modelKey(model, aspect)}`;
  if (scene.textures.exists(key)) return key;
  if (ws === 'race' && aspect === 'extra' && variant === 'extra.none') {
    const icon = scene.add.graphics();
    icon.lineStyle(Math.max(4, size * 0.055), 0x9aa3b0, 1);
    icon.strokeRoundedRect(size * 0.2, size * 0.2, size * 0.6, size * 0.6, size * 0.12);
    icon.lineStyle(Math.max(3, size * 0.04), 0xc3c9d4, 1);
    icon.lineBetween(size * 0.35, size * 0.5, size * 0.65, size * 0.5);
    icon.generateTexture(key, size, size);
    icon.destroy();
    return key;
  }
  // Song, Element and Friend change nothing on the body, so a model render gives every variant one picture.
  if (ws === 'faery') {
    const drawn = aspect === 'song' ? songSwatchTexture(scene, variant, size)
      : aspect === 'element' ? elementSwatchTexture(scene, variant, size)
      : aspect === 'friend' ? friendSwatchTexture(scene, variant, size)
      : null;
    if (drawn) return drawn;
  }
  const rig = buildBuilderModel(ctx, ws, withVariant(model, aspect, variant), look ? { [variant]: look } : undefined);
  const f = rig.focus(aspect);
  // Size swatches share one scale (fit to the biggest size), so Small, Medium and Large really look different.
  const region = aspect === 'size' ? sharedRegion(ctx, ws, model, aspect)
    : (Math.max(rig.height, rig.width * 0.5) * 1.05) / Math.max(1, f.zoom);
  const k = size / region;
  rig.root.setPosition(size / 2 - f.x * k, size / 2 - f.y * k).setScale(k);
  const rt = scene.make.renderTexture({ x: 0, y: 0, width: size, height: size }, false) as Phaser.GameObjects.RenderTexture;
  rt.draw(rig.root);
  rt.saveTexture(key);
  rig.destroy();
  rt.destroy();
  return key;
}

const sharedRegions = new Map<string, number>();

/** The crop region that fits the largest variant of `aspect` (same model otherwise); cached per model. */
function sharedRegion(ctx: PaneContext, ws: WorkshopId, model: Model, aspect: string): number {
  const key = `${ws}:${aspect}:${modelKey(model, aspect)}`;
  const hit = sharedRegions.get(key);
  if (hit !== undefined) return hit;
  let region = 0;
  for (const v of engine.catalog(ws).variants) {
    if (v.aspect !== aspect) continue;
    const rig = ctx.buildRig(ctx.scene, ws, withVariant(model, aspect, v.id), 'side');
    region = Math.max(region, Math.max(rig.height, rig.width) * 1.08); // the whole vehicle, no part zoom
    rig.destroy();
  }
  sharedRegions.set(key, region);
  return region;
}
