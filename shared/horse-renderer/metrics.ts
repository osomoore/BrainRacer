import type { WebGLInfo } from 'three';

export interface RenderMetricData {
  fps: number; frameMs: number; triangles: number; calls: number;
  geometries: number; textures: number; bytes: number;
}

function formatBytes(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
}

const fields = [
  ['fps', 'FPS'], ['frame', 'FRAME'], ['triangles', 'TRIANGLES'], ['calls', 'DRAW CALLS'],
  ['geometries', 'GEOMETRIES / TEXTURES'], ['memory', 'ASSET MEMORY EST.'],
] as const;

export function makeRenderMetrics(parent: Document | HTMLElement) {
  if (!parent.querySelector('#metric-fps')) {
    const document = parent instanceof Document ? parent : parent.ownerDocument;
    const strip = document.createElement('div');
    strip.className = 'metric-strip';
    strip.setAttribute('aria-label', 'Renderer metrics');
    for (const [id, label] of fields) {
      const cell = document.createElement('div');
      const caption = document.createElement('span');
      caption.textContent = label;
      const value = document.createElement('b');
      value.id = `metric-${id}`;
      value.textContent = '—';
      cell.append(caption, value);
      strip.append(cell);
    }
    (parent instanceof Document ? parent.body : parent).append(strip);
  }
  const [fps, frame, triangles, calls, assets, memory] = fields.map(([id]) => parent.querySelector<HTMLElement>(`#metric-${id}`)!);
  return {
    update(data: RenderMetricData) {
      fps.textContent = data.fps.toFixed(0);
      frame.innerHTML = `${data.frameMs.toFixed(1)} <small>ms</small>`;
      triangles.textContent = data.triangles.toLocaleString();
      calls.textContent = data.calls.toLocaleString();
      assets.textContent = `${data.geometries} / ${data.textures}`;
      memory.textContent = formatBytes(data.bytes);
    },
  };
}

export function makeRenderMeter(publish: (data: RenderMetricData) => void, intervalSec = .5) {
  let elapsed = 0;
  let frames = 0;
  let triangles = 0;
  let calls = 0;
  const reset = () => { elapsed = frames = triangles = calls = 0; };
  return {
    // Both viewports have rendered and contributed to info.render when this is called.
    sample(frameSeconds: number, info: Pick<WebGLInfo, 'render' | 'memory' | 'reset'>, bytes: number) {
      if (frameSeconds <= 0) {
        info.reset();
        reset();
        return;
      }
      triangles += info.render.triangles;
      calls += info.render.calls;
      elapsed += frameSeconds;
      frames++;
      info.reset();
      if (elapsed < intervalSec) return;
      const frameMs = elapsed * 1000 / frames;
      const { geometries, textures } = info.memory;
      publish({ fps: 1000 / frameMs, frameMs, triangles: Math.round(triangles / frames),
        calls: Math.round(calls / frames), geometries, textures, bytes });
      reset();
    },
    reset,
  };
}
