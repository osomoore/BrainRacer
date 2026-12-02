/** One-time, profile-synced introduction to Adventure Workshop. */
import type { PaneContext, Screen, ScreenFactory } from '../core/runtime';
import type { ShellPaneContext } from '../shell/paneContext';
import { shell } from '../shell/shell';
import { Button } from '../ui/Button';
import { FocusGroup } from '../ui/FocusGroup';
import { addHeader } from '../ui/screenChrome';
import { COLORS, makeText } from '../ui/style';

const welcomeScreen: ScreenFactory = (): Screen => {
  let ctx: ShellPaneContext;
  let group: FocusGroup;
  const objs: Phaser.GameObjects.GameObject[] = [];

  const continueOn = () => {
    const id = ctx.profileId;
    if (id) shell.store.setPlayer(id, { ...(shell.store.player(id) ?? ctx.save()), welcomeSeen: true });
    ctx.audio.sfx('sparkle');
    ctx.go('pickWorkshop');
  };

  return {
    create(c: PaneContext) {
      ctx = c as ShellPaneContext;
      ctx.audio.music('title');
      const { w, h } = ctx.size;
      const wide = ctx.layout === 'wide';
      const font = wide ? 54 : 46;
      objs.push(addHeader(ctx, 'Welcome, builder!', 130));
      objs.push(makeText(ctx.scene, w / 2, h * 0.36, 'Read each test carefully.', {
        size: font, color: COLORS.paper, stroke: COLORS.ink, wrap: w - 100,
      }));
      objs.push(makeText(ctx.scene, w / 2, h * 0.49, 'Build a racer or dino, then test it!', {
        size: font, color: COLORS.paper, stroke: COLORS.ink, wrap: w - 100,
      }));
      objs.push(makeText(ctx.scene, w / 2, h * 0.62, 'Unlock new abilities every 10 missions you finish!', {
        size: font, color: COLORS.yellow, stroke: COLORS.ink, wrap: w - 100,
      }));
      const button = new Button(ctx.scene, {
        x: w / 2, y: h * 0.82, w: Math.min(w - 100, wide ? 620 : 700), h: 130,
        label: 'Let’s go!', fontSize: 52, color: COLORS.green, onClick: continueOn,
      });
      objs.push(button);
      group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
      group.set([button]);
      group.focus(button);
    },
    update() {
      for (const action of ctx.input.poll()) {
        if (action === 'back') { continueOn(); return; }
        group.handle(action);
      }
    },
    destroy() {
      group?.destroy();
      objs.forEach((o) => o.destroy());
      objs.length = 0;
    },
  };
};

export default welcomeScreen;
