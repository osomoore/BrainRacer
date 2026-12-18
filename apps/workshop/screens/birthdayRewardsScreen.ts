import type Phaser from 'phaser';
import { birthdayArtUrl } from '../art/faery/birthdayArt';
import { loadBirthdayImage } from '../art/faery/birthdayTextures';
import { FaeryBuilderRig } from '../art/faery/builderRig';
import type { PaneContext, ScreenFactory } from '../core/runtime';
import { engine } from '../logic';
import { earnedBirthdayStories } from '../logic/birthdayRewards';
import { Button } from '../ui/Button';
import { FocusGroup } from '../ui/FocusGroup';
import { COLORS, backdropTexture, makeText } from '../ui/style';
import { addFaeryRoomPainting } from './room/faeryBackdrop';
import { roomBackdrop } from './room/backdrop';

const birthdayRewardsScreen: ScreenFactory = () => {
  let ctx: PaneContext;
  let group: FocusGroup | undefined;
  let rig: FaeryBuilderRig | undefined;
  let picture: Phaser.GameObjects.Container | undefined;
  let move: (delta: number) => void = () => {};
  let close: () => void = () => {};
  let age = 0;
  const objects: Phaser.GameObjects.GameObject[] = [];

  return {
    create(context, { aspect, variant }) {
      ctx = context;
      close = () => aspect ? ctx.go('station', { aspect }) : ctx.go('room');
      const admin = ctx.adminMode;
      const save = ctx.save();
      const progress = save.workshops.faery;
      if (!progress || ctx.workshop !== 'faery' ||
        (variant && (!aspect || !engine.availableFor('faery', progress, aspect).includes(variant)))) {
        close();
        return;
      }
      const earned = earnedBirthdayStories(progress.birthday).filter(({ reward }) => !variant || reward.parentVariantId === variant);
      const options = [undefined, ...earned];
      const saved = variant ? progress.faeryBirthdayLooks?.[variant] : progress.faeryBirthdayBackground;
      let index = Math.max(0, options.findIndex((story) => story?.id === saved));
      const { scene, size } = ctx;
      const { w, h } = size;
      const cx = w / 2;
      const title = makeText(scene, cx, 105, variant ? 'Appearance' : 'Room Backgrounds',
        { size: 66, color: COLORS.paper, stroke: COLORS.ink }).setDepth(10);
      const name = makeText(scene, cx, 808, '',
        { size: 50, color: COLORS.paper, stroke: COLORS.ink, wrap: w - 64 }).setDepth(10);
      const info = makeText(scene, cx, 870, '',
        { size: 40, color: 0xffe3aa, stroke: COLORS.ink }).setDepth(10);
      const bg = roomBackdrop(scene, 'faery', ctx.layout, 713);
      objects.push(
        scene.add.image(0, 0, backdropTexture(scene, w, h)).setOrigin(0).setDepth(-901),
        scene.add.image(0, 0, bg.key).setOrigin(0).setDepth(-900),
        scene.add.rectangle(cx, 92, w, 184, 0x1f173d, 0.74).setDepth(5),
        scene.add.rectangle(cx, 915, w, 330, 0x1f173d, 0.86).setDepth(5),
        title, name, info,
      );
      const render = () => {
        const story = options[index];
        name.setText(story ? (variant ? story.reward.appearanceName : story.reward.backgroundName) : 'Original');
        info.setText(story?.id === saved ? 'Selected' : '');
        const looks = { ...progress.faeryBirthdayLooks };
        if (variant) looks[variant] = story?.id;
        picture?.destroy();
        picture = addFaeryRoomPainting(scene, size, variant ? progress.faeryBirthdayBackground : story?.id);
        rig?.destroy();
        const model = variant && aspect ? { ...progress.model, [aspect]: variant } : progress.model;
        rig = new FaeryBuilderRig(scene, model, 'front', looks);
        rig.root.setPosition(cx, 738).setScale(variant ? 1.25 : 0.84);
        rig.play('idle');
      };
      const choose = () => {
        if (ctx.adminMode !== admin) { close(); return; }
        const latest = ctx.save();
        let next = latest.workshops.faery;
        if (!next) { close(); return; }
        const story = options[index];
        if (variant && aspect) {
          const looks = { ...next.faeryBirthdayLooks };
          if (story) looks[variant] = story.id;
          else delete looks[variant];
          next = { ...engine.setPart('faery', next, aspect, variant), faeryBirthdayLooks: looks };
        } else {
          next = { ...next, faeryBirthdayBackground: story?.id };
        }
        ctx.commit({ ...latest, workshops: { ...latest.workshops, faery: next } });
        ctx.audio.sfx('select');
        close();
      };
      move = (delta) => {
        const next = (index + delta + options.length) % options.length;
        if (next === index) return;
        index = next;
        ctx.audio.sfx('click');
        render();
      };
      const back = new Button(scene, {
        x: cx - 300, y: 980, w: 220, h: 110, label: 'Back', fontSize: 48, color: 0xe3ccff, onClick: close,
      });
      const use = new Button(scene, {
        x: cx + 260, y: 980, w: 280, h: 110, label: 'Use It', fontSize: 48, color: 0xffd986, onClick: choose,
      }).setName('birthday-use-reward');
      const previous = new Button(scene, {
        x: cx - 110, y: 980, w: 100, h: 100, label: '‹', color: 0xd9f6ff, onClick: () => move(-1),
      }).setName('birthday-previous-reward');
      const next = new Button(scene, {
        x: cx + 12, y: 980, w: 100, h: 100, label: '›', color: 0xd9f6ff, onClick: () => move(1),
      }).setName('birthday-next-reward');
      const actions = [back, previous, next, use];
      objects.push(...actions.map((button) => button.setDepth(10)));
      group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
      group.set(actions);
      group.focus(use);
      render();
      if (variant) {
        // Warm the available variants' art so cycling gets an immediate preview.
        earned.forEach(({ id }) => { void loadBirthdayImage(birthdayArtUrl(id, 'wearable')); });
      }
    },
    update(dt) {
      age += dt;
      const actions = ctx.input.poll();
      if (age < 280) return;
      for (const action of actions) {
        if (action === 'back') { close(); return; }
        if (action === 'left' || action === 'right') move(action === 'left' ? -1 : 1);
        else group?.handle(action);
      }
    },
    destroy() {
      group?.destroy();
      rig?.destroy();
      picture?.destroy();
      objects.splice(0).forEach((object) => object.destroy());
    },
  };
};
export default birthdayRewardsScreen;
