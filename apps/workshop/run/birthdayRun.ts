/**
 * Mountable Birthday Test story presentation. The caller owns the selected story, the frozen faery loadout,
 * and persistence; this module owns the pane-local story sequence and its animated result.
 */
import Phaser from 'phaser';
import type { ModelRig, PaneContext, RigAnim } from '../core/runtime';
import type { Model } from '../core/types';
import { STARTER_BIRTHDAY_UI } from '../logic/birthday/wording';
import { playSongCue } from '../audio/songCues';
import { partImage } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { faeryNewStructures } from '../art/faery/newStructuresArt';
import { faeryTravelArt } from '../art/faery/lateTravelArt';
import { WS_FAERY_FX } from '../config';
import { positionedAnchor } from './common/elementTrailMath';
import { addBirthdayPicture, loadBirthdayImage } from '../art/faery/birthdayTextures';
import { Button } from '../ui/Button';
import { birthdayBeat } from './birthdayBeats';
import { Fx } from './common/fx';
import { FocusGroup } from '../ui/FocusGroup';
import { COLORS, backdropTexture, makeText, roundedTexture } from '../ui/style';
import { birthdayStageGeometry, fitBirthdayProp } from './birthday/stageGeometry';
import { birthdayCastTexture, birthdayStageCast } from './birthday/cast';
import { birthdayChoreography } from './birthday/choreography';

export interface BirthdayStageView {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly success?: string;
}

/** Structural input type so this presentation stays independent of the birthday rules module. */
export interface BirthdayStoryView {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly stages: readonly BirthdayStageView[];
  readonly ending: string;
  readonly reward?: {
    readonly backgroundName?: string;
    readonly appearanceName?: string;
  };
}

export type BirthdayRunResult = 'success' | 'retry';

export interface BirthdayRunOptions {
  readonly backgroundUrl: string;
  /** Optional per-beat story art. Existing ending art remains the fallback. */
  readonly birthdayBackdropUrl?: (storyId: string, stageId: string) => string | undefined;
  /** The story's prepared faery rig. This same rig/loadout is animated through every stage. */
  readonly faery: ModelRig;
  /** Frozen story loadout, used to play the equipped song in song beats. */
  readonly model?: Model;
  /** Stage-id keyed results evaluated once from the prepared loadout. */
  readonly passedStages: Readonly<Record<string, boolean>>;
  /** Optional plain-language preparation notes for a retry, keyed by stage id. */
  readonly stageNeeds?: Readonly<Record<string, string>>;
  /** The briefing may already have introduced the story and its preparation needs. */
  readonly startAt?: 'intro' | 'first-stage';
  /** Override the human-facing reward names carried by the story content. */
  readonly rewardNames?: { readonly background: string; readonly appearance: string };
  /** Where to equip an earned appearance when its base item cannot be previewed yet. */
  readonly appearanceUnlockNote?: () => string | undefined;
  /** Persist the two rewards once the successful happy ending is shown. */
  readonly onSuccess?: () => void;
  /** Called after the child confirms the ending/retry card. */
  readonly onFinish: (result: BirthdayRunResult) => void;
  /** Optional exit route (the birthday remains outstanding). */
  readonly onBack?: () => void;
}

export interface BirthdayRunHandle {
  /** Call from the host screen's update(dtMs). */
  update(dtMs: number): void;
  destroy(): void;
}

const STAR_COLORS = [0xffe58a, 0xffadd2, 0xa8efff, 0xc4ffad, 0xe2c2ff] as const;
const PANEL_DEPTH = 40;

/**
 * Add the birthday story run to the active pane. Each goal is shown in order, played out, then explicitly
 * continued by touch or controller. The last card resolves to a joyful ending or a kind retry invitation.
 */
