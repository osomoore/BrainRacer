import './CatchPreview.css';
import { Color, OrthographicCamera, Scene, Vector4, type WebGLRenderer } from 'three';
import { FRAME_STEPS, type BakedHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { CYCLES_PER_SECOND, GAITS } from '../../../shared/horse-renderer/poses';
import type { ModelId } from '../../../shared/horse-renderer/types';
import { horseName, wildHorseLook } from '../art/horseLooks';
import type { Horse } from '../logic/horse';

export interface CatchPreview {
  setModel(asset: BakedHorse, model: ModelId): void;
  show(player: number, horse: Horse, firstCatch: boolean): void;
  draw(dt: number): readonly DOMRect[];
  readonly bytes: number;
  dispose(): void;
}

let speechOwner: CatchPreview | undefined;
const TROT_FIRST_FRAME = GAITS.indexOf('trot') * FRAME_STEPS;
const PREVIEW_MS = 4600;

/**
 * Uses the pasture renderer and scissor viewports. Its batch owns a small geometry clone and
 * borrows the baked pose texture so the pasture loader remains its sole owner.
 */
export function makeCatchPreview(renderer: WebGLRenderer, field: HTMLElement, playerCount: number): CatchPreview {
  let disposed = false;
  let phase = 0;
  const scene = new Scene();
  scene.background = new Color(0x26392c);
  const camera = new OrthographicCamera(-1, 1, .75, -.75, .1, 20);
  camera.position.set(3.7, 1.15, 0.9);
  camera.lookAt(0, .48, 0);
  const previousViewport = new Vector4();
  const previousScissor = new Vector4();
  const covered: DOMRect[] = [];
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let horseHeight = 1;
  const panels = Array.from({ length: playerCount }, (_, index) => {
    const panel = document.createElement('section');
    panel.className = `nr-catch-preview nr-catch-preview-${index}`;
    panel.hidden = true;
    const visual = document.createElement('div');
    visual.className = 'nr-catch-preview-visual';
    visual.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    copy.className = 'nr-catch-preview-copy';
    const number = document.createElement('div'); number.className = 'nr-catch-preview-number';
    const numberRow = document.createElement('div');
    numberRow.className = 'nr-catch-preview-number-row';
    const star = document.createElement('span');
    star.className = 'nr-catch-preview-star';
    star.textContent = '★';
    star.setAttribute('role', 'img');
    star.setAttribute('aria-label', 'First catch');
    numberRow.append(number, star);
    const name = document.createElement('div'); name.className = 'nr-catch-preview-name';
    const type = document.createElement('div'); type.className = 'nr-catch-preview-type';
    copy.append(numberRow, name, type);
    panel.append(visual, copy);
    field.append(panel);
    return { panel, visual, number, star, name, type, look: undefined as ReturnType<typeof wildHorseLook> | undefined,
      closeTimer: undefined as ReturnType<typeof setTimeout> | undefined };
  });

  function setModel(asset: BakedHorse, model: ModelId): void {
    if (disposed) return;
    batch?.dispose();
    horseHeight = asset.height;
    batch = makeHorseBatch(asset, model, 1, { sharePoseTexture: true, catalog: true });
    scene.add(batch.mesh);
  }

  function cancelSpeech(): void {
    if (speechOwner === api) {
      speechOwner = undefined;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }
  }

  function show(player: number, horse: Horse, firstCatch: boolean): void {
    if (disposed) return;
    const panel = panels[player];
    if (!panel) return;
    const look = wildHorseLook(horse.number);
    const name = horseName(horse.number);
    panel.number.textContent = String(horse.number);
    panel.star.hidden = !firstCatch;
    panel.name.textContent = name;
    panel.type.textContent = look.description;
    panel.look = look;
    panel.panel.hidden = false;
    panel.panel.classList.add('nr-catch-preview-open');
    if (panel.closeTimer) clearTimeout(panel.closeTimer);
    panel.closeTimer = setTimeout(() => {
      panel.closeTimer = undefined;
      panel.panel.classList.remove('nr-catch-preview-open');
      panel.panel.hidden = true;
      panel.look = undefined;
    }, PREVIEW_MS);
    if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      speechOwner = api;
      // SpeechSynthesis queues simultaneous catches from both players.
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(`${name}, ${look.description}`));
    }
  }

  function draw(dt: number): readonly DOMRect[] {
    covered.length = 0;
    if (disposed || !batch || !panels.some(({ look }) => look)) return covered;
    const canvasRect = renderer.domElement.getBoundingClientRect();
    if (!canvasRect.width || !canvasRect.height) return covered;
    phase = (phase + dt * CYCLES_PER_SECOND.trot) % 1;
    const pose = TROT_FIRST_FRAME + Math.floor(phase * FRAME_STEPS);
    const sx = renderer.domElement.width / canvasRect.width;
    const sy = renderer.domElement.height / canvasRect.height;
    renderer.getViewport(previousViewport);
    renderer.getScissor(previousScissor);
    const hadScissor = renderer.getScissorTest();
    renderer.setScissorTest(true);
    for (const { panel, visual, look } of panels) {
      if (!look) continue;
      const rect = visual.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const x = Math.round((rect.left - canvasRect.left) * sx);
      const y = Math.round((canvasRect.bottom - rect.bottom) * sy);
      const width = Math.round(rect.width * sx);
      const height = Math.round(rect.height * sy);
      if (width < 1 || height < 1) continue;
      const aspect = width / height;
      const posedHeight = horseHeight * look.height;
      const halfHeight = Math.max((posedHeight + .28) / 2, .65 * look.length / aspect);
      camera.lookAt(0, posedHeight / 2, 0);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      batch.setInstance(0, 0, 0, 0, look.width, look.height, look.length, pose, look);
      batch.finish(1, false);
      renderer.setViewport(x, y, width, height);
      renderer.setScissor(x, y, width, height);
      renderer.render(scene, camera);
      covered.push(panel.getBoundingClientRect());
    }
    renderer.setScissor(previousScissor);
    renderer.setScissorTest(hadScissor);
    renderer.setViewport(previousViewport);
    return covered;
  }

  const api: CatchPreview = {
    setModel,
    show,
    draw,
    get bytes() { return batch?.bytes ?? 0; },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelSpeech();
      batch?.dispose();
      for (const entry of panels) {
        if (entry.closeTimer) clearTimeout(entry.closeTimer);
        entry.panel.remove();
      }
    },
  };
  return api;
}
