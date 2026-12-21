import './horseCatalogViewer.css';
import { Color, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { FRAME_STEPS, loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { CYCLES_PER_SECOND, GAITS } from '../../../shared/horse-renderer/poses';
import type { Gait, ModelId } from '../../../shared/horse-renderer/types';
import { horseCatalog } from '../catalog/catalog';
import { wildHorseLook } from '../art/horseLooks';

export async function showHorseCatalog(stage: HTMLElement, params: URLSearchParams): Promise<void> {
  const page = document.createElement('main');
  page.className = 'nr-catalog-viewer';
  const heading = document.createElement('h1');
  heading.textContent = 'Number Ranch horse catalog';
  const controls = document.createElement('div');
  controls.className = 'nr-catalog-controls';
  function select(label: string, choices: Iterable<readonly [string, string]>) {
    const wrapper = document.createElement('label');
    const control = document.createElement('select');
    wrapper.append(label, control);
    for (const [value, title] of choices) control.add(new Option(title, value));
    controls.append(wrapper);
    return control;
  }
  const choice = select('Horse', horseCatalog.map(horse => [String(horse.number), `${horse.number}. ${horse.name}`]));
  choice.value = String(Math.max(1, Math.min(100, Math.floor(Number(params.get('horse')) || 1))));
  const gaitControl = select('Gait', GAITS.map(gait => [gait, gait]));
  gaitControl.value = 'trot';
  const angleControl = select('View', [['40', 'Three-quarter'], ['90', 'Side'], ['0', 'Front'], ['180', 'Rear']]);
  const modelControl = select('Model', [['low', 'Field 168'], ['detail', 'Field 300'], ['quaternius', 'Quaternius'], ['kernelcad', 'KernelCAD']]);
  modelControl.value = 'quaternius';
  for (const [delta, label] of [[-1, 'Previous horse'], [1, 'Next horse']] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      choice.selectedIndex = (choice.selectedIndex + delta + horseCatalog.length) % horseCatalog.length;
      updateDetails();
    });
    controls.append(button);
  }
  const preview = document.createElement('div');
  preview.className = 'nr-catalog-preview';
  const details = document.createElement('div');
  details.className = 'nr-catalog-details';
  const title = document.createElement('h2');
  const description = document.createElement('p');
  const facts = document.createElement('dl');
  details.append(title, description, facts);
  page.append(heading, controls, preview, details);
  stage.replaceChildren(page);

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  renderer.domElement.setAttribute('aria-label', 'Animated horse preview');
  preview.append(renderer.domElement);
  const scene = new Scene();
  scene.background = new Color('#303e34');
  const camera = new OrthographicCamera(-1, 1, 0.8, -0.8, 0.1, 15);
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let version = 0;
  let modelHeight = 1;
  let number = 1;
  let phase = 0;
  let last = performance.now();

  function updateDetails(): void {
    number = Number(choice.value);
    const horse = horseCatalog[number - 1];
    title.textContent = `${number}. ${horse.name}`;
    description.textContent = horse.recipe;
    facts.replaceChildren();
    for (const [label, value] of [
      ['Body', horse.body], ['Mane', horse.mane], ['Tail', horse.tail],
      ['Feathering', horse.feathering], ['Size', horse.appearance.size], ['Finish', horse.appearance.finish],
      ['Pattern', horse.appearance.patternVariant], ['Coat color', horse.appearance.bodyColor],
      ['Mane color', horse.appearance.maneColor], ['Tail color', horse.appearance.tailColor],
      ['Speed', horse.stats.speed], ['Acceleration', horse.stats.acceleration],
      ['Turning', horse.stats.turning], ['Stamina', horse.stats.stamina],
    ]) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = String(label);
      detail.textContent = String(value);
      facts.append(term, detail);
    }
    const url = new URL(location.href);
    url.searchParams.set('horse', String(number));
    history.replaceState(null, '', url);
  }

  async function setModel(): Promise<void> {
    const id = ++version;
    const model = modelControl.value as ModelId;
    const asset = await loadHorse(model);
    if (id !== version) {
      asset.poses.dispose();
      asset.geometry.dispose();
      return;
    }
    batch?.dispose();
    batch = makeHorseBatch(asset, model, 1, { catalog: true });
    modelHeight = asset.height;
    scene.add(batch.mesh);
  }

  function draw(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const look = wildHorseLook(number);
    const gait = gaitControl.value as Gait;
    const degrees = Number(angleControl.value);
    const angle = degrees * Math.PI / 180;
    phase = (phase + dt * CYCLES_PER_SECOND[gait]) % 1;
    const frame = GAITS.indexOf(gait) * FRAME_STEPS + Math.floor(phase * FRAME_STEPS);
    const aspect = Math.max(0.5, preview.clientWidth / Math.max(1, preview.clientHeight));
    const halfHeight = Math.max(0.92, 0.90 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position.set(4 * Math.sin(angle), 1.0, 4 * Math.cos(angle));
    camera.lookAt(0, modelHeight * look.height * look.size * 0.48, 0);
    camera.updateProjectionMatrix();
    batch?.setInstance(0, 0, 0, 0, look.width * look.size, look.height * look.size, look.length * look.size, frame, look);
    batch?.finish(1, false);
    renderer.render(scene, camera);
    requestAnimationFrame(draw);
  }

  const fit = new ResizeObserver(() => renderer.setSize(preview.clientWidth, preview.clientHeight, false));
  fit.observe(preview);
  choice.addEventListener('change', updateDetails);
  modelControl.addEventListener('change', () => { void setModel(); });
  updateDetails();
  await setModel();
  requestAnimationFrame(draw);
}
