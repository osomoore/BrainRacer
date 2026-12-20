import './sandbox.css';

import type { Gait, ModelId } from '../../shared/horse-renderer/types';
export type { Gait, ModelId } from '../../shared/horse-renderer/types';

export interface Settings {
  model: ModelId;
  population: number;
  angle: number;
  zoom: number;
  resolution: number;
  animationHz: number;
  scenery: number;
  shadows: boolean;
  labels: boolean;
  split: boolean;
  inspect: boolean;
  gait: Gait;
}

type Metrics = { fps: number; frameMs: number; triangles: number; calls: number; geometries: number; textures: number; bytes: number };
type Touch = { steer: number; throttle: number; sprint: boolean };

const defaults: Settings = {
  model: 'low', population: 50, angle: 55, zoom: 20, resolution: 0.75,
  animationHz: 15, scenery: 0.65, shadows: true, labels: true, split: false,
  inspect: false, gait: 'stand',
};

export function bindControls(onChange: (settings: Settings) => void): {
  settings: Settings;
  status(message: string): void;
  metrics(data: Metrics): void;
  touch: Touch;
} {
  const settings = { ...defaults };
  const touch: Touch = { steer: 0, throttle: 0, sprint: false };
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    settings[key] = value;
    updateReadout(key);
    onChange(settings);
  };
  const updateReadout = (key: keyof Settings) => {
    const readouts: Partial<Record<keyof Settings, string>> = {
      population: `${settings.population}`,
      angle: `${settings.angle}°`,
      zoom: `${settings.zoom} lengths`,
      resolution: `${settings.resolution.toFixed(2).replace(/0$/, '')}×`,
      animationHz: settings.animationHz === 0 ? 'Frozen' : `${settings.animationHz} Hz`,
      scenery: `${Math.round(settings.scenery * 100)}%`,
    };
    const out = document.getElementById(`${key.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}-value`);
    if (out && readouts[key] !== undefined) out.textContent = readouts[key]!;
  };
  const number = (id: string, key: 'population' | 'angle' | 'zoom' | 'resolution' | 'animationHz' | 'scenery') => {
    el<HTMLInputElement>(id).addEventListener('input', event => set(key, Number((event.currentTarget as HTMLInputElement).value)));
  };
  number('population', 'population'); number('angle', 'angle'); number('zoom', 'zoom');
  number('resolution', 'resolution'); number('animation-hz', 'animationHz'); number('scenery', 'scenery');
  el<HTMLSelectElement>('model').addEventListener('change', e => set('model', (e.currentTarget as HTMLSelectElement).value as ModelId));
  el<HTMLSelectElement>('gait').addEventListener('change', e => set('gait', (e.currentTarget as HTMLSelectElement).value as Gait));
  const bool = (id: string, key: 'shadows' | 'labels' | 'split' | 'inspect') => el<HTMLInputElement>(id).addEventListener('change', e => set(key, (e.currentTarget as HTMLInputElement).checked));
  bool('shadows', 'shadows'); bool('labels-toggle', 'labels'); bool('split', 'split'); bool('inspect', 'inspect');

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
    metrics(data) {
      el('metric-fps').textContent = data.fps.toFixed(0);
      el('metric-frame').innerHTML = `${data.frameMs.toFixed(1)} <small>ms</small>`;
      el('metric-triangles').textContent = data.triangles.toLocaleString();
      el('metric-calls').textContent = data.calls.toLocaleString();
      el('metric-geometries').textContent = `${data.geometries} / ${data.textures}`;
      el('metric-memory').textContent = data.bytes >= 1_000_000 ? `${(data.bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(data.bytes / 1000)} KB`;
    },
    touch,
  };
}
