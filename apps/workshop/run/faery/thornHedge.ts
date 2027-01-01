import { successAnchor } from './kit/successFx';
import { WS_RUN } from '../../config';
import type { ScenarioPlayer } from '../types';
import { along } from '../common/fx';
import { facetPlays, playsUntilGag } from '../common/plan';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import { bramble, MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { ensurePaintedTexture, loadPaintedImage } from '../../art/paint/painted';

const T = WS_RUN.thornHedge;
const OVER = 'thornHedge.over';
const FIRST_HEDGE = 1200;
const HEDGE_SPACING = 1470;

const thornHedge: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'thornHedge',
  async play(ctx) {
    const reached = playsUntilGag(facetPlays(ctx.stage, ctx.result, ctx.requirements));
    const paintedBramble = bramble(410, 255, 71);
    await loadPaintedImage(paintedBramble.key);
    if (!ctx.layer.scene) return;
    const hasPaintedBramble = ensurePaintedTexture(ctx.scene, paintedBramble.key) !== null;
    const airborne = reached.some((play) => play.facet === OVER);
    const worldW = FIRST_HEDGE + (reached.length - 1) * HEDGE_SPACING + 1250;
    const stage = new SideStage(ctx, {
      worldW,
      sky: ['#a9cee9', '#fff0cd'],
      segments: [],
      // Keep the full takeoff and landing in shot. Ground runs frame the character higher.
      groundFrac: airborne ? 0.78 : 0.68,
      hills: [
        { color: '#aace9d', h: 222, f: 0.16, waves: 2, dy: 58 },
        { color: '#82b588', h: 150, f: 0.34, waves: 2, seed: 3, dy: 22 },
      ],
      clouds: 5,
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? (airborne ? 0.84 : 0.94) : (airborne ? 0.69 : 0.81));
    stage.add('back', ctx.scene.add.tileSprite(0, -42, worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    const shadow = ctx.scene.add.ellipse(0, 4, 142, 21, 0x254a36, 0.3);
    stage.add('back', shadow);
    const syncShadow = () => {
      const air = Math.min(1, -faery.y / 440);
      shadow.setX(faery.x).setScale(1 - air * 0.55, 1).setAlpha(0.3 - air * 0.18);
    };
    for (let x = 135; x < worldW; x += ctx.rng.int(240, 430)) {
      stage.put('back', P.tree(ctx.rng.pick(['#789f70', '#87ad78', '#739e7a'])), x, -40, ctx.rng.range(0.43, 0.78)).setAlpha(0.72);
    }
    for (let x = 120; x < worldW; x += 230) {
      for (let i = 0; i < 3; i++) {
        stage.put('front', P.flower(ctx.rng.pick(['#f4a8bf', '#ffdd8c', '#f2dedb'])), x + ctx.rng.range(-95, 95), ctx.rng.range(46, 110), ctx.rng.range(0.6, 1.2));
      }
    }
    const putBramble = (width: number, height: number, seed: number, x: number) => {
      if (!hasPaintedBramble) return stage.put('front', bramble(width, height, seed), x, 4);
      const hedge = stage.put('front', paintedBramble, x, 4);
      hedge.setScale(hedge.scaleX * width / 410, hedge.scaleY * height / 255);
      return hedge.setFlipX(seed !== 71);
    };
    const obstacles = reached.map(({ facet, level, gag }, i) => {
      const x = FIRST_HEDGE + i * HEDGE_SPACING;
      const fly = facet === OVER;
      const height = fly ? T.canopyHeight[Math.min(level, T.canopyHeight.length) - 1] : 325;
      const width = fly ? 410 : T.thicketWidth[Math.min(level, T.thicketWidth.length) - 1];
      const half = width / 2;
      const left = putBramble(fly ? width : half + 46, height, 71, fly ? x : x - half / 2);
      if (fly) left.setName('faery-fly-over-hedge');
      const right = fly ? undefined : putBramble(half + 46, height - 30, 117, x + half / 2);
      return { fail: gag, x, fly, height, half, left, right };
    });
    stage.lead = 0.39;
    stage.place(330);
    syncShadow();

    const move = (x: number, y: number, ms: number, ease = 'Sine.easeInOut') => {
      const fromX = faery.x, fromY = faery.y;
      return along(ctx, ms, (t) => {
        faery.setPosition(fromX + (x - fromX) * t, fromY + (y - fromY) * t);
        syncShadow();
      }, ease);
    };
    const walk = (x: number, ms: number) => {
      rig.play('walk');
      audio.sfx('step', { volume: 0.45 });
      return move(x, 0, ms);
    };

    for (const { fail, x, fly, height, half, left, right } of obstacles) {
      const near = x - half, far = x + half;
      await walk(near - 210, T.approachMs);
      if (fly) {
        rig.play('flap');
        audio.sfx('flap');
        const lift = fail ? height * 0.55 : height + 55;
        await move(near - 64, -lift, T.riseMs);
        if (fail) {
          // Meet the curved edge at the flying faery's feet, inside the outer bounds of the hedge image.
          const contactRise = lift + 20 * faery.scaleY;
          const edge = x - half * Math.sqrt(Math.max(0, 1 - (contactRise / height) ** 2));
          await move(edge - 8 * faery.scaleX, -lift, 240, 'Sine.easeOut');
          stage.fx.burst(stage.layers.front, 'leaves', edge, -contactRise, 4, { lifespan: 400 });
        } else {
          await move(far + 115, -lift, T.crossMs, 'Linear');
          successAnchor(stage, rig, 'wingTipL');
          audio.sfx('sparkle');
          await move(far + 270, 0, T.landMs);
        }
      } else if (right) {
        await walk(near - 49, T.riseMs);
        audio.sfx('rustle');
        const leftX = left.x, rightX = right.x;
        const open = fail ? 0.18 : 1;
        await along(ctx, fail ? 400 : T.pushMs, (t) => {
          const sway = Math.sin(Math.PI * t) * open;
          left.setX(leftX - 80 * sway).setAngle(-23 * sway);
          right.setX(rightX + 78 * sway).setAngle(25 * sway);
          faery.setAngle(8 * sway);
          if (!fail) faery.x = near - 49 + (2 * half + 175) * t;
          syncShadow();
        }, 'Sine.easeInOut');
        left.setX(leftX).setAngle(0);
        right.setX(rightX).setAngle(0);
        faery.setAngle(0);
        stage.fx.burst(stage.layers.front, 'leaves', fail ? near : far, -110, 6, { lifespan: 650 });
      }
      if (fail) {
        audio.sfx('boing', { volume: 0.6 });
        rig.play('idle');
        const bumpX = faery.x, bumpY = faery.y;
        await along(ctx, T.recoilMs, (t) => {
          faery.setPosition(bumpX - 152 * t, bumpY * (1 - t) - Math.sin(t * Math.PI) * 44);
          faery.setAngle(-15 * Math.sin(t * Math.PI));
          syncShadow();
        }, 'Quad.easeOut');
        faery.setPosition(bumpX - 152, 0).setAngle(0);
        syncShadow();
        audio.sfx('sad');
        await ctx.wait(WS_RUN.failHoldMs);
        return;
      }
      rig.play('idle');
    }
    await walk(faery.x + 220, T.finishMs);
    rig.play('celebrate');
    successAnchor(stage, rig, 'wingTipL');
    audio.sfx('sparkle');
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default thornHedge;
