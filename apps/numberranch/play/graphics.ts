import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { makeRenderMetrics } from '../../../shared/horse-renderer/metrics';
import { makeRenderControls, type RenderSettings } from '../../../shared/horse-renderer/settings';
import { INITIAL_GRAPHICS, PASTURE_SETTINGS, PHONE_GRAPHICS } from '../config';
import { saveNextPasture, validWorldSeed, type NextPasture } from './pastureSettings';

export function makeGraphicsMenu(
  parent: HTMLElement, settings: RenderSettings, change: (key: keyof RenderSettings) => void, leave: () => void,
  nextPasture: Required<NextPasture>, restart: () => void,
) {
  // The menu's open button now lives per-player, under each non-pad player's name in their HUD
  // (docs/NUMBER_RANCH.md decision 20) — PlayerHud.ts builds it and calls menu.toggle() below.
  const dialog = document.createElement('dialog');
  dialog.className = 'nr-graphics';
  dialog.setAttribute('aria-label', 'Graphics');
  const heading = document.createElement('h2');
  heading.textContent = 'Graphics';
  dialog.append(heading);
  const fields = document.createElement('div');
  fields.className = 'nr-graphics-fields';
  const { inputs, size } = makeRenderControls(fields, settings, change);
  const pastureFields = document.createElement('fieldset');
  pastureFields.className = 'nr-pasture-options';
  const legend = document.createElement('legend');
  legend.textContent = 'Next ride';
  pastureFields.append(legend);
  const numberField = (caption: string, value: number, min: number, max: number) => {
    const label = document.createElement('label');
    label.textContent = caption;
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.value = String(value);
    label.append(input);
    pastureFields.append(label);
    return input;
  };
  const herdSize = numberField('Wild horses', nextPasture.herdSize, ...PASTURE_SETTINGS.herdRange);
  const seed = numberField('World seed', nextPasture.seed, 0, PASTURE_SETTINGS.maxSeed);
  const updateNextPasture = () => {
    if (herdSize.checkValidity() && Number.isInteger(herdSize.valueAsNumber)
      && validWorldSeed(seed.valueAsNumber)) {
      nextPasture.herdSize = herdSize.valueAsNumber;
      nextPasture.seed = seed.valueAsNumber;
      saveNextPasture(nextPasture);
    }
  };
  herdSize.required = seed.required = true;
  herdSize.addEventListener('input', updateNextPasture);
  seed.addEventListener('input', updateNextPasture);

  const stats = document.createElement('div');
  stats.className = 'nr-graphics-stats';
  const metrics = makeRenderMetrics(stats);

  const message = document.createElement('output');
  message.className = 'nr-graphics-status';
  message.setAttribute('aria-live', 'polite');
  const actions = document.createElement('div');
  actions.className = 'nr-graphics-actions';
  const resume = document.createElement('button');
  resume.textContent = 'Resume';
  resume.onclick = () => dialog.close();
  const title = document.createElement('button');
  title.textContent = 'Return to title';
  title.onclick = leave;
  const restartRide = document.createElement('button');
  restartRide.textContent = 'Restart ride';
  restartRide.onclick = () => {
    if (!herdSize.reportValidity() || !seed.reportValidity()) return;
    updateNextPasture();
    restart();
  };
  actions.append(resume, restartRide, title);
  const controls = [...inputs, herdSize, seed, resume, restartRide, title];
  dialog.append(fields, pastureFields, stats, message, actions);
  parent.append(dialog);

  const toggle = () => {
    if (dialog.open) dialog.close();
    else {
      dialog.showModal();
      controls[0].focus();
    }
  };
  // Release a gear button's focus after closing so driving keys go back to the pasture.
  dialog.addEventListener('close', () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.classList.contains('nr-graphics-button')) active.blur();
  });

  return {
    get open() { return dialog.open; },
    toggle,
    metrics,
    size,
    status(text: string) { message.textContent = text; },
    handle(event: DeviceEvent): void {
      if (event.type === 'admin' || (event.type === 'action' && event.action === 'menu')) {
        toggle();
        return;
      }
      if (!dialog.open || event.type !== 'action') return;
      const index = Math.max(0, controls.findIndex(control => control === document.activeElement));
      const control = controls[index];
      switch (event.action) {
        case 'back': dialog.close(); break;
        case 'up': controls[(index + controls.length - 1) % controls.length].focus(); break;
        case 'down': controls[(index + 1) % controls.length].focus(); break;
        case 'left':
        case 'right': {
          const delta = event.action === 'left' ? -1 : 1;
          if (control instanceof HTMLSelectElement) {
            control.selectedIndex = (control.selectedIndex + delta + control.length) % control.length;
            control.dispatchEvent(new Event('change'));
          } else if (control instanceof HTMLInputElement) {
            if (control.type === 'range' || control.type === 'number') {
              const previous = control.value;
              control.stepUp(delta);
              if (control.value !== previous) control.dispatchEvent(new Event('input'));
            } else if (control.type === 'checkbox' && control.checked !== (delta > 0)) {
              control.click();
            }
          }
          break;
        }
        case 'confirm':
          if (control instanceof HTMLButtonElement || (control instanceof HTMLInputElement && control.type === 'checkbox')) {
            control.click();
          }
          break;
      }
    },
  };
}

/** Keep the current settings when going back through setup. */
export const desktopGraphics: RenderSettings = { ...INITIAL_GRAPHICS };
export const phoneGraphics: RenderSettings = { ...INITIAL_GRAPHICS, ...PHONE_GRAPHICS };
