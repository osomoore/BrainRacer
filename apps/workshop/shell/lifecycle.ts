import type Phaser from 'phaser';
import { platform } from '../platform/target';

/** Pause the whole Workshop while its host is hidden, preserving which scenes were already paused. */
export function bindWorkshopLifecycle(game: Phaser.Game): () => void {
  let pausedScenes: string[] | undefined;
  let disposed = false;
  let retryFrame = 0;
  let audioTransition = Promise.resolve();
  let pausedAt: number | undefined;
  let pressedGamepadButtons = new Set<string>();
  const context = (): AudioContext | undefined => (game.sound as unknown as { context?: AudioContext } | undefined)?.context;

  const detachAudioRetry = (): void => {
    window.removeEventListener('pointerdown', retryAudio, true);
    window.removeEventListener('keydown', retryAudio, true);
    if (retryFrame) cancelAnimationFrame(retryFrame);
    retryFrame = 0;
    pressedGamepadButtons.clear();
  };
  const retryAudio = (): void => {
    const audio = context();
    if (!audio || (audio.state !== 'suspended' && audio.state !== 'interrupted')) { detachAudioRetry(); return; }
    void audio.resume().then(() => { if (context()?.state === 'running') detachAudioRetry(); }).catch(() => {});
  };
  const watchGamepad = (): void => {
    if (!retryFrame) return;
    try {
      const pads = navigator.getGamepads?.() ?? [];
      const pressed = new Set<string>();
      [...pads].forEach((pad, padIndex) => pad?.buttons.forEach((button, buttonIndex) => {
        if (button.pressed) pressed.add(`${padIndex}:${buttonIndex}`);
      }));
      if ([...pressed].some((id) => !pressedGamepadButtons.has(id))) retryAudio();
      pressedGamepadButtons = pressed;
    } catch { /* some embedded browsers deny gamepad access */ }
    if (retryFrame) retryFrame = requestAnimationFrame(watchGamepad);
  };

  const pause = (): void => {
    if (disposed) return;
    if (!pausedScenes) pausedScenes = [];
    if (pausedAt === undefined) pausedAt = Date.now();
    const active = game.scene.getScenes(true).map((scene) => scene.scene.key);
    for (const key of active) {
      if (!pausedScenes.includes(key)) {
        pausedScenes.push(key);
        game.scene.pause(key);
      }
    }
    detachAudioRetry();
    game.loop.sleep();
    const audio = context();
    if (audio?.state === 'running') {
      audioTransition = audioTransition.then(async () => {
        if (audio.state === 'running') await audio.suspend();
      }).catch(() => {});
    }
  };

  const resume = (): void => {
    if (disposed || !pausedScenes) return;
    const scenes = pausedScenes;
    pausedScenes = undefined;
    const hiddenMs = pausedAt === undefined ? 0 : Math.max(0, Date.now() - pausedAt);
    pausedAt = undefined;
    // Reset the clock before waking so the first frame cannot advance timers by the hidden duration.
    game.loop.resetDelta();
    game.loop.wake();
    for (const key of scenes) {
      const scene = game.scene.getScene(key) as Phaser.Scene & { tweens?: { prevTime: number; startTime: number } };
      const tweens = scene.tweens;
      if (tweens && tweens.prevTime > 0 && hiddenMs > 0) {
        tweens.prevTime += hiddenMs;
        tweens.startTime += hiddenMs;
      }
      game.scene.resume(key);
    }
    const audio = context();
    if (audio) {
      audioTransition = audioTransition.then(() => {
        if (disposed || pausedScenes || (audio.state !== 'suspended' && audio.state !== 'interrupted')) return;
        window.addEventListener('pointerdown', retryAudio, true);
        window.addEventListener('keydown', retryAudio, true);
        if (!retryFrame) retryFrame = requestAnimationFrame(watchGamepad);
        // Do not await this: some browsers keep resume() pending until a gesture arrives.
        void audio.resume().then(() => { if (context()?.state === 'running') detachAudioRetry(); }).catch(() => {});
      }).catch(() => {});
    }
  };

  const unpause = platform.onPause(pause);
  const unresume = platform.onResume(resume);
  game.events.once('ready', () => queueMicrotask(() => { if (document.hidden) pause(); }));
  if (document.visibilityState === 'hidden') pause();
  return () => {
    disposed = true;
    unpause();
    unresume();
    detachAudioRetry();
  };
}
