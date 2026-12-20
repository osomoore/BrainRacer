import type Phaser from 'phaser';
import { birthdayArtUrl, birthdayStageArtUrl } from '../art/faery/birthdayArt';
import { birthdayCastArtUrl } from '../art/faery/birthdayCastPaint';
import { addBirthdayPicture, loadBirthdayImage } from '../art/faery/birthdayTextures';
import { FaeryRunRig } from '../art/faery/runRig';
import { WS_BIRTHDAY_HELP } from '../config';
import type { PaneContext, ScreenFactory } from '../core/runtime';
import { engine } from '../logic';
import { available } from '../logic/available';
import { completeBirthday, getBirthdayStory, isBirthdayStoryAchievable, queueAdminBirthday, storyPassesStage } from '../logic/birthday';
import { birthdayGearDirection, birthdayGearHelp, birthdayRetryPicks } from '../logic/birthday/gearHelp';
import { STARTER_BIRTHDAY_STORIES } from '../logic/birthday/starter';
import { STARTER_BIRTHDAY_UI } from '../logic/birthday/wording';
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
  let backFromHelp: (() => void) | undefined;
  let age = 0;
  const objects: Phaser.GameObjects.GameObject[] = [];
  const pageObjects: Phaser.GameObjects.GameObject[] = [];

  const clearPage = () => {
    group?.destroy();
    group = undefined;
    backFromHelp = undefined;
    pageObjects.splice(0).forEach((object) => object.destroy());
  };
  const clearBriefing = () => {
    clearPage();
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
      const starter = ctx.reading() === 1 ? STARTER_BIRTHDAY_STORIES[story.id] : undefined;
      const storyView = starter ? {
        ...story,
        title: starter.title,
        intro: starter.intro,
        ending: starter.ending,
        stages: story.stages.map((stage) => ({ ...stage, ...starter.stages[stage.id] })),
      } : story;
      const { scene, size: { w, h } } = ctx;
      const url = birthdayArtUrl(story.id, 'scene');
      const gearDirection = starter ? STARTER_BIRTHDAY_UI.pickGear
        : isBirthdayStoryAchievable(story, catalog, available(catalog, progress))
          ? 'Choose one outfit that can help with every goal.'
          : 'Look for new gear. You’ll need more choices to finish this story.';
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
      const actionWidth = Math.min(344, (panelWidth - 60) / 2);
      const buttonOffset = actionWidth / 2 + 22;
      const actionY = starter ? WS_BIRTHDAY_HELP.actionY : 865;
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
        const stageNeeds = Object.fromEntries(story.stages.map(({ id, text }) => [id, text]));
        const failed = story.stages.find(({ id }) => !passedStages[id]);
        if (starter && failed) {
          const plan = birthdayGearHelp(story, catalog, latest);
          const next = plan && birthdayRetryPicks(story, failed.id, catalog, model, plan)[0];
          stageNeeds[failed.id] = [
            starter.stages[failed.id].retry,
            next ? birthdayGearDirection(next) : STARTER_BIRTHDAY_UI.retry,
          ].join('\n');
        }
        run = mountBirthdayRun(ctx, storyView, {
          // This is the same snapshot used by the stage checks and FaeryRunRig. Pass it along for the renderer
          // to retain as the run's frozen loadout, including if profile state changes mid-story.
          model,
          backgroundUrl: url, birthdayBackdropUrl: birthdayStageArtUrl, faery: rig, passedStages, stageNeeds, startAt: 'first-stage',
          appearanceUnlockNote: () => baseItem && station && !canPreviewAppearance()
            ? starter ? `Get ${baseItem.name} to wear the new look.`
              : `Once you own ${baseItem.name}, choose Appearance at the ${station.label} station.`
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
        scene.add.image(cx, h / 2, roundedTexture(scene, panelWidth, starter ? WS_BIRTHDAY_HELP.panelHeight : 830,
          0x23193c, { radius: 38 })).setAlpha(0.88),
      );
      const addText = (y: number, text: string, size: number, maxHeight: number, color: number = COLORS.paper) => {
        const label = makeText(scene, cx, y, text, { size, color, wrap: panelWidth - 86 }).setOrigin(0.5, 0);
        label.setScale(Math.min(1, maxHeight / label.height, (panelWidth - 70) / label.width));
        pageObjects.push(label);
      };
      function setButtons(buttons: Button[], focus: Button) {
        pageObjects.push(...buttons);
        group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
        group.set(buttons);
        group.focus(focus);
      }
      function showStory(focusHelp = false) {
        clearPage();
        addText(154, 'Birthday', 44, 55, 0xf5c0e7);
        addText(220, storyView.title, narrow ? 52 : 62, 107);
        addText(338, storyView.intro, 42, 108);
        addText(460, gearDirection, starter ? 42 : 36, 89, 0xffdf9a);
        storyView.stages.forEach((stage, i) => {
          const y = starter ? WS_BIRTHDAY_HELP.firstGoalY + i * WS_BIRTHDAY_HELP.goalGap : 565 + i * 75;
          addText(y, stage.title, 44, 49);
        });
        const gear = new Button(scene, {
          x: cx - buttonOffset, y: actionY, w: actionWidth, h: 110, label: starter ? 'Back to room' : 'Change Gear',
          color: 0xe3ccff, onClick: room,
        }).setName('birthday-change-gear');
        const go = new Button(scene, {
          x: cx + buttonOffset, y: actionY, w: actionWidth, h: 110, label: 'Start Story', color: 0xffd986, onClick: start,
        }).setName('birthday-start-story');
        const help = starter ? new Button(scene, {
          x: cx, y: WS_BIRTHDAY_HELP.helpButtonY, w: actionWidth, h: 94, label: STARTER_BIRTHDAY_UI.help, color: 0xd9f6ff,
          onClick: showHelp,
        }).setName('birthday-gear-help') : undefined;
        setButtons(help ? [gear, go, help] : [gear, go], focusHelp && help ? help : go);
      }
      function showHelp() {
        clearPage();
        const current = ctx.save().workshops.faery;
        const plan = current && birthdayGearHelp(story!, catalog, current);
        const note = !plan ? STARTER_BIRTHDAY_UI.noPlan
          : !plan.picks.length ? STARTER_BIRTHDAY_UI.ready
            : plan.cost > (current?.wallet ?? 0) && plan.picks.every((pick) => !pick.winsToOpen)
              ? STARTER_BIRTHDAY_UI.earnButterflies : STARTER_BIRTHDAY_UI.keepGear;
        addText(136, STARTER_BIRTHDAY_UI.help, 56, 70, 0xf5c0e7);
        addText(WS_BIRTHDAY_HELP.noteY, note, 42, 78, 0xffdf9a);
        plan?.picks.forEach((pick, i) => {
          const next = birthdayGearDirection(pick);
          const instruction = pick.winsToOpen || pick.buyFirst ? `${pick.name} · ${next}` : next;
          addText(WS_BIRTHDAY_HELP.firstPickY + i * WS_BIRTHDAY_HELP.pickGap, instruction, 40, 47);
        });
        backFromHelp = () => showStory(true);
        const back = new Button(scene, {
          x: cx - buttonOffset, y: actionY, w: actionWidth, h: 110, label: 'Back to story', color: 0xe3ccff,
          onClick: backFromHelp,
        }).setName('birthday-help-back');
        const gear = new Button(scene, {
          x: cx + buttonOffset, y: actionY, w: actionWidth, h: 110, label: 'Back to room', color: 0xffd986, onClick: room,
        }).setName('birthday-help-room');
        setButtons([back, gear], back);
      }
      showStory();
    },
    update(dt) {
      if (run) { run.update(dt); return; }
      age += dt;
      const actions = ctx.input.poll();
      if (age < 300) return;
      for (const action of actions) {
        if (action === 'back') {
          if (backFromHelp) backFromHelp();
          else ctx.go('room');
          return;
        }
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
