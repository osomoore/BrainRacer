/** Backdrop: sky (stretched gradient or wallpaper tile), a far band tile at the horizon, and seeded scattered props. */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH, type BuildBackdrop } from '../../core/runtime';
import { stuntTexture } from '../paint/painted';
import { FAR_SIZE, PROP_SIZE, SKY_TILED } from '../paint/drawThemes';
import { K } from '../textures';
import { mulberry32, tiledRect } from './geom';

const PROP_ALPHA = 0.55;
/** Props live on a global grid of CELL x CELL world cells, seeded by (theme, cell): adjacent panels join with no seam and no doubles. */
const CELL = 720;
const MAX_ROWS = 6;
const THEME_SALT: Record<string, number> = { toyroom: 11, desert: 23, snowpeak: 37, beach: 53, night: 71 };

/** Which world cells a panel's backdrop owns for props: its own span (the first panel also reaches left past its start). Pure. */
export function ownedCells(x0: number, x1: number): number[] {
  const out: number[] = [];
  for (let ix = Math.floor(x0 / CELL); ix * CELL < x1; ix++) out.push(ix);
  return out;
}

export const buildBackdrop: BuildBackdrop = (scene, theme, geom, _seed) => {
  const A = STUNT_ART;
  const first = !geom.handover;
  const x0 = geom.originX - A.backdropPadX, x1 = geom.nextOriginX + A.backdropPadX;
  const yTop = geom.groundY - (geom.maxHeight + A.backdropPadUnits) * geom.unitPx, yBot = geom.groundY + A.backdropBelow;
  const w = x1 - x0, h = yBot - yTop;
  const objs: { destroy(): void }[] = [];

  // Sky and far band span beyond both walls and are world-anchored (tile phase from world x), so neighbours overlap invisibly.
  const skyKey = stuntTexture(scene, K.sky[theme]);
  if (SKY_TILED[theme]) {
    // World-aligned tile images, edge pieces cropped (a tile sprite would allocate one canvas as big as the whole backdrop).
    const frame = scene.textures.getFrame(skyKey);
    for (const tile of tiledRect(x0, yTop, w, h, frame.width, frame.height)) {
      const img = scene.add.image(tile.x - tile.u, tile.y - tile.v, skyKey).setOrigin(0, 0).setDepth(DEPTH.backdrop);
      objs.push(img.setCrop(tile.u, tile.v, tile.w, tile.h));
    }
  } else objs.push(scene.add.image(x0, yTop, skyKey).setOrigin(0, 0).setDisplaySize(w, h).setDepth(DEPTH.backdrop));

  // The far band is a row of world-aligned images (a tile sprite would allocate one canvas as wide as the whole backdrop).
  const farKey = stuntTexture(scene, K.far[theme]);
  for (let ix = Math.floor(x0 / FAR_SIZE[0]); ix * FAR_SIZE[0] < x1; ix++) {
    objs.push(scene.add.image(ix * FAR_SIZE[0], geom.groundY + 40, farKey).setOrigin(0, 1).setDepth(DEPTH.backdrop + 1));
  }

  const tweens: Phaser.Tweens.Tween[] = [];
  const salt = THEME_SALT[theme] ?? 1;
  // Tall (Freestyle) skies get sparser rows: at most MAX_ROWS rows of props however high the panel is.
  const skyH = geom.groundY - 160 - (yTop + 60), rowH = Math.max(CELL, skyH / MAX_ROWS);
  const rows = Math.max(1, Math.ceil(skyH / rowH));
  for (const ix of ownedCells(first ? x0 : geom.originX, geom.nextOriginX)) {
    for (let iy = 0; iy < rows; iy++) {
      const rnd = mulberry32(((ix * 73856093) ^ (iy * 19349663) ^ (salt * 83492791)) >>> 0);
      if (rnd() > 0.92) continue;
      // the third prop is the "one of" sun / moon / cloud: rare, and only in the top row for sun and moon
      let pi = Math.floor(rnd() * 2);
      if (rnd() < 0.12 && (iy === 0 || (theme !== 'desert' && theme !== 'night'))) pi = 2;
      const key = stuntTexture(scene, K.props[theme][pi]);
      const sc = 0.8 + rnd() * 1.1;
      const x = ix * CELL + rnd() * CELL, y = yTop + 60 + iy * rowH + rnd() * rowH;
      if (y > geom.groundY - 160) continue;
      const im = scene.add.image(x, y, key).setScale(sc).setAlpha(PROP_ALPHA).setAngle(-10 + rnd() * 20).setDepth(DEPTH.backdrop + 2);
      objs.push(im);
      // Cheap life: tweens only (no per-frame code). Sun spins, night props twinkle, clouds drift, the rest bob and sway.
      const dur = 1800 + rnd() * 1600, bob = A.party.bobPx;
      if (theme === 'desert' && pi === 2) tweens.push(scene.tweens.add({ targets: im, angle: im.angle + 360, duration: 26000, repeat: -1 }));
      else if (theme === 'night') tweens.push(scene.tweens.add({ targets: im, alpha: { from: PROP_ALPHA * 0.5, to: PROP_ALPHA * 1.3 }, duration: dur, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      else if (pi === 2 && (theme === 'snowpeak' || theme === 'beach')) tweens.push(scene.tweens.add({ targets: im, x: x + 90, duration: 7000 + rnd() * 3000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      else tweens.push(scene.tweens.add({ targets: im, y: y - bob, angle: im.angle + 6, duration: dur, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    }
  }
  void PROP_SIZE;
  return { destroy() { tweens.forEach((t) => t.remove()); objs.forEach((o) => o.destroy()); } };
};
