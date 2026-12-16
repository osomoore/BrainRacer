import { faeryBuddyArt } from '../../art/faery/buddyArt';
import { animateWren } from '../../art/faery/buddyMotion';
import { faeryTravelArt } from '../../art/faery/lateTravelArt';
import { faeryNewStructures } from '../../art/faery/newStructuresArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { walkFaery } from './kit/wandStage';

const TOWER_X = 1280;
/** Window height above the ground line, in world units. */
const LEDGE_Y = -600;

const tallTower: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'tallTower',
  async play(ctx) {
    const stage = new SideStage(ctx, {
      worldW: 1860, groundFrac: 0.88, sky: ['#9fd4ee', '#f3e7c4'], clouds: 3,
      hills: [{ color: '#a8c58d', h: 150, f: 0.2 }, { color: '#85a97e', h: 104, f: 0.3 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.7 : 0.82);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [300, 700, 1700]) stage.put('back', P.tree('#83a877'), x, -26, 0.44);

    stage.put('back', faeryTravelArt.tower, TOWER_X, -8, 1).setName('faery-tower');
    stage.put('back', faeryNewStructures.towerLedge, TOWER_X + 6, LEDGE_Y, 0.9).setName('faery-tower-ledge');
    // A friend waits at the window, which is the whole reason for going up.
    const friend = stage.put('front', faeryBuddyArt.wren, TOWER_X + 48, LEDGE_Y - 26, 0.6);
    animateWren(ctx.scene, friend, 0.6);

    // Climbing and flying are both valid answers, so play whichever one she actually brought.
    const stats = ctx.computed.stats;
    const flying = (stats.fly ?? 0) >= (stats.climb ?? 0);
    if (!flying) stage.put('front', faeryNewStructures.escapeLadder, TOWER_X - 92, -12, 0.95);

    stage.place(300);
    await walkFaery(stage, TOWER_X - (flying ? 240 : 140), 1250);

    const reach = ctx.result.passed ? LEDGE_Y + 36 : LEDGE_Y * 0.46;
    const fromY = faery.y;
    const climbX = faery.x;
    rig.play(flying ? 'flap' : 'walk');
    await along(ctx, flying ? 1250 : 1450, (t) => {
      faery.setY(fromY + (reach - fromY) * t);
      // Flying drifts in toward the wall; climbing hugs it with a little hand-over-hand sway.
      faery.setX(flying ? climbX + 150 * t : climbX + Math.sin(t * Math.PI * 6) * 7);
    }, 'Sine.easeInOut');

    if (!ctx.result.passed) {
      // Short of the window: she runs out of lift and comes back down to the grass.
      rig.play(flying ? 'idle' : 'tumble');
      audio.sfx('sad');
      const stalledY = faery.y;
      await along(ctx, 620, (t) => faery.setY(stalledY + (0 - stalledY) * t), 'Sine.easeIn');
      faery.setY(0);
      rig.play('idle');
      stage.fx.burst(stage.layers.front, 'dust', faery.x, 0, 6);
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    rig.play('celebrate');
    await ctx.tween({ targets: friend, y: friend.y - 14, duration: 200, yoyo: true, repeat: 1, ease: 'Sine.inOut' });
    stage.fx.burst(stage.layers.front, 'sparkle', faery.x, faery.y - 40, 9);
    audio.sfx('sparkle', { volume: 0.55 });
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default tallTower;
