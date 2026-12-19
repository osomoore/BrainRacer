import type Phaser from 'phaser';
import { birthdayArtUrl, birthdayStageArtUrl } from '../art/faery/birthdayArt';
import { birthdayCastArtUrl } from '../art/faery/birthdayCastPaint';
import { addBirthdayPicture, loadBirthdayImage } from '../art/faery/birthdayTextures';
import { FaeryRunRig } from '../art/faery/runRig';
import type { PaneContext, ScreenFactory } from '../core/runtime';
import { engine } from '../logic';
import { available } from '../logic/available';
import { completeBirthday, getBirthdayStory, isBirthdayStoryAchievable, queueAdminBirthday, storyPassesStage } from '../logic/birthday';
import { mountBirthdayRun, type BirthdayRunHandle } from '../run/birthdayRun';
import { birthdayStageCast } from '../run/birthday/cast';
import { Button } from '../ui/Button';
import { FocusGroup } from '../ui/FocusGroup';
import { COLORS, backdropTexture, makeText, roundedTexture } from '../ui/style';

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
      // A retry reveals only the clue for the stage the faery could not finish.
      const stageNeeds = Object.fromEntries(story.stages.map(({ id, text }) => [id, text]));
      const hasOwnedWholeStoryLoadout = isBirthdayStoryAchievable(story, catalog, available(catalog, progress));
      const gearDirection = !hasOwnedWholeStoryLoadout
        ? 'Look for new gear. You’ll need more choices to finish this story.'
        : 'Choose one outfit that can help with every goal.';
      for (const stage of story.stages) {
        const set = birthdayStageArtUrl(story.id, stage.id);
        if (set) void loadBirthdayImage(set);
        for (const role of birthdayStageCast(story.id, stage.id)) {
          if (role) void loadBirthdayImage(birthdayCastArtUrl(role));
        }
      }
      const cx = w / 2;
      const narrow = ctx.layout === 'tall';
      const panelWidth = Math.min(w - 64, 1310);
      const room = () => ctx.go('room', { from: 'center' });
      const baseItem = catalog.variants.find(({ id }) => id === story.reward.parentVariantId);
      const station = catalog.aspects.find(({ id }) => id === baseItem?.aspect);
      const canPreviewAppearance = () => {
        const current = ctx.save().workshops.faery;
        return !!(baseItem && current && engine.availableFor('faery', current, baseItem.aspect).includes(baseItem.id));
      };
      let won = false;
      const finish = () => {
        if (won && baseItem && canPreviewAppearance()) {
          ctx.go('birthdayRewards', { aspect: baseItem.aspect, variant: baseItem.id, from: story.id });
        } else room();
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
          // This is the same snapshot used by the stage checks and FaeryRunRig. Pass it along for the renderer
          // to retain as the run's frozen loadout, including if profile state changes mid-story.
          model,
          backgroundUrl: url, birthdayBackdropUrl: birthdayStageArtUrl, faery: rig, passedStages, stageNeeds, startAt: 'first-stage',
          appearanceUnlockNote: () => baseItem && station && !canPreviewAppearance()
            ? `Once you own ${baseItem.name}, choose Appearance at the ${station.label} station.`
            : undefined,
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
        scene.add.image(cx, h / 2, roundedTexture(scene, panelWidth, 830, 0x23193c, { radius: 38 })).setAlpha(0.88),
      );
      const addText = (y: number, text: string, size: number, maxHeight: number, color: number = COLORS.paper) => {
        const label = makeText(scene, cx, y, text, { size, color, wrap: panelWidth - 86 }).setOrigin(0.5, 0);
        label.setScale(Math.min(1, maxHeight / label.height, (panelWidth - 70) / label.width));
        objects.push(label);
      };
      addText(154, 'Birthday', 44, 55, 0xf5c0e7);
      addText(220, story.title, narrow ? 52 : 62, 107);
      addText(338, story.intro, 42, 108);
      addText(460, gearDirection, 36, 89, 0xffdf9a);
      story.stages.forEach((stage, i) => {
        const y = 565 + i * 75;
        addText(y, stage.title, 44, 49);
      });
      const gear = new Button(scene, {
        x: cx - 194, y: 865, w: 344, h: 110, label: 'Change Gear', color: 0xe3ccff, onClick: room,
      }).setName('birthday-change-gear');
      const go = new Button(scene, {
        x: cx + 194, y: 865, w: 344, h: 110, label: 'Start Story', color: 0xffd986, onClick: start,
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
