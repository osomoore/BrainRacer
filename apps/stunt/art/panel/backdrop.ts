/** Backdrop: sky (stretched gradient or wallpaper tile), a far band tile at the horizon, and seeded scattered props. */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH, type BuildBackdrop } from '../../core/runtime';
import { stuntTexture } from '../paint/painted';
import { FAR_SIZE, PROP_SIZE, SKY_TILED } from '../paint/drawThemes';
import { K } from '../textures';
import { mulberry32 } from './geom';

const MAX_PROPS = 40;
const PROP_ALPHA = 0.55;

export const buildBackdrop: BuildBackdrop = (scene, theme, geom, seed) => {
  const A = STUNT_ART;
  const x0 = geom.originX - A.backdropPadX, x1 = geom.originX + geom.width + A.backdropPadX;
  const yTop = geom.groundY - (geom.maxHeight + A.backdropPadUnits) * geom.unitPx, yBot = geom.groundY + A.backdropBelow;
  const w = x1 - x0, h = yBot - yTop;
  const objs: { destroy(): void }[] = [];

  const skyKey = stuntTexture(scene, K.sky[theme]);
  objs.push(SKY_TILED[theme]
    ? scene.add.tileSprite(x0, yTop, w, h, skyKey).setOrigin(0, 0).setDepth(DEPTH.backdrop)
    : scene.add.image(x0, yTop, skyKey).setOrigin(0, 0).setDisplaySize(w, h).setDepth(DEPTH.backdrop));

  const far = scene.add.tileSprite(x0, geom.groundY + 40, w, FAR_SIZE[1], stuntTexture(scene, K.far[theme])).setOrigin(0, 1).setDepth(DEPTH.backdrop + 1).setAlpha(0.9);
  far.tilePositionX = x0;
  objs.push(far);

  const tweens: Phaser.Tweens.Tween[] = [];
  const rnd = mulberry32(seed * 7919 + 13);
  const n = Math.min(MAX_PROPS, Math.round((w * h) / (720 * 720)));
  let rareUsed = 0;
  for (let i = 0; i < n; i++) {
    // the third prop is the "one of" sun / moon / cloud: rare, and at most once for sun and moon
    let pi = Math.floor(rnd() * 2);
    if (rnd() < 0.12 && (rareUsed < 1 || (theme !== 'desert' && theme !== 'night'))) { pi = 2; rareUsed++; }
    const key = stuntTexture(scene, K.props[theme][pi]);
    const sc = 0.8 + rnd() * 1.1;
    const x = x0 + rnd() * w, y = yTop + 60 + rnd() * (geom.groundY - yTop - 160);
    const im = scene.add.image(x, y, key).setScale(sc).setAlpha(PROP_ALPHA).setAngle(-10 + rnd() * 20).setDepth(DEPTH.backdrop + 2);
    objs.push(im);
    // Cheap life: tweens only (no per-frame code). Sun spins, night props twinkle, clouds drift, the rest bob and sway.
    const dur = 1800 + rnd() * 1600, bob = A.party.bobPx;
    if (theme === 'desert' && pi === 2) tweens.push(scene.tweens.add({ targets: im, angle: im.angle + 360, duration: 26000, repeat: -1 }));
    else if (theme === 'night') tweens.push(scene.tweens.add({ targets: im, alpha: { from: PROP_ALPHA * 0.5, to: PROP_ALPHA * 1.3 }, duration: dur, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    else if (pi === 2 && (theme === 'snowpeak' || theme === 'beach')) tweens.push(scene.tweens.add({ targets: im, x: x + 90, duration: 7000 + rnd() * 3000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    else tweens.push(scene.tweens.add({ targets: im, y: y - bob, angle: im.angle + 6, duration: dur, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
  }
  void PROP_SIZE;
  return { destroy() { tweens.forEach((t) => t.remove()); objs.forEach((o) => o.destroy()); } };
};
