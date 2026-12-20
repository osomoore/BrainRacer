import type { DeviceEvent } from '../../../shared/input/deviceInput';
import type { ModelId } from '../../../shared/horse-renderer/types';
import { GRAPHICS_OPTIONS, INITIAL_GRAPHICS } from '../config';

export interface GraphicsSettings {
  model: ModelId;
  scenery: number;
  resolution: number;
  animationHz: number;
  shadows: boolean;
  labels: boolean;
}

export function makeGraphicsMenu(
  parent: HTMLElement, settings: GraphicsSettings, change: () => void, leave: () => void,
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
  const controls: (HTMLSelectElement | HTMLButtonElement)[] = [];
  function select<K extends keyof GraphicsSettings>(
    title: string, key: K, values: readonly GraphicsSettings[K][], label: (value: GraphicsSettings[K]) => string,
  ) {
    const row = document.createElement('label');
    const input = document.createElement('select');
    values.forEach(value => input.add(new Option(label(value))));
    input.selectedIndex = values.indexOf(settings[key]);
    input.addEventListener('change', () => {
      settings[key] = values[input.selectedIndex];
      change();
    });
    row.append(title, input);
    dialog.append(row);
    controls.push(input);
  }
  select('Horse model', 'model', GRAPHICS_OPTIONS.model.map(({ value }) => value),
    value => GRAPHICS_OPTIONS.model.find(model => model.value === value)!.label);
  select('Scenery', 'scenery', GRAPHICS_OPTIONS.scenery, value => Math.round(value * 100) + '%');
  select('Resolution', 'resolution', GRAPHICS_OPTIONS.resolution, value => value + '×');
  select('Animation', 'animationHz', GRAPHICS_OPTIONS.animationHz, value => value ? value + ' Hz' : 'Frozen');
  select('Contact shadows', 'shadows', [true, false], value => value ? 'On' : 'Off');
  select('Horse numbers', 'labels', [true, false], value => value ? 'On' : 'Off');

  const message = document.createElement('output');
  message.setAttribute('aria-live', 'polite');
  const actions = document.createElement('div');
  const resume = document.createElement('button');
  resume.textContent = 'Resume';
  resume.onclick = () => dialog.close();
  const title = document.createElement('button');
  title.textContent = 'Return to title';
  title.onclick = leave;
  actions.append(resume, title);
  controls.push(resume, title);
  dialog.append(message, actions);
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
        case 'right':
          if (control instanceof HTMLSelectElement) {
            const delta = event.action === 'left' ? -1 : 1;
            control.selectedIndex = (control.selectedIndex + delta + control.length) % control.length;
            control.dispatchEvent(new Event('change'));
          }
          break;
        case 'confirm': if (control instanceof HTMLButtonElement) control.click(); break;
      }
    },
  };
}

/** Keep the current comparison settings when going back through setup. */
export const graphics: GraphicsSettings = { ...INITIAL_GRAPHICS };
