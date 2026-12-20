import './gameShell.css';

/** The stage outlives both renderers, so entering the pasture keeps fullscreen active. */
export function installGameShell(stage: HTMLElement): void {
  const prevent = (event: Event) => event.preventDefault();
  stage.addEventListener('contextmenu', prevent);
  // Safari exposes gesture events for zoom even in pages that use touch-action.
  stage.addEventListener('gesturestart', prevent, { passive: false });
  stage.addEventListener('gesturechange', prevent, { passive: false });
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  }, { passive: false });

  if (!document.fullscreenEnabled || !stage.requestFullscreen) return;

  let requesting = false;
  let padFrame = 0;
  let wasFullscreen = false;
  let heldButtons = new Set<string>();

  function request(): void {
    if (requesting || document.fullscreenElement || document.hidden) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    requesting = true;
    void stage.requestFullscreen({ navigationUI: 'hide' })
      .catch(() => { /* Keep playing in the viewport and allow another gesture to retry. */ })
      .finally(() => {
        requesting = false;
        schedulePadPoll();
      });
  }

  // Browsers that count gamepad presses as user activation do so when gamepads are polled.
  // Poll here because the menu adapter intentionally ignores buttons on a newly seen pad.
  function readButtons(): Set<string> {
    const buttons = new Set<string>();
    try {
      for (const pad of navigator.getGamepads?.() ?? []) {
        if (!pad?.connected) continue;
        pad.buttons.forEach((button, index) => {
          if (button.value >= 0.75) buttons.add(`${pad.index}:${index}`);
        });
      }
    } catch { /* A browser or a permissions policy can disable gamepad access. */ }
    return buttons;
  }

  function pollPads(): void {
    padFrame = 0;
    const buttons = readButtons();
    const freshPress = Array.from(buttons).some(button => !heldButtons.has(button));
    heldButtons = buttons;
    if (freshPress) request();
    schedulePadPoll();
  }

  function schedulePadPoll(): void {
    if (!navigator.getGamepads || requesting || document.fullscreenElement || document.hidden) {
      cancelAnimationFrame(padFrame);
      padFrame = 0;
    } else if (!padFrame) {
      padFrame = requestAnimationFrame(pollPads);
    }
  }

  document.addEventListener('fullscreenchange', () => {
    const fullscreen = !!document.fullscreenElement;
    // If a controller button was held when fullscreen ended, wait for a fresh press.
    if (wasFullscreen && !fullscreen) heldButtons = readButtons();
    wasFullscreen = fullscreen;
    schedulePadPoll();
  });
  document.addEventListener('visibilitychange', schedulePadPoll);

  window.addEventListener('keydown', event => {
    if (!event.isTrusted) return;
    if (event.key === 'Escape') {
      // Some browsers consume Escape themselves. If it reaches the game, keep it
      // from also backing out of setup or the pasture.
      if (document.fullscreenElement === stage && !stage.querySelector('dialog[open]')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) void document.exitFullscreen().catch(() => {});
      }
      return;
    }
    if (!event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) request();
  }, { capture: true });
  stage.addEventListener('pointerdown', event => {
    if (event.isTrusted && event.isPrimary && event.pointerType === 'mouse' && event.button === 0) request();
  }, { capture: true });
  stage.addEventListener('pointerup', event => {
    if (event.isTrusted && event.isPrimary && event.pointerType !== 'mouse') request();
  }, { capture: true });
  schedulePadPoll();
}
