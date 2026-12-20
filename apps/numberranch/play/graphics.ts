import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { makeRenderMetrics } from '../../../shared/horse-renderer/metrics';
import { makeRenderControls, type RenderSettings } from '../../../shared/horse-renderer/settings';
import { INITIAL_GRAPHICS } from '../config';

export function makeGraphicsMenu(
  parent: HTMLElement, settings: RenderSettings, change: (key: keyof RenderSettings) => void, leave: () => void,
) {
  const button = document.createElement('button');
  button.className = 'nr-graphics-button';
  button.textContent = 'Graphics';
  parent.append(button);

  const dialog = document.createElement('dialog');
  dialog.className = 'nr-graphics';
  dialog.setAttribute('aria-label', 'Graphics');
  const heading = document.createElement('h2');
  heading.textContent = 'Graphics';
  dialog.append(heading);
  const fields = document.createElement('div');
  fields.className = 'nr-graphics-fields';
  const { inputs, size } = makeRenderControls(fields, settings, change);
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
  actions.append(resume, title);
  const controls = [...inputs, resume, title];
  dialog.append(fields, stats, message, actions);
  parent.append(dialog);

  const toggle = () => {
    if (dialog.open) dialog.close();
    else {
      dialog.showModal();
      controls[0].focus();
    }
  };
  button.onclick = toggle;
  // Release the button's focus after closing so driving keys go back to the pasture.
  dialog.addEventListener('close', () => { if (document.activeElement === button) button.blur(); });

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
            if (control.type === 'range') {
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

/** Keep the current comparison settings when going back through setup. */
export const graphics: RenderSettings = { ...INITIAL_GRAPHICS };
