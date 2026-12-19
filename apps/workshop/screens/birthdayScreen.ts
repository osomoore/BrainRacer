import type Phaser from 'phaser';
import { birthdayArtUrl } from '../art/faery/birthdayArt';
import { addBirthdayPicture } from '../art/faery/birthdayTextures';
import { FaeryRunRig } from '../art/faery/runRig';
import type { PaneContext, ScreenFactory } from '../core/runtime';
import type { Check, WorkshopCatalog } from '../core/types';
import { engine } from '../logic';
import { completeBirthday, getBirthdayStory, queueAdminBirthday, storyPassesStage } from '../logic/birthday';
import { mountBirthdayRun, type BirthdayRunHandle } from '../run/birthdayRun';
import { Button } from '../ui/Button';
import { FocusGroup } from '../ui/FocusGroup';
import { COLORS, backdropTexture, fitText, makeText, roundedTexture } from '../ui/style';

function preparation(check: Check, catalog: WorkshopCatalog): string {
  switch (check.kind) {
    case 'anyOf':
      return check.options.map((option) => option.map((item) => preparation(item, catalog)).join(' + ')).join(' or ');
    case 'statMin':
      return catalog.stats.find(({ id }) => id === check.stat)?.label ?? check.stat;
    case 'statMax':
      return 'Low ' + (catalog.stats.find(({ id }) => id === check.stat)?.label ?? check.stat);
    case 'tag':
    case 'noTag': {
      const name = catalog.variants.find((variant) => variant.tags.includes(check.tag))?.name ?? check.tag;
      return check.kind === 'noTag' ? 'Without ' + name : name;
    }
  }
}

const birthdayScreen: ScreenFactory = () => {
  let ctx: PaneContext;
  let group: FocusGroup | undefined;
  let rig: FaeryRunRig | undefined;
  let run: BirthdayRunHandle | undefined;
  let age = 0;
  const objects: Phaser.GameObjects.GameObject[] = [];

  const clearBriefing = () => {
    group?.destroy();
    group = undefined;
    objects.splice(0).forEach((object) => object.destroy());
  };

  return {
    create(context) {
      ctx = context;
      const admin = ctx.adminMode;
      const progress = ctx.save().workshops.faery;
      const id = progress?.birthday?.assignedStoryId;
      const story = id ? getBirthdayStory(id) : undefined;
      if (ctx.workshop !== 'faery' || !progress || !story) {
        ctx.go('room');
        return;
      }
      const catalog = engine.catalog('faery');
      const { scene, size: { w, h } } = ctx;
      const url = birthdayArtUrl(story.id, 'scene');
      const stageNeeds = Object.fromEntries(story.stages.map(({ id, checks }) =>
        [id, checks.map((check) => preparation(check, catalog)).join(' + ')]));
      const cx = w / 2;
      const narrow = ctx.layout === 'tall';
      const panelWidth = Math.min(w - 64, 1310);
      const room = () => ctx.go('room', { from: 'center' });
      // A won birthday repaints one part. Finishing goes straight to that part's picker with its new look on
      // offer, rather than dropping the child in the room to hunt for what they just earned.
      let won = false;
      const finish = () => {
        const variant = won ? story.reward?.parentVariantId : undefined;
        const aspect = variant ? catalog.variants.find(({ id }) => id === variant)?.aspect : undefined;
        if (variant && aspect) ctx.go('birthdayRewards', { aspect, variant });
        else room();
      };
      const start = () => {
        if (run) return;
        if (ctx.adminMode !== admin) { room(); return; }
        const latest = ctx.save().workshops.faery;
        if (latest?.birthday?.assignedStoryId !== story.id) { room(); return; }
        const model = { ...latest.model };
        const passedStages = Object.fromEntries(story.stages.map(({ id: stageId }) =>
          [stageId, storyPassesStage(story, stageId, model, catalog)]));
        clearBriefing();
        rig = new FaeryRunRig(scene, model, 'side', latest.faeryBirthdayLooks);
        run = mountBirthdayRun(ctx, story, {
          backgroundUrl: url, faery: rig, passedStages, stageNeeds, startAt: 'first-stage',
          onSuccess: () => {
            won = true;
            if (ctx.adminMode !== admin) return;
            const save = ctx.save();
            const current = save.workshops.faery;
            if (!current?.birthday) return;
            const { state } = completeBirthday(current.birthday, story.id);
            if (state !== current.birthday) {
              const birthday = admin ? queueAdminBirthday(state) : state;
              ctx.commit({ ...save, workshops: { ...save.workshops, faery: { ...current, birthday } } });
            }
          },
          onFinish: finish,
          onBack: room,
        });
      };

      objects.push(
        scene.add.image(0, 0, backdropTexture(scene, w, h)).setOrigin(0).setDepth(-1000),
        addBirthdayPicture(scene, url, cx, h / 2, w, h, -999),
        scene.add.rectangle(cx, h / 2, w, h, 0x181330, 0.47).setDepth(-998),
        scene.add.image(cx, h / 2, roundedTexture(scene, panelWidth, 990, 0x23193c, { radius: 38 })).setAlpha(0.88),
      );
      const addText = (y: number, text: string, size: number, color: number = COLORS.paper, wrap = panelWidth - 70) => {
        const label = makeText(scene, cx, y, text, { size, color, wrap });
        objects.push(label);
        return label;
      };
      addText(108, 'Birthday', 45, 0xf5c0e7);
      addText(193, story.title, narrow ? 52 : 62);
      addText(312, story.intro, 42);
      addText(411, 'Get ready with one outfit for all the goals.', 41, 0xffdf9a);
      const step = story.stages.length > 3 ? 91 : 110;
      story.stages.forEach((stage, i) => {
        const y = 535 + i * step;
        const line = addText(y, stage.title, 47);
        fitText(line, panelWidth - 70);
      });
      const gear = new Button(scene, {
        x: cx - 194, y: 966, w: 344, h: 110, label: 'Change Gear', color: 0xe3ccff, onClick: room,
      }).setName('birthday-change-gear');
      const go = new Button(scene, {
        x: cx + 194, y: 966, w: 344, h: 110, label: 'Start Story', color: 0xffd986, onClick: start,
      }).setName('birthday-start-story');
      objects.push(gear, go);
      group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
      group.set([gear, go]);
      group.focus(go);
    },
    update(dt) {
      if (run) { run.update(dt); return; }
      age += dt;
      const actions = ctx.input.poll();
      if (age < 300) return;
      for (const action of actions) {
        if (action === 'back') { ctx.go('room'); return; }
        group?.handle(action);
      }
    },
    destroy() {
      run?.destroy();
      rig?.destroy();
      clearBriefing();
    },
  };
};

export default birthdayScreen;
