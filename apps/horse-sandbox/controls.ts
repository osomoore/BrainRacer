import './sandbox.css';

import type { Gait } from '../../shared/horse-renderer/types';
import { makeRenderControls, type RenderSettings } from '../../shared/horse-renderer/settings';
export type { Gait, ModelId } from '../../shared/horse-renderer/types';

export interface Settings extends RenderSettings {
  population: number;
  split: boolean;
  inspect: boolean;
  gait: Gait;
}

type Touch = { steer: number; throttle: number; sprint: boolean };

const defaults: Settings = {
  model: 'low', population: 50, angle: 55, zoom: 20, resolution: 0.75,
  animationHz: 15, scenery: 0.65, shadows: true, labels: true, split: false,
  inspect: false, gait: 'stand',
};

export function bindControls(onChange: (settings: Settings) => void): {
  settings: Settings;
  status(message: string): void;
  resolutionSize(width: number, height: number): void;
  touch: Touch;
} {
  const settings = { ...defaults };
  const touch: Touch = { steer: 0, throttle: 0, sprint: false };
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const common = makeRenderControls(document, settings, () => onChange(settings));
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => { settings[key] = value; onChange(settings); };
  const number = (id: string, key: 'population') => {
    const input = el<HTMLInputElement>(id);
    const output = el<HTMLOutputElement>(`${id}-value`);
    input.addEventListener('input', event => {
      const value = Number((event.currentTarget as HTMLInputElement).value);
      output.textContent = String(value);
      set(key, value);
    });
  };
  number('population', 'population');
  el<HTMLSelectElement>('gait').addEventListener('change', e => set('gait', (e.currentTarget as HTMLSelectElement).value as Gait));
  const bool = (id: string, key: 'split' | 'inspect') => el<HTMLInputElement>(id).addEventListener('change', e => set(key, (e.currentTarget as HTMLInputElement).checked));
  bool('split', 'split'); bool('inspect', 'inspect');

  window.addEventListener('blur', () => { touch.steer = 0; touch.throttle = 0; touch.sprint = false; });
  document.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach(button => {
    const action = button.dataset.touch!;
    const active = (value: boolean) => {
      if (action === 'left') touch.steer = value ? -1 : 0;
      if (action === 'right') touch.steer = value ? 1 : 0;
      if (action === 'forward') touch.throttle = value ? 1 : 0;
      if (action === 'reverse') touch.throttle = value ? -1 : 0;
      if (action === 'sprint') touch.sprint = value;
      button.classList.toggle('pressed', value);
    };
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); active(true); });
    button.addEventListener('pointerup', () => active(false));
    button.addEventListener('pointercancel', () => active(false));
    button.addEventListener('lostpointercapture', () => active(false));
  });
  const dock = el<HTMLButtonElement>('dock-toggle');
  dock.addEventListener('click', () => {
    const hidden = document.body.classList.toggle('panel-hidden');
    dock.setAttribute('aria-expanded', String(!hidden));
  });
  el<HTMLButtonElement>('reset-view').addEventListener('click', () => window.dispatchEvent(new CustomEvent('horse-lab:reset-view')));

  return {
    settings,
    status(message) { el<HTMLElement>('status').textContent = message; },
    resolutionSize(width, height) { common.size(width, height); },
    touch,
  };
}
