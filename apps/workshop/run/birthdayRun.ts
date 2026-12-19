/**
 * Mountable Birthday Test story presentation. The caller owns the selected story, the frozen faery loadout,
 * and persistence; this module owns the pane-local story sequence and its animated result.
 */
import Phaser from 'phaser';
import type { ModelRig, PaneContext, RigAnim } from '../core/runtime';
import { WS_FAERY_FX } from '../config';
import { positionedAnchor } from './common/elementTrailMath';
import { addBirthdayPicture } from '../art/faery/birthdayTextures';
import { Button } from '../ui/Button';
import { birthdayBeat } from './birthdayBeats';
import { Fx } from './common/fx';
import { FocusGroup } from '../ui/FocusGroup';
import { COLORS, backdropTexture, makeText, roundedTexture } from '../ui/style';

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
  /** The story's prepared faery rig. This same rig/loadout is animated through every stage. */
  readonly faery: ModelRig;
  /** Stage-id keyed results evaluated once from the prepared loadout. */
  readonly passedStages: Readonly<Record<string, boolean>>;
  /** Optional plain-language preparation notes for a retry, keyed by stage id. */
  readonly stageNeeds?: Readonly<Record<string, string>>;
  /** The briefing may already have introduced the story and its preparation needs. */
  readonly startAt?: 'intro' | 'first-stage';
  /** Override the human-facing reward names carried by the story content. */
  readonly rewardNames?: { readonly background: string; readonly appearance: string };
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
  add(addBirthdayPicture(scene, options.backgroundUrl, w / 2, h / 2, w, h, -995), -995);
  const bgVeil = add(scene.add.rectangle(w / 2, h / 2, w, h, 0x171635).setAlpha(0.38), -990);

  // A soft lower scrim keeps the story text legible over bright illustration art.
  const scrim = add(scene.add.rectangle(w / 2, h * 0.77, w, h * 0.46, 0x211738, 0.54), 2);
  const banner = add(makeText(scene, w / 2, 62, `BIRTHDAY TEST  ·  ${story.title}`, {
    size: ctx.layout === 'wide' ? 54 : 44, color: COLORS.paper, stroke: COLORS.ink,
    wrap: w - 90,
  }), 8);
  const progress = add(makeText(scene, w / 2, 132, '', {
    size: 44, color: 0xffe58a, stroke: COLORS.ink, wrap: w - 100,
  }), 8);

  const motif = add(scene.add.image(w * 0.72, h * 0.43, birthdayBeat(scene, story.id, story.stages[0]?.id).before), 12);
  motif.setDisplaySize(Math.min(w * 0.31, 390), Math.min(h * 0.42, 420));

  // The faery occupies an open lane above the narration card. The dedicated story illustration stays visible behind.
  anchor.setPosition(w * 0.25, h * 0.56).setDepth(18).setRotation(0);
  if (ctx.layout === 'tall') anchor.setScale(savedRig.scaleX * 0.8, savedRig.scaleY * 0.8);

  const cardW = w - 72;
  const cardH = Math.min(350, h * 0.34);
  const cardY = h - cardH * 0.56 - 166;
  const card = add(scene.add.image(w / 2, cardY, roundedTexture(scene, cardW, cardH, 0xfff2d1, {
    stroke: 0x4f3968, strokeW: 7, radius: 36, shadow: 16, gloss: true,
  })), 20);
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
    x: w / 2, y: h - 82, w: Math.min(500, w - 64), h: 118,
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

  // A one-time sprinkle of floating stars makes the illustrated scene feel alive without covering its characters.
  for (let i = 0; i < 8; i++) {
    const star = add(scene.add.star(
      w * (0.12 + ((i * 37) % 76) / 100),
      h * (0.18 + ((i * 23) % 46) / 100),
      5, 7, 17, STAR_COLORS[i % STAR_COLORS.length],
    ).setAlpha(0.45), 10) as Phaser.GameObjects.Star;
    const tw = scene.tweens.add({
      targets: star, alpha: { from: 0.12, to: 0.84 }, scale: { from: 0.74, to: 1.2 },
      angle: 45, duration: 1300 + i * 137, delay: i * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
    tweens.push(tw);
  }

  function setNarration(title: string, text: string): void {
    titleText.setText(title);
    bodyText.setText(text);
  }

  function narrationVisible(visible: boolean): void {
    scrim.setVisible(visible);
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
    const { before, after, motion } = birthdayBeat(scene, story.id, stage.id);
    const cfg = WS_FAERY_FX.birthday;
    const startX = w * cfg.startX, targetX = w * cfg.approachX;
    const groundY = h * cfg.groundY;
    const climbing = motion === 'climb';
    const travelling = motion === 'dash' || motion === 'carry';
    const magic = motion === 'grow' || motion === 'dispel' || motion === 'melt' || motion === 'shrink' || motion === 'bloom' || motion === 'light';
    const initialAnim: RigAnim = travelling ? 'run' : climbing ? 'flap' : 'walk';
    anchor.setPosition(startX, groundY).setAngle(0);
    motif.setTexture(before).setPosition(w * cfg.motifX, h * cfg.motifY).setScale(cfg.motifScale).setAlpha(1).setAngle(0);
    continueButton.setEnabled(false);
    setAnim(initialAnim);
    const state = { t: 0 };
    let actionStarted = false;
    let reactionStarted = false;
    const action = (): void => {
      if (actionStarted) return;
      actionStarted = true;
      setAnim(motion === 'dance' ? 'happy' : motion === 'sing' ? 'happy' : climbing ? 'flap' : travelling ? 'run' : 'idle');
      const tip = positionedAnchor(options.faery.anchor(motion === 'sing' ? 'mouth' : 'wandTip'), anchor);
      const successFx = WS_FAERY_FX.success;
      const resolveAction = (): void => {
        if (destroyed || token !== changeToken || !passed) return;
        motif.setTexture(after);
        fx.burst(fxLayer, motion === 'sing' ? 'notes' : 'sparkle', motif.x, motif.y, successFx.birthdayCount, { scale: successFx.scale, speed: successFx.speed });
      };
      if (magic) {
        fx.burst(fxLayer, 'sparkle', tip.x, tip.y, successFx.birthdayCount, { speed: successFx.speed, scale: successFx.scale });
        const orb = scene.add.circle(tip.x, tip.y, cfg.effectOrbRadius, 0xffed9c).setDepth(21);
        made.push(orb);
        tweens.push(scene.tweens.add({
          targets: orb, x: motif.x, y: motif.y, duration: cfg.effectTravelMs, ease: 'Sine.easeInOut',
          onComplete: () => { if (orb.scene) orb.destroy(); resolveAction(); },
        }));
        ctx.audio.sfx('sparkle', { volume: 0.45 });
      } else {
        if (motion === 'sing') fx.burst(fxLayer, 'notes', tip.x, tip.y, successFx.birthdayCount, { scale: successFx.scale, speed: successFx.speed });
        else if (travelling || motion === 'sneak' || motion === 'wobble') {
          fx.burst(fxLayer, motion === 'dash' ? 'dust' : 'sparkle', anchor.x, groundY, successFx.birthdayCount, { scale: successFx.scale, speed: successFx.speed });
        }
        resolveAction();
      }
    };
    const beat = scene.tweens.add({
      targets: state, t: 1, duration: cfg.beatMs, ease: 'Linear',
      onUpdate: () => {
        if (destroyed || token !== changeToken) return;
        const t = state.t;
        const approach = Math.min(1, t / cfg.actionAt);
        const progress = Phaser.Math.Easing.Sine.InOut(approach);
        anchor.x = startX + (targetX - startX) * progress;
        anchor.y = groundY - (climbing ? h * cfg.climbHeight * progress : Math.abs(Math.sin(approach * Math.PI * 4)) * h * cfg.bobHeight);
        if (t >= cfg.actionAt) {
          action();
          const phase = (t - cfg.actionAt) / (1 - cfg.actionAt);
          if (travelling && passed) {
            anchor.x = targetX + w * (cfg.travelX - cfg.approachX) * phase;
            motif.x = w * (cfg.motifX + cfg.motifTravel * phase);
          } else if (!passed) {
            anchor.x = targetX - w * cfg.failRetreat * Math.sin(Math.min(1, phase) * Math.PI / 2);
            anchor.y += h * cfg.bobHeight * Math.sin(phase * Math.PI * 3);
            anchor.angle = -cfg.swayDegrees * Math.sin(phase * Math.PI);
          } else if (motion === 'dance' || motion === 'sing') {
            anchor.y = groundY - Math.abs(Math.sin(phase * Math.PI * 3)) * h * cfg.bobHeight;
            anchor.angle = cfg.swayDegrees * Math.sin(phase * Math.PI * 3);
          }
          motif.angle = (motion === 'wobble' || motion === 'dance') ? cfg.swayDegrees * Math.sin(phase * Math.PI * 4) : 0;
          motif.setScale(cfg.motifScale + (passed ? cfg.motifPulse : -cfg.motifFailPulse) * Math.sin(phase * Math.PI));
        }
        if (t >= cfg.reactionAt && !reactionStarted) {
          reactionStarted = true;
          setAnim(passed ? 'celebrate' : 'idle');
        }
      },
      onComplete: () => {
        if (destroyed || token !== changeToken) return;
        anchor.setAngle(0);
        animating = false;
        narrationVisible(true);
        if (passed) {
          progress.setText(`GOAL ${index + 1} OF ${story.stages.length}  ?  COMPLETE!`);
          bodyText.setText(stage.success ?? stage.text);
          continueButton.setEnabled(true);
          if (motion === 'light') tweens.push(scene.tweens.add({ targets: bgVeil, alpha: 0.12, duration: 520, yoyo: true, hold: 700 }));
        } else {
          ctx.audio.sfx('wobble', { volume: 0.4 });
          showRetryEnding(stage);
        }
      },
    });
    tweens.push(beat);
  }

  function showStage(index: number): void {
    ending = false;
    started = true;
    stageIndex = index;
    const stage = story.stages[index];
    const passed = options.passedStages[stage.id] === true;
    const token = ++changeToken;
    progress.setText(`GOAL ${index + 1} OF ${story.stages.length}`);
    titleText.setText(stage.title);
    bodyText.setText(stage.text);
    continueButton.setLabel(index === story.stages.length - 1 ? 'See what happens' : 'Continue');
    animateBeat(index, passed, token);
  }

  function showEnding(): void {
    ending = true;
    const token = ++changeToken;
    if (isSuccess) {
      progress.setText('A VERY HAPPY ENDING!');
      const rewards = options.rewardNames ?? {
        background: story.reward?.backgroundName ?? '',
        appearance: story.reward?.appearanceName ?? '',
      };
      setNarration('You did it!', story.ending);
      if (rewards.background && rewards.appearance) {
        titleText.setY(cardY - 121);
        bodyText.setY(cardY - 18);
        rewardText.setText([rewards.background, rewards.appearance]).setVisible(true);
      }
      continueButton.setLabel('Celebrate!');
      if (!successAwarded) {
        successAwarded = true;
        options.onSuccess?.();
      }
      ctx.audio.sting('success');
      setAnim('celebrate');
      burstConfetti(token);
    } else {
      progress.setText('THE STORY CAN BE TRIED AGAIN');
      setNarration('Almost there!', 'A few parts of the story need more faery magic. You can change your outfit and try this same birthday story again!');
      continueButton.setLabel('Back to room');
      ctx.audio.sting('fail');
      setAnim('happy');
    }
    const endingArt = birthdayBeat(scene, story.id, undefined, true);
    motif.setTexture(endingArt.before).setAngle(0).setScale(0.92);
    if (endingArt.partner) {
      const partner = add(scene.add.image(w * 0.59, motif.y, endingArt.partner).setScale(0.83), 12);
      tweens.push(scene.tweens.add({
        targets: partner, angle: { from: 6, to: -6 }, y: partner.y - 16, duration: 850,
        yoyo: true, repeat: 2, ease: 'Sine.easeInOut',
      }));
    }
    const finishTw = scene.tweens.add({ targets: motif, scale: { from: 0.92, to: 1.14 }, angle: { from: -5, to: 5 }, duration: 1000, yoyo: true, repeat: isSuccess ? 1 : 0, ease: 'Sine.easeInOut' });
    tweens.push(finishTw);
  }

  function showRetryEnding(stage: BirthdayStageView): void {
    ending = true;
    progress.setText('GET READY TO TRY AGAIN');
    const needs = options.stageNeeds?.[stage.id];
    const note = needs
      ? `To try “${stage.title}” again, prepare the faery with ${needs}. You can change the outfit and retry this birthday story.`
      : `“${stage.title}” needs another try. You can change the faery outfit and try this same birthday story again.`;
    setNarration('Almost there!', note);
    continueButton.setLabel('Back to room');
    continueButton.setEnabled(true);
    motif.setAngle(0).setScale(0.92).setAlpha(0.9);
    options.faery.play('happy');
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