export function mountBirthdayRun(
  ctx: PaneContext,
  story: BirthdayStoryView,
  options: BirthdayRunOptions,
): BirthdayRunHandle {
  const { scene } = ctx;
  const { w, h } = ctx.size;
  const starter = ctx.reading() === 1;
  const stageLayout = birthdayStageGeometry(w, h);
  const made: Phaser.GameObjects.GameObject[] = [];
  const fxLayer = scene.add.container(0, 0).setDepth(20);
  made.push(fxLayer);
  const fx = new Fx({ scene, layer: fxLayer });
  const buttons: Button[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  const group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch, wrap: true });
  let stageIndex = -1;
  let started = false;
  let ending = false;
  let destroyed = false;
  let finishSent = false;
  let animating = false;
  let successAwarded = false;
  let changeToken = 0;
  const isSuccess = story.stages.every((stage) => options.passedStages[stage.id] === true);
  const anchor = options.faery.root;
  const savedRig = { x: anchor.x, y: anchor.y, depth: anchor.depth, scaleX: anchor.scaleX, scaleY: anchor.scaleY, rotation: anchor.rotation };
  const setAnim = (anim: RigAnim): void => { if (!destroyed) options.faery.play(anim); };
  const add = <T extends Phaser.GameObjects.GameObject>(obj: T, depth = PANEL_DEPTH): T => {
    (obj as T & { setDepth(value: number): T }).setDepth(depth);
    made.push(obj);
    return obj;
  };

  const backdropKey = backdropTexture(scene, w, h);
  add(scene.add.image(0, 0, backdropKey).setOrigin(0), -1000);
  let backdrop = add(addBirthdayPicture(scene, options.backgroundUrl, w / 2, h / 2, w, h, -995), -995)
    .setName('birthday-stage-background');
  const bgVeil = add(scene.add.rectangle(w / 2, h / 2, w, h, 0x171635).setAlpha(0.38), -990);

  const backSpace = ctx.input.touch ? 212 : 0;
  const banner = add(makeText(scene, (w + backSpace) / 2, 58, starter ? story.title : `BIRTHDAY TEST  ·  ${story.title}`, {
    size: ctx.layout === 'wide' ? 49 : 36, color: COLORS.paper, stroke: COLORS.ink,
    wrap: w - 70 - backSpace,
  }), 8);
  const progress = add(makeText(scene, w / 2, 132, '', {
    size: 44, color: 0xffe58a, stroke: COLORS.ink, wrap: w - 100,
  }), 8);

  const motif = add(scene.add.image(w * 0.72, stageLayout.floorY, birthdayBeat(scene, story.id, story.stages[0]?.id).before).setOrigin(0.5, 1), 12);
  fitBirthdayProp(scene, motif, stageLayout.propMaxW, stageLayout.propMaxH);
  const castImages = ['lead', 'support', 'reveal'].map((slot) =>
    add(scene.add.image(0, 0, '__WHITE').setOrigin(0.5, 1).setVisible(false).setName(`birthday-cast-${slot}`), 14));
  const shadowTint = story.id === 'mermaid' ? 0x17394d : 0x302344;
  const castShadows = castImages.map(() => add(scene.add.ellipse(0, stageLayout.floorY - 2, 110, 17, shadowTint, 0.18).setVisible(false), 11));
  const propShadow = add(scene.add.ellipse(stageLayout.propX, stageLayout.floorY - 2, 200, 25, shadowTint, 0.20), 11);
  const faeryShadow = add(scene.add.ellipse(0, stageLayout.floorY - 2, 112, 19, shadowTint, 0.25), 11);
  let companion: Phaser.GameObjects.Image | undefined;
  let currentBackdropUrl = options.backgroundUrl;

  // Small contact shadows anchor actors and props to one stable floor without drawing a UI-like horizon.
  let arrival: Phaser.GameObjects.Image | undefined;

  // The faery occupies an open lane above the narration card. The dedicated story illustration stays visible behind.
  anchor.setPosition(w * 0.25, h * 0.56).setDepth(18).setRotation(0);
  const faeryScale = ctx.layout === 'tall' ? 0.57 : 0.72;
  anchor.setScale(savedRig.scaleX * faeryScale, savedRig.scaleY * faeryScale);

  const cardW = Math.min(w - 72, 1330);
  const cardH = Math.min(350, h * 0.34);
  const cardY = h - cardH * 0.56 - 166;
  const cardTexture = roundedTexture(scene, cardW, cardH, 0xfff2d1, {
    stroke: 0x4f3968, strokeW: 7, radius: 36, shadow: 16, gloss: true,
  });
  const stripH = starter ? 172 : 150;
  const stripY = h - 193;
  const stripTexture = roundedTexture(scene, cardW, stripH, 0xfff2d1, {
    stroke: 0x4f3968, strokeW: 6, radius: 26, shadow: 9,
  });
  const rewardH = 216;
  const rewardY = h - 198;
  const card = add(scene.add.image(w / 2, cardY, cardTexture).setName('birthday-narration'), 20);
  card.setOrigin(0.5, 0.5).setDisplaySize(cardW, cardH);
  const titleText = add(makeText(scene, w / 2, cardY - cardH * 0.25, '', {
    size: ctx.layout === 'wide' ? 60 : 48, color: 0x40274f, wrap: cardW - 70,
  }), 22);
  const bodyText = add(makeText(scene, w / 2, cardY + 26, '', {
    size: ctx.layout === 'tall' ? 40 : 44, color: 0x30223b, bold: false, wrap: cardW - 86,
  }), 22);

  const rewardText = add(makeText(scene, w / 2, cardY + 111, '', {
    size: 40, color: 0x5e3981, wrap: cardW - 62,
  }), 22).setVisible(false);

  const continueButton = new Button(scene, {
    x: w / 2, y: h - 61, w: Math.min(450, w - 64), h: 94,
    label: 'Continue', fontSize: 48, color: 0xa9e795,
    onClick: () => advance(),
  }).setDepth(32);
  const backButton = ctx.input.touch && options.onBack ? new Button(scene, {
    x: 128, y: 76, w: 210, h: 108, label: 'Back', fontSize: 44,
    color: 0xffb8bd, onClick: () => options.onBack?.(),
  }).setDepth(32) : undefined;
  buttons.push(continueButton);
  if (backButton) buttons.push(backButton);
  group.set(buttons);
  group.focus(continueButton);

  function setNarration(title: string, text: string): void {
    titleText.setText(title);
    bodyText.setText(text);
  }

  function useNarrationCard(compact: boolean): void {
    card.setTexture(compact ? stripTexture : cardTexture).setY(compact ? stripY : cardY)
      .setDisplaySize(cardW, compact ? stripH : cardH);
    titleText.setY(compact ? stripY - 44 : cardY - cardH * 0.25).setFontSize(compact ? 42 : ctx.layout === 'wide' ? 60 : 48);
    bodyText.setY(compact ? stripY + 27 : cardY + 26).setFontSize(compact ? 40 : 44);
  }

  function showStageResult(title: string, text: string): void {
    useNarrationCard(true);
    setNarration(title, text);
    bodyText.setScale(Math.min(1, (starter ? 93 : 83) / bodyText.height));
  }

  function narrationVisible(visible: boolean): void {
    banner.setVisible(visible);
    progress.setVisible(visible);
    card.setVisible(visible);
    titleText.setVisible(visible);
    bodyText.setVisible(visible);
    continueButton.setVisible(visible);
    backButton?.setVisible(visible);
  }

  function animateBeat(index: number, passed: boolean, token: number): void {
    animating = true;
    narrationVisible(false);
    const stage = story.stages[index];
    arrival?.destroy();
    arrival = undefined;
    companion?.destroy();
    companion = undefined;
    const { before, after, motion } = birthdayBeat(scene, story.id, stage.id);
    const choreography = birthdayChoreography(story.id, stage.id);
    const castRoles = birthdayStageCast(story.id, stage.id);
    const castLooks = castRoles.map((role) => role ? birthdayCastTexture(scene, role) : undefined);
    const newBackdropUrl = options.birthdayBackdropUrl?.(story.id, stage.id) ?? options.backgroundUrl;
    if (newBackdropUrl !== currentBackdropUrl) {
      void loadBirthdayImage(newBackdropUrl).then((source) => {
        if (!source || destroyed || token !== changeToken) return;
        const nextBackdrop = add(addBirthdayPicture(scene, newBackdropUrl, w / 2, h / 2, w, h, -994), -994);
        nextBackdrop.setAlpha(0);
        tweens.push(scene.tweens.add({ targets: nextBackdrop, alpha: 1, duration: 420, onComplete: () => {
          if (destroyed || token !== changeToken) { nextBackdrop.destroy(); return; }
          backdrop.destroy();
          backdrop = nextBackdrop.setName('birthday-stage-background');
          currentBackdropUrl = newBackdropUrl;
        } }));
      });
    }
    const cfg = WS_FAERY_FX.birthday;
    const towerAct = story.id === 'rapunzel' && (stage.id === 'window' || stage.id === 'spell');
    const downLadder = towerAct && stage.id === 'spell';
    const upStalk = story.id === 'jack' && stage.id === 'clouds';
    const targetX = towerAct || upStalk ? stageLayout.propX - w * 0.11 : stageLayout.actorActionX;
    const startX = downLadder ? targetX : stageLayout.actorStartX;
    const groundY = stageLayout.floorY;
    const duet = story.id === 'mermaid' && stage.id === 'shell';
    const goose = story.id === 'jack' && stage.id === 'goose';
    const storm = story.id === 'snow-queen' && stage.id === 'storm';
    const bedtime = story.id === 'snow-white' && stage.id === 'spell';
    const sleepingCourt = story.id === 'sleeping-beauty' && stage.id === 'court';
    const sleepingGiant = story.id === 'jack' && stage.id === 'giant';
    const cottage = story.id === 'snow-white' && stage.id === 'cottage';
    const paintedHouse = cottage || (story.id === 'hansel-gretel' && stage.id === 'house');
    const crossing = stage.id === 'brambles' || stage.id === 'hedge';
    const climbing = motion === 'climb' || choreography.action === 'climb';
    const underwater = story.id === 'mermaid';
    const swimming = underwater || (choreography.action === 'swim' &&
      (options.model?.element === 'element.water' || options.model?.shoes === 'shoes.flippers' || options.model?.friend === 'friend.seahorse'));
    const travelling = motion === 'dash' || motion === 'carry' || choreography.action === 'swim' || choreography.action === 'roll';
    const singBeat = !duet && (motion === 'sing' || choreography.action === 'sing' || choreography.action === 'lull' ||
      (story.id === 'thumbelina' && stage.id === 'celebration' && options.model?.song === 'song.morning'));
    const storyAction = choreography.action;
    const magic = motion === 'grow' || motion === 'dispel' || motion === 'melt' || motion === 'shrink' || motion === 'bloom';
    const initialAnim: RigAnim = climbing || swimming ? 'flap' : travelling ? 'run' : 'walk';
    const bigSet = motion === 'grow' || storyAction === 'roll' || upStalk || towerAct ||
      (story.id === 'hansel-gretel' && stage.id === 'house');
    const accent = stage.id === 'ball' || goose || (underwater && stage.id !== 'grotto');
    const maxW = stageLayout.propMaxW * (bigSet ? 1.2 : accent ? 0.45 : 0.72);
    const maxH = towerAct ? h * 0.59 : stageLayout.propMaxH * (bigSet ? 1.2 : accent ? 0.46 : 0.68);
    const propX = stage.id === 'ball' ? w * 0.88 : stageLayout.propX;
    const towerScale = towerAct ? 0.63 : 1;
    anchor.setScale(savedRig.scaleX * faeryScale * towerScale, savedRig.scaleY * faeryScale * towerScale);
    const faeryHeight = -options.faery.anchor('headTop').y * anchor.scaleY;
    propShadow.setPosition(propX, groundY - 2).setVisible(!storm && !goose && !paintedHouse);
    motif.setTexture(before).setOrigin(0.5, 1).setPosition(propX, groundY)
      .setVisible(!storm && !paintedHouse).setAlpha(goose || sleepingCourt ? 0 : 1).setAngle(0);
    fitBirthdayProp(scene, motif, motion === 'grow' ? w * 0.17 : maxW, motion === 'grow' ? h * 0.16 : maxH);
    const windowY = groundY - motif.displayHeight * 0.46;
    const windowFootY = windowY + 16;
    anchor.setPosition(startX, downLadder ? windowFootY : groundY).setAngle(0);
    faeryShadow.setPosition(startX, groundY - 2).setVisible(!underwater);
    bgVeil.setAlpha(motion === 'light' ? 0.54 : 0.13);
    if (underwater && options.model?.friend === 'friend.seahorse') {
      companion = add(partImage(scene, faeryBuddyArt.seahorse, startX, groundY), 17).setScale(0.85);
    } else if (motion === 'light' && !cottage && options.model?.friend === 'friend.firefly') {
      companion = add(partImage(scene, faeryBuddyArt.firefly, startX + 78, groundY - 130), 17).setScale(0.43);
    }
    if (upStalk) {
      arrival = add(partImage(scene, faeryTravelArt.cloudPlatform, w * 0.75, h * 0.39), 10);
      fitBirthdayProp(scene, arrival, w * 0.32, h * 0.13);
    }
    const castY = (actorIndex: number) => {
      if (towerAct && actorIndex === 0) return windowFootY;
      const y = actorIndex === 0 ? choreography.actorY : actorIndex === 1 ? choreography.actor2Y : undefined;
      return y === undefined ? groundY : h * y;
    };
    castImages.forEach((actor, actorIndex) => {
      const look = castLooks[actorIndex];
      const revealBeforeAction = choreography.action === 'reveal' && actorIndex === 2;
      actor.setVisible(!!look && !revealBeforeAction);
      castShadows[actorIndex].setVisible(false);
      if (!look) return;
      actor.setTexture(look.key);
      const height = faeryHeight * look.scale * (goose && actorIndex === 1 ? 0.66 : 1);
      const role = castRoles[actorIndex];
      actor.setScale(height / actor.height).setAlpha(1).setAngle(0)
        .setFlipX(role === 'prince' || role === 'queen' || role === 'beast');
      const x = actorIndex === 0 ? (towerAct ? propX / w : choreography.castX[0])
        : actorIndex === 1 ? (choreography.actor2X ?? choreography.castX[1]) : Math.min(0.90, choreography.castX[1] + 0.08);
      const y = castY(actorIndex);
      actor.setPosition(w * x, y);
      castShadows[actorIndex].setVisible(actor.visible && !underwater && y === groundY).setPosition(actor.x, groundY - 2);
      if (bedtime && actorIndex === 0) actor.setPosition(stageLayout.propX + 32, groundY - 58).setAngle(-73);
      if (sleepingCourt || (sleepingGiant && actorIndex === 1)) actor.setAngle(-70).setY(y - 18);
      const name = story.id === 'snow-queen' && (stage.id === 'storm' && actorIndex === 0 || stage.id === 'kai' && actorIndex === 1)
        ? actorIndex === 0 ? 'Gerda' : 'Kai' : undefined;
      if (name) {
        const caption = add(makeText(scene, actor.x, actor.y - actor.displayHeight - 18, name, {
          size: 37, color: 0xffefd1, stroke: 0x242033,
        }), 19);
        tweens.push(scene.tweens.add({ targets: caption, alpha: 0, delay: 1100, duration: 350,
          onComplete: () => caption.destroy(),
        }));
      }
    });
    let propScale = motif.scale;
    continueButton.setEnabled(false);
    setAnim(initialAnim);
    const state = { t: 0 };
    let actionStarted = false;
    let reactionStarted = false;
    let openedShell = false;
    const sing = () => {
      setAnim('sing');
      if (options.model) playSongCue(ctx.audio, options.model.song);
      const mouth = positionedAnchor(options.faery.anchor('mouth'), anchor);
      const fxStyle = WS_FAERY_FX.success;
      fx.burst(fxLayer, 'notes', mouth.x, mouth.y, fxStyle.birthdayCount, { scale: fxStyle.scale, speed: fxStyle.speed });
    };
    const action = (): void => {
      if (actionStarted) return;
      actionStarted = true;
      if (singBeat) sing();
      else setAnim(choreography.action === 'dance' ? 'happy' : climbing || swimming ? 'flap' : travelling ? 'run' : 'idle');
      const tip = positionedAnchor(options.faery.anchor('wandTip'), anchor);
      const successFx = WS_FAERY_FX.success;
      const resolveAction = (): void => {
        if (destroyed || token !== changeToken || !passed) return;
        if (choreography.action !== 'roll') {
          motif.setTexture(after);
          fitBirthdayProp(scene, motif, maxW, maxH);
          propScale = motif.scale;
        }
        else {
          arrival = add(scene.add.image(w * 0.84, stageLayout.floorY - 25, after).setOrigin(0.5, 1).setAlpha(0), 11);
          fitBirthdayProp(scene, arrival, w * 0.26, h * 0.48);
          tweens.push(scene.tweens.add({ targets: arrival, alpha: 1, duration: 600, ease: 'Sine.easeOut' }));
        }
        if (choreography.action === 'grow') {
          const grownScale = motif.scale;
          motif.setScale(grownScale * 0.24);
          tweens.push(scene.tweens.add({ targets: motif, scale: grownScale, duration: 720, ease: 'Back.easeOut' }));
        }
        if (duet) {
          openedShell = true;
          sing();
          const mermaid = castImages[0];
          fx.burst(fxLayer, 'notes', mermaid.x + 12, mermaid.y - mermaid.displayHeight * 0.78, 8);
        }
        if (downLadder) {
          arrival = add(partImage(scene, faeryNewStructures.escapeLadder, propX - 18, groundY).setOrigin(0.5, 1), 13);
          fitBirthdayProp(scene, arrival, w * 0.22, groundY - windowY + 8);
        }
        if (choreography.action === 'reveal' && castImages[2]) {
          castImages[2].setVisible(true).setAlpha(0).setPosition(castImages[1].x, groundY);
          tweens.push(scene.tweens.add({ targets: castImages[2], alpha: 1, duration: 640, ease: 'Sine.easeOut' }));
          if (castImages[1].visible) tweens.push(scene.tweens.add({ targets: castImages[1], alpha: 0, duration: 500, onComplete: () => castImages[1].setVisible(false) }));
        }
        if (!singBeat && !travelling && motion !== 'light' && !storm) {
          fx.burst(fxLayer, 'sparkle', motif.x, motif.y - 24, successFx.birthdayCount, { scale: successFx.scale, speed: successFx.speed });
        }
      };
      if (motion === 'light') {
        const lantern = options.model?.lantern;
        const source = companion
          ? { x: companion.x, y: companion.y }
          : lantern && lantern !== 'lantern.none' ? positionedAnchor(options.faery.anchor('lanternBottom'), anchor)
          : options.model?.wand === 'wand.dazzle' ? tip : { x: anchor.x + 5, y: anchor.y - anchor.scaleY * 230 };
        const glow = scene.add.circle(source.x, source.y, cfg.effectOrbRadius * 1.5, 0xffee9a).setAlpha(0.42).setDepth(21);
        made.push(glow);
        tweens.push(scene.tweens.add({ targets: glow, x: paintedHouse ? targetX : motif.x, y: motif.y - 30, scale: 7.5, alpha: 0.08, duration: 900, ease: 'Sine.easeOut',
          onComplete: () => { if (glow.scene) glow.destroy(); resolveAction(); },
        }));
        if (passed) tweens.push(scene.tweens.add({ targets: bgVeil, alpha: 0.08, duration: 850, ease: 'Sine.easeInOut' }));
        ctx.audio.sfx('sparkle', { volume: 0.42 });
      } else if (magic && !singBeat) {
        fx.burst(fxLayer, 'sparkle', tip.x, tip.y, successFx.birthdayCount, { speed: successFx.speed, scale: successFx.scale });
        const orb = scene.add.circle(tip.x, tip.y, cfg.effectOrbRadius, motion === 'melt' ? 0xff8a42 : 0xffed9c).setDepth(21);
        made.push(orb);
        tweens.push(scene.tweens.add({
          targets: orb, x: motif.x, y: downLadder ? windowY - 12 : motif.y - motif.displayHeight * 0.4,
          duration: cfg.effectTravelMs, ease: 'Sine.easeInOut',
          onComplete: () => { if (orb.scene) orb.destroy(); resolveAction(); },
        }));
        ctx.audio.sfx('sparkle', { volume: 0.45 });
      } else if (storm) {
        fx.burst(fxLayer, 'snow', w * 0.46, h * 0.40, 26, { speed: 1.15, scale: 1.2 });
        resolveAction();
      } else {
        if (!singBeat && (travelling || motion === 'sneak' || motion === 'wobble')) {
          fx.burst(fxLayer, swimming ? 'bubbles' : stage.id === 'storm' ? 'snow' : 'dust',
            anchor.x, swimming ? anchor.y - 65 : groundY, successFx.birthdayCount, { scale: successFx.scale, speed: successFx.speed });
        }
        resolveAction();
      }
    };
    const beat = scene.tweens.add({
      targets: state, t: 1, duration: cfg.beatMs + (duet ? 850 : 0), ease: 'Linear',
      onUpdate: () => {
        if (destroyed || token !== changeToken) return;
        const t = state.t;
        const approach = Math.min(1, t / cfg.actionAt);
        const progress = Phaser.Math.Easing.Sine.InOut(approach);
        anchor.x = startX + (targetX - startX) * progress;
        const rise = towerAct ? groundY - windowFootY : h * (upStalk ? 0.36 : cfg.climbHeight);
        const climbProgress = progress * (passed ? 1 : cfg.failedClimbFraction);
        anchor.y = downLadder ? windowFootY
          : groundY - (climbing ? rise * climbProgress : swimming ? 65 + h * 0.045 * Math.sin(approach * Math.PI * 3) : Math.abs(Math.sin(approach * Math.PI * 4)) * h * cfg.bobHeight);
        if (t >= cfg.actionAt) {
          action();
          const phase = (t - cfg.actionAt) / (1 - cfg.actionAt);
          const castBob = storyAction === 'dance' || singBeat || openedShell ? Math.abs(Math.sin(phase * Math.PI * 3)) * h * 0.018 : 0;
          castImages.forEach((actor, actorIndex) => {
            if (!actor.visible) return;
            actor.y = castY(actorIndex) - castBob;
            actor.angle = storyAction === 'sneak' ? Math.sin(phase * Math.PI * 4) * 4 : storyAction === 'dance' || storyAction === 'sing' ? Math.sin(phase * Math.PI * 3) * 9 : 0;
            if (storyAction === 'swim' && passed && actorIndex === 0) actor.x = w * choreography.castX[0] + w * 0.08 * phase;
            if (storyAction === 'roll' && passed && actorIndex === 0) {
              actor.x = motif.x - motif.displayWidth * 0.34;
              actor.setAlpha(Math.max(0, 1 - phase * 5, (phase - 0.79) * 4.75));
            }
            if (bedtime && actorIndex === 0) {
              const rise = passed ? Math.max(0, Math.min(1, (phase - 0.26) * 2.2)) : 0;
              actor.setPosition(stageLayout.propX + 32 - w * 0.085 * rise, groundY - 58 + 58 * rise).setAngle(-73 * (1 - rise));
            }
            if (story.id === 'rapunzel' && stage.id === 'spell' && passed && actorIndex === 0) {
              const descent = Math.max(0, Math.min(1, (phase - 0.23) * 1.45));
              actor.y += (groundY - actor.y) * descent;
            }
            if (stage.id === 'witch' && actorIndex === 2 && passed) {
              actor.setAngle(-64 * phase).setY(groundY - 28 * phase);
            }
            if (sleepingCourt || (sleepingGiant && actorIndex === 1)) {
              const wakes = sleepingCourt ? passed : !passed;
              const rise = wakes ? Phaser.Math.Easing.Sine.Out(Math.min(1, phase * 1.35)) : 0;
              actor.setAngle(-70 * (1 - rise)).setY(groundY - 18 * (1 - rise));
            }
            if (storm && actorIndex === 0 && passed) actor.x = w * (choreography.castX[0] + 0.16 * phase);
          });
          if (travelling && passed) {
            anchor.x = targetX + w * cfg.travelDistance * phase;
            if (storyAction === 'roll') {
              const halfWidth = motif.displayWidth * 0.5;
              motif.x = Phaser.Math.Clamp(w * (0.38 + 0.24 * phase), stageLayout.laneMinX + halfWidth, stageLayout.laneMaxX - halfWidth);
              motif.angle = Math.sin(phase * Math.PI * 5) * 1.6;
            }
            if (crossing) {
              anchor.x = Math.min(w * 0.89, targetX + w * 0.44 * phase);
              if (options.model?.clothes !== 'clothes.barkArmor' && options.model?.head !== 'head.helmet') {
                anchor.y = groundY - h * 0.35 * Math.sin(Math.PI * phase);
              }
            }
            if (motion === 'carry') {
              const held = castImages[goose ? 1 : 0];
              const carryX = targetX + w * 0.28 * phase;
              anchor.x = carryX;
              if (goose) anchor.y -= h * 0.13 * Math.sin(phase * Math.PI);
              held.setPosition(carryX + anchor.scaleX * 85, anchor.y - Math.sin(phase * Math.PI) * 64);
              if (goose) motif.setAlpha(Math.max(0, (phase - 0.72) * 3.6)).setPosition(carryX + 24, groundY - 6);
            }
          } else if (!passed) {
            anchor.x = targetX - w * cfg.failRetreat * Math.sin(Math.min(1, phase) * Math.PI / 2);
            if (climbing) anchor.y += rise * climbProgress * phase;
            else if (!downLadder) anchor.y += h * cfg.bobHeight * Math.sin(phase * Math.PI * 3);
            anchor.angle = -cfg.swayDegrees * Math.sin(phase * Math.PI);
          } else if (choreography.action === 'dance' || singBeat) {
            anchor.y = groundY - Math.abs(Math.sin(phase * Math.PI * 3)) * h * cfg.bobHeight;
            anchor.angle = cfg.swayDegrees * Math.sin(phase * Math.PI * 3);
          }
          propShadow.x = motif.x;
          castShadows.forEach((shadow, actorIndex) => { if (castImages[actorIndex].visible) shadow.x = castImages[actorIndex].x; });
          if (storyAction !== 'roll') motif.angle = (motion === 'wobble' || choreography.action === 'dance') ? cfg.swayDegrees * Math.sin(phase * Math.PI * 4) : 0;
          if (motion !== 'grow') motif.setScale(propScale * (1 + (passed ? cfg.motifPulse * 0.28 : -cfg.motifFailPulse) * Math.sin(phase * Math.PI)));
          if (sleepingCourt && passed) motif.setAlpha(phase).setScale(propScale * (0.4 + 0.6 * phase));
        }
        faeryShadow.setPosition(anchor.x, groundY - 2)
          .setAlpha(Math.max(0.05, 0.25 - (groundY - anchor.y) / 1800));
        if (companion) {
          if (underwater) companion.setPosition(anchor.x - 26, anchor.y + 29);
          else companion.setPosition(anchor.x + 76, anchor.y - 155 + Math.sin(state.t * 24) * 12);
        }
        if (t >= cfg.reactionAt && !reactionStarted) {
          reactionStarted = true;
          if (passed && (storyAction === 'wake' || storyAction === 'free' || storyAction === 'reveal' || storyAction === 'bloom')) {
            const lead = castImages[0];
            if (lead.visible) tweens.push(scene.tweens.add({ targets: lead, scale: lead.scale * 1.08, duration: 420, yoyo: true, ease: 'Sine.easeOut' }));
            if (castImages[1].visible) tweens.push(scene.tweens.add({ targets: castImages[1], angle: { from: -5, to: 5 }, duration: 520, yoyo: true, repeat: 1 }));
          }
          setAnim(passed ? (singBeat || openedShell ? 'singCelebrate' : 'happy') : 'idle');
        }
      },
      onComplete: () => {
        if (destroyed || token !== changeToken) return;
        anchor.setAngle(0);
        animating = false;
        narrationVisible(true);
        if (passed) {
          progress.setText(starter ? stepLabel(index) : `GOAL ${index + 1} OF ${story.stages.length}  ·  COMPLETE!`);
          showStageResult(stage.title, stage.success ?? stage.text);
          continueButton.setEnabled(true);
        } else {
          ctx.audio.sfx('wobble', { volume: 0.4 });
          showRetryEnding(stage);
        }
      },
    });
    tweens.push(beat);
  }

  function stepLabel(index: number) {
    return starter ? `Step ${index + 1} of ${story.stages.length}` : `GOAL ${index + 1} OF ${story.stages.length}`;
  }

  function showStage(index: number): void {
    ending = false;
    started = true;
    stageIndex = index;
    const stage = story.stages[index];
    const passed = options.passedStages[stage.id] === true;
    const token = ++changeToken;
    progress.setText(stepLabel(index));
    titleText.setText(stage.title);
    bodyText.setText(stage.text);
    continueButton.setLabel(starter ? 'Next' : index === story.stages.length - 1 ? 'See what happens' : 'Continue');
    animateBeat(index, passed, token);
  }

  function showEnding(): void {
    ending = true;
    useNarrationCard(false);
    bodyText.setScale(1);
    const token = ++changeToken;
    if (isSuccess) {
      progress.setText(starter ? 'The end' : 'A VERY HAPPY ENDING!');
      const rewards = options.rewardNames ?? {
        background: story.reward?.backgroundName ?? '',
        appearance: story.reward?.appearanceName ?? '',
      };
      setNarration('You did it!', story.ending);
      const note = options.appearanceUnlockNote?.();
      if (rewards.background && rewards.appearance) {
        const rewardNote = starter ? [STARTER_BIRTHDAY_UI.home, note].filter(Boolean).join('\n') : note;
        const height = starter ? rewardH + (note ? 130 : 94) : note ? rewardH + 80 : rewardH;
        const y = rewardY - (height - rewardH) / 2;
        const top = y - height / 2;
        const texture = roundedTexture(scene, cardW, height, 0xfff2d1, {
          stroke: 0x4f3968, strokeW: 6, radius: 26, shadow: 9,
        });
        card.setTexture(texture).setY(y).setDisplaySize(cardW, height);
        titleText.setOrigin(0.5, 0).setY(top + 12).setFontSize(43);
        bodyText.setOrigin(0.5, 0).setY(top + 61).setFontSize(36)
          .setScale(Math.min(1, (starter ? 64 : 70) / bodyText.height));
        rewardText.setOrigin(0.5, 0).setY(top + 134).setFontSize(starter ? 39 : 37)
          .setText(starter ? `Home: ${rewards.background}\nNew look: ${rewards.appearance}`
            : `You ${note ? 'earned' : 'unlocked'} ${rewards.background} and ${rewards.appearance}!`).setVisible(true);
        rewardText.setScale(Math.min(1, (starter ? 92 : 68) / rewardText.height));
        if (rewardNote) {
          const unlockText = add(makeText(scene, w / 2, top + (starter ? 231 : 202), rewardNote, {
            size: 38, color: 0x30223b, bold: false, wrap: cardW - 62, origin: [0.5, 0],
          }), 22);
          unlockText.setScale(Math.min(1, (starter ? height - 239 : 70) / unlockText.height));
        }
      }
      continueButton.setLabel(starter ? note ? 'Back to room' : STARTER_BIRTHDAY_UI.seeLook : 'Celebrate!');
      if (!successAwarded) {
        successAwarded = true;
        options.onSuccess?.();
      }
      ctx.audio.sting('success');
      setAnim('happy');
      burstConfetti(token);
    } else {
      progress.setText('THE STORY CAN BE TRIED AGAIN');
      showStageResult(story.stages[stageIndex].title, 'Try a different outfit from the room.');
      continueButton.setLabel('Back to room');
      ctx.audio.sting('fail');
      setAnim('happy');
    }
  }

  function showRetryEnding(stage: BirthdayStageView): void {
    ending = true;
    progress.setText(stepLabel(stageIndex));
    showStageResult(stage.title, options.stageNeeds?.[stage.id] ?? stage.text);
    continueButton.setLabel('Back to room');
    continueButton.setEnabled(true);
    motif.setAngle(0).setAlpha(0.9);
  }

  /**
   * The finale for finishing a whole story, deliberately big: the per-stage success effects were cut back to
   * small puffs at the wand/prop, but winning the birthday itself is the payoff and should fill the screen.
   */
  function burstConfetti(token: number): void {
    for (let i = 0; i < 24; i++) {
      const x = w * (0.24 + (i % 6) * 0.105);
      const y = h * (0.1 + Math.floor(i / 6) * 0.035);
      const confetti = add(scene.add.star(x, y, 5, 7, 16, STAR_COLORS[i % STAR_COLORS.length]), 30) as Phaser.GameObjects.Star;
      const fall = scene.tweens.add({
        targets: confetti, x: x + ((i % 2) ? 1 : -1) * (80 + (i % 5) * 18), y: h * (0.7 + (i % 3) * 0.06),
        angle: 240 + (i % 4) * 90, alpha: { from: 1, to: 0.15 }, scale: { from: 1, to: 0.3 },
        duration: 1150 + (i % 5) * 120, delay: i * 22, ease: 'Cubic.easeIn',
        onComplete: () => { if (!destroyed && token === changeToken) confetti.destroy(); },
      });
      tweens.push(fall);
    }
  }

  function advance(): void {
    if (destroyed || animating) return;
    ctx.audio.sfx('select');
    if (!started) { showStage(0); return; }
    if (ending) {
      if (finishSent) return;
      finishSent = true;
      options.onFinish(isSuccess ? 'success' : 'retry');
      return;
    }
    if (stageIndex + 1 < story.stages.length) showStage(stageIndex + 1);
    else showEnding();
  }

  if (options.startAt === 'first-stage') {
    showStage(0);
  } else {
    setNarration('Once upon a time…', story.intro);
    progress.setText(`A BIRTHDAY STORY  ·  ${story.stages.length} GOALS`);
    continueButton.setLabel('Start the story');
  }
  ctx.audio.music('dinoRun');

  return {
    update() {
      if (destroyed) return;
      for (const action of ctx.input.poll()) {
        if (action === 'back' && options.onBack) { options.onBack(); return; }
        if (action === 'back') continue;
        group.handle(action);
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      changeToken++;
      group.destroy();
      tweens.forEach((tw) => tw.remove());
      options.faery.play('idle');
      anchor.setPosition(savedRig.x, savedRig.y).setDepth(savedRig.depth).setScale(savedRig.scaleX, savedRig.scaleY).setRotation(savedRig.rotation);
      made.forEach((obj) => { if (obj.scene) obj.destroy(); });
      buttons.forEach((button) => { if (button.scene) button.destroy(); });
    },
  };
}
