import { WS_RUN } from '../../config';
import type { ScenarioPlayer } from '../types';
import { along, shake } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import { doorway, frostedArch, iceSeal, SNOW_DEPTH, snowPath, woodenDoor } from './kit/frozenDoorArt';
import { ensurePaintedTexture, loadPaintedImage } from '../../art/paint/painted';
import { castWand, walkFaery } from './kit/wandStage';

const T = WS_RUN.faeryWand.frozenDoor;
const DOOR = 1330;
const LEVEL = 'frozenDoor.melt';

const frozenDoor: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'frozenDoor',
  async play(ctx) {
    const level = Math.max(1, Math.min(T.iceWidth.length, ctx.stage.params[LEVEL] ?? 1)) - 1;
    const baseSeal = iceSeal(T.iceWidth[0], T.iceHeight[0]);
    await loadPaintedImage(baseSeal.key);
    if (!ctx.layer.scene) return;
    const paintedSeal = ensurePaintedTexture(ctx.scene, baseSeal.key) !== null;
    const stage = new SideStage(ctx, {
      worldW: 2380,
      sky: ['#8fbadd', '#ece6f0'],
      segments: [],
      hills: [
        { color: '#bacfe7', h: 470, f: 0.15, waves: 2, dy: 80 },
        { color: '#dbe9f6', h: 222, f: 0.31, waves: 2, seed: 5, dy: 30 },
      ],
      clouds: 3,
      groundFrac: 0.7,
    });
    stage.fx.seed(ctx.rng);
    stage.lead = 0.4;
    stage.place(315);
    const { car } = stage;
    car.setScale(stage.k < 1 ? 0.94 : 0.83);
    stage.add('back', ctx.scene.add.tileSprite(0, -58, stage.worldW, SNOW_DEPTH, snowPath(ctx.scene)).setOrigin(0));
    for (const x of [112, 270, 435, 690, 1000, 1660, 1790, 2170]) {
      stage.put('back', P.pine(true), x, ctx.rng.int(-62, -45), ctx.rng.range(0.66, 1.28));
    }
    for (const x of [70, 515, 815, 1780, 2050]) {
      stage.put('front', P.snowChunk(), x, ctx.rng.int(42, 100), ctx.rng.range(0.8, 1.35));
    }
    stage.put('back', frostedArch(), DOOR, 0);
    const opening = stage.put('back', doorway(), DOOR, 0).setName('faery-doorway').setVisible(false);
    const wood = stage.put('front', woodenDoor(), DOOR - 115, 0);
    const puddle = stage.add('back', ctx.scene.add.ellipse(DOOR, 13, 256, 33, 0x6bb8d9, 0).setScale(0.2, 0.5));
    const ice = stage.put('front', paintedSeal ? baseSeal : iceSeal(T.iceWidth[level], T.iceHeight[level]), DOOR, 1)
      .setName('faery-frozen-ice');
    if (paintedSeal) ice.setScale(ice.scaleX * T.iceWidth[level] / T.iceWidth[0], ice.scaleY * T.iceHeight[level] / T.iceHeight[0]);

    await walkFaery(stage, DOOR - 365, T.approachMs);
    const warm = ctx.computed.tags.has('element:fire');
    await castWand(stage, { x: DOOR - 35, y: -T.iceHeight[level] * 0.55 }, warm ? 0xffc75d : 0xc3dbff);
    if (!ctx.result.passed) {
      stage.fx.burst(stage.layers.front, 'snow', DOOR - 26, -T.iceHeight[level] * 0.64, 7);
      await shake(ctx, ice, warm ? 9 : 4, T.fizzleMs, 'x');
      ctx.audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    ctx.audio.sfx('splash', { volume: 0.35, rate: 1.25 });
    stage.fx.burst(stage.layers.front, 'drops', DOOR, -126, 11);
    const { scaleX, scaleY } = ice;
    await along(ctx, T.meltMs, (t) => {
      ice.setScale(scaleX * (1 - t * 0.38), scaleY * (1 - t * 0.97)).setAlpha(1 - t);
      puddle.setScale(0.2 + t * 0.8, 0.5 + t * 0.5).setFillStyle(0x6bb8d9, t * 0.67);
    }, 'Sine.easeInOut');
    ice.setVisible(false);
    opening.setVisible(true);
    await ctx.tween({ targets: wood, scaleX: wood.scaleX * 0.16, duration: T.openMs, ease: 'Sine.easeInOut' });
    // Once open, the swung-back door is no longer something she needs to pass behind: move it off the
    // `front` layer so she walks in front of it on her way through the opening (it stayed on `front` while
    // closed so the frozen seal read correctly against it).
    stage.add('back', wood);
    await walkFaery(stage, DOOR - 90, T.enterMs);
    ctx.audio.sfx('sparkle', { volume: 0.6 });
    await ctx.tween({ targets: car, x: DOOR + 16, alpha: 0, duration: 620, ease: 'Sine.easeIn' });
    await ctx.wait(WS_RUN.winHoldMs);
  },
};

export default frozenDoor;
