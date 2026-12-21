import type { ModelId } from './types';

export interface RenderSettings {
  model: ModelId;
  angle: number;
  zoom: number;
  resolution: number;
  animationHz: number;
  scenery: number;
  shadows: boolean;
  labels: boolean;
}

type NumericKey = 'angle' | 'zoom' | 'resolution' | 'animationHz' | 'scenery';
type ChangeKey = keyof RenderSettings;
type NumberControl = { id: string; label: string; key: NumericKey; min: number; max: number; step: number; format: (value: number) => string };

const numberControls: NumberControl[] = [
  { id: 'angle', label: 'Camera angle', key: 'angle', min: 30, max: 90, step: 1, format: value => `${value}°` },
  { id: 'zoom', label: 'Zoom distance', key: 'zoom', min: 5, max: 50, step: 1, format: value => `${value} lengths` },
  { id: 'resolution', label: 'Render resolution', key: 'resolution', min: .25, max: 1.5, step: .05, format: value => `${value.toFixed(2).replace(/0$/, '')}×` },
  { id: 'animation-hz', label: 'Animation rate', key: 'animationHz', min: 0, max: 60, step: 15, format: value => value === 0 ? 'Frozen' : `${value} Hz` },
  { id: 'scenery', label: 'Scenery density', key: 'scenery', min: 0, max: 1, step: .05, format: value => `${Math.round(value * 100)}%` },
];

function findOrCreate<K extends 'input' | 'select'>(
  parent: Document | HTMLElement, id: string, tag: K, labelText: string, type?: 'range' | 'checkbox',
): HTMLElementTagNameMap[K] {
  const existing = parent.querySelector<HTMLElementTagNameMap[K]>(`#${id}`);
  if (existing) return existing;
  const document = parent instanceof Document ? parent : parent.ownerDocument;
  const host = parent instanceof Document ? parent.body : parent;
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = labelText;
  const control = document.createElement(tag);
  control.id = id;
  if (control instanceof HTMLInputElement && type) control.type = type;
  if (type === 'range') {
    const row = document.createElement('div');
    row.className = 'shared-render-range';
    const heading = document.createElement('div');
    heading.className = 'range-heading';
    const output = document.createElement('output');
    output.id = `${id}-value`;
    output.setAttribute('for', id);
    heading.append(label, output);
    row.append(heading, control);
    host.append(row);
  } else {
    label.className = 'shared-render-control';
    label.append(control);
    host.append(label);
  }
  return control;
}

export function makeRenderControls(parent: Document | HTMLElement, settings: RenderSettings, onChange: (key: ChangeKey) => void, options: { includeZoom?: boolean } = {}) {
  const inputs: (HTMLInputElement | HTMLSelectElement)[] = [];
  const model = findOrCreate(parent, 'model', 'select', 'Geometry model');
  if (!model.options.length) {
    for (const [value, label] of [['low', 'Field 168'], ['detail', 'Field 300'], ['quaternius', 'Quaternius'], ['kernelcad', 'KernelCAD']] as const) {
      model.add(new Option(label, value));
    }
  }
  model.value = settings.model;
  model.addEventListener('change', () => { settings.model = model.value as ModelId; onChange('model'); });
  inputs.push(model);

  for (const spec of numberControls.filter(item => item.key !== 'zoom' || options.includeZoom !== false)) {
    const input = findOrCreate(parent, spec.id, 'input', spec.label, 'range');
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(settings[spec.key]);
    const output = parent.querySelector<HTMLOutputElement>(`#${spec.id}-value`);
    if (output) output.textContent = spec.format(settings[spec.key]);
    input.addEventListener('input', () => {
      settings[spec.key] = Number(input.value);
      if (output) output.textContent = spec.format(settings[spec.key]);
      onChange(spec.key);
    });
    inputs.push(input);
  }
  for (const [id, key, label] of [['shadows', 'shadows', 'Ground shadows'], ['labels-toggle', 'labels', 'Horse labels']] as const) {
    const input = findOrCreate(parent, id, 'input', label, 'checkbox');
    input.checked = settings[key];
    input.addEventListener('change', () => { settings[key] = input.checked; onChange(key); });
    inputs.push(input);
  }
  return {
    inputs,
    size(width: number, height: number) {
      const output = parent.querySelector<HTMLOutputElement>('#resolution-value');
      if (output) output.textContent = `${settings.resolution}× / ${width}×${height}`;
    },
  };
}
