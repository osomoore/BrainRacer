import './horseCatalogViewer.css';
import { Color, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { FRAME_STEPS, loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { CYCLES_PER_SECOND, GAITS } from '../../../shared/horse-renderer/poses';
import type { Gait, ModelId } from '../../../shared/horse-renderer/types';
import { createDeviceInput } from '../../../shared/input/deviceInput';
import { listProfiles } from '../../../shared/profiles';
import { loadTownProgress } from '../logic/progressionSave';
import { horseCatalog } from './catalog';
import { wildHorseLook } from '../art/horseLooks';

type ProfileStills = (number: number) => string;

export async function showHorseCatalog(stage: HTMLElement, params: URLSearchParams, devStills?: ProfileStills): Promise<void> {
  const page = document.createElement('main');
  page.className = 'nr-catalog-viewer';
  document.title = 'Horse Catalog · Number Ranch';
  const back = document.createElement('a');
  const titleUrl = new URL(location.pathname, location.href);
  if (params.has('mobile')) titleUrl.searchParams.set('mobile', params.get('mobile')!);
  back.href = titleUrl.href;
  back.className = 'nr-catalog-link';
  back.textContent = 'Back to Number Ranch';
  const heading = document.createElement('h1');
  heading.textContent = 'Number Ranch horse catalog';
  const controls = document.createElement('div');
  controls.className = 'nr-catalog-controls';

  function select(label: string, choices: Iterable<readonly [string, string]>) {
    const wrapper = document.createElement('label');
    const control = document.createElement('select');
    wrapper.append(label, control);
    for (const [value, title] of choices) control.add(new Option(title, value));
    return { wrapper, control };
  }

  const profiles = devStills ? [] : listProfiles();
  const rider = select('Rider', profiles.map(profile => [profile.id, profile.name]));
  rider.wrapper.hidden = profiles.length === 0;
  const choice = select('Horse', []);
  const gait = select('Gait', GAITS.map(value => [value, value]));
  gait.control.value = 'trot';
  const angle = select('View', [['40', 'Three-quarter'], ['90', 'Side'], ['0', 'Front'], ['180', 'Rear'], ['still', 'Profile still']]);
  if (params.get('view') === 'still') angle.control.value = 'still';
  const model = select('Model', [['low', 'Field 168'], ['detail', 'Field 300'], ['quaternius', 'Quaternius'], ['kernelcad', 'KernelCAD']]);
  model.control.value = 'quaternius';
  controls.append(choice.wrapper, gait.wrapper, angle.wrapper, model.wrapper);
  for (const [delta, label] of [[-1, 'Previous horse'], [1, 'Next horse']] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => stepHorse(delta));
    controls.append(button);
  }

  const preview = document.createElement('div');
  preview.className = 'nr-catalog-preview';
  const still = document.createElement('img');
  still.className = 'nr-catalog-still';
  still.width = 768;
  still.height = 576;
  const download = document.createElement('a');
  download.className = 'nr-catalog-link';
  download.textContent = 'Download profile PNG';
  const controllerTip = document.createElement('p');
  controllerTip.className = 'nr-catalog-controller-tip';
  controllerTip.textContent = 'Controller: Left / Right changes horse. Up / Down changes view. X changes rider. Back returns to Number Ranch.';
  controllerTip.hidden = true;
  const empty = document.createElement('p');
  empty.textContent = 'Keep a horse in Town to see it here.';
  const details = document.createElement('div');
  details.className = 'nr-catalog-details';
  const title = document.createElement('h2');
  const description = document.createElement('p');
  const facts = document.createElement('dl');
  details.append(title, description, download, facts);
  page.append(back, heading, rider.wrapper, empty, controls, controllerTip, preview, details);
  stage.replaceChildren(page);

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  renderer.domElement.setAttribute('aria-label', 'Animated horse preview');
  preview.append(renderer.domElement, still);
  const scene = new Scene();
  scene.background = new Color('#303e34');
  const camera = new OrthographicCamera(-1, 1, 0.8, -0.8, 0.1, 15);
  const devices = createDeviceInput(window, { keyboard: false });
  const profileCache = new Map<number, string>();
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let loadedModel: ModelId | undefined;
  let requestedModel: ModelId | undefined;
  let modelHeight = 1;
  let number = 0;
  let phase = 0;
  let last = performance.now();
  let animation = 0;

  function showStill(url: string, horseNumber: number): void {
    if (number !== horseNumber) return;
    const file = `horse-${String(horseNumber).padStart(3, '0')}.png`;
    download.href = url;
    download.download = file;
    if (angle.control.value === 'still') still.src = url;
    download.hidden = !devStills && angle.control.value !== 'still';
  }

  async function prepareStill(horseNumber: number): Promise<void> {
    const ready = devStills?.(horseNumber) ?? profileCache.get(horseNumber);
    if (ready) {
      showStill(ready, horseNumber);
    } else if (angle.control.value === 'still') {
      const { makeProfileStillRenderer } = await import('./profileStills');
      if (number !== horseNumber || angle.control.value !== 'still') return;
      const exporter = await makeProfileStillRenderer();
      try {
        if (number !== horseNumber || angle.control.value !== 'still') return;
        const png = exporter.render(horseNumber);
        profileCache.set(horseNumber, png);
        showStill(png, horseNumber);
      } finally {
        exporter.dispose();
      }
    }
  }

  function updateDetails(): void {
    number = Number(choice.control.value);
    const horse = horseCatalog[number - 1];
    preview.hidden = details.hidden = controls.hidden = !horse;
    empty.hidden = !!horse;
    const useStill = angle.control.value === 'still';
    renderer.domElement.hidden = useStill;
    still.hidden = !useStill;
    model.control.disabled = gait.control.disabled = useStill;
    still.removeAttribute('src');
    download.hidden = true;
    const url = new URL(location.href);
    if (horse) url.searchParams.set('horse', String(number));
    else url.searchParams.delete('horse');
    if (useStill) url.searchParams.set('view', 'still');
    else url.searchParams.delete('view');
    history.replaceState(null, '', url);
    if (!horse) return;

    title.textContent = `${number}. ${horse.name}`;
    description.textContent = horse.recipe;
    still.alt = `${horse.name} in side profile`;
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
    void prepareStill(number);
    if (!useStill) void setModel();
  }

  function chooseRider(preferred: number): void {
    const owned = !devStills && rider.control.value
      ? new Set(loadTownProgress(rider.control.value).stable.map(horse => horse.number))
      : new Set<number>();
    const visible = devStills ? horseCatalog : horseCatalog.filter(horse => owned.has(horse.number));
    choice.control.replaceChildren(...visible.map(horse => new Option(`${horse.number}. ${horse.name}`, String(horse.number))));
    if (visible.some(horse => horse.number === preferred)) choice.control.value = String(preferred);
    updateDetails();
  }

  function stepHorse(delta: number): void {
    const count = choice.control.options.length;
    if (!count) return;
    choice.control.selectedIndex = (choice.control.selectedIndex + delta + count) % count;
    updateDetails();
  }

  async function setModel(): Promise<void> {
    const next = model.control.value as ModelId;
    if (requestedModel === next) return;
    requestedModel = next;
    if (loadedModel === next) return;
    const asset = await loadHorse(next);
    if (requestedModel !== next) {
      asset.poses.dispose();
      asset.geometry.dispose();
      return;
    }
    batch?.dispose();
    batch = makeHorseBatch(asset, next, 1, { catalog: true, profile: true });
    loadedModel = next;
    modelHeight = asset.height;
    scene.add(batch.mesh);
  }

  function drawHorse(dt: number): void {
    const look = wildHorseLook(number);
    const activeGait = gait.control.value as Gait;
    const radians = Number(angle.control.value) * Math.PI / 180;
    phase = (phase + dt * CYCLES_PER_SECOND[activeGait]) % 1;
    const frame = GAITS.indexOf(activeGait) * FRAME_STEPS + Math.floor(phase * FRAME_STEPS);
    const aspect = Math.max(0.5, preview.clientWidth / Math.max(1, preview.clientHeight));
    const halfHeight = Math.max(0.92, 0.90 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position.set(4 * Math.sin(radians), 1.0, 4 * Math.cos(radians));
    camera.lookAt(0, modelHeight * look.height * look.size * 0.48, 0);
    camera.updateProjectionMatrix();
    batch?.setProfileTexture(angle.control.value === '90');
    batch?.setInstance(0, 0, 0, 0, look.width * look.size, look.height * look.size, look.length * look.size, frame, look);
    batch?.finish(1, false);
    renderer.render(scene, camera);
  }

  function draw(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const event of devices.poll()) {
      if (event.type !== 'action' || event.device.kind !== 'pad') continue;
      if (event.action === 'left' || event.action === 'right') stepHorse(event.action === 'left' ? -1 : 1);
      if (number && (event.action === 'up' || event.action === 'down')) {
        const count = angle.control.options.length;
        angle.control.selectedIndex = (angle.control.selectedIndex + (event.action === 'up' ? -1 : 1) + count) % count;
        updateDetails();
      }
      if (event.action === 'leftFace' && profiles.length > 1) {
        rider.control.selectedIndex = (rider.control.selectedIndex + 1) % profiles.length;
        chooseRider(number);
      }
      if (event.action === 'back') { location.assign(back.href); return; }
    }
    controllerTip.hidden = devices.pads().length === 0;
    if (number && still.hidden) drawHorse(dt);
    animation = requestAnimationFrame(draw);
  }

  if (devStills) {
    const all = document.createElement('h2');
    all.textContent = 'All 100 horses in profile';
    const gallery = document.createElement('div');
    gallery.className = 'nr-catalog-gallery';
    for (const horse of horseCatalog) {
      const card = document.createElement('button');
      card.type = 'button';
      const portrait = document.createElement('img');
      portrait.src = devStills(horse.number);
      portrait.alt = '';
      portrait.width = 768;
      portrait.height = 576;
      portrait.loading = 'lazy';
      const caption = document.createElement('span');
      caption.textContent = `${horse.number}. ${horse.name}`;
      card.append(portrait, caption);
      card.addEventListener('click', () => {
        choice.control.value = String(horse.number);
        updateDetails();
        heading.scrollIntoView({ block: 'start' });
        choice.control.focus({ preventScroll: true });
      });
      gallery.append(card);
    }
    page.append(all, gallery);
  }

  const fit = new ResizeObserver(() => renderer.setSize(preview.clientWidth, preview.clientHeight, false));
  fit.observe(preview);
  rider.control.addEventListener('change', () => chooseRider(number));
  choice.control.addEventListener('change', updateDetails);
  model.control.addEventListener('change', () => { void setModel(); });
  angle.control.addEventListener('change', updateDetails);
  addEventListener('pagehide', event => {
    if (event.persisted) return;
    cancelAnimationFrame(animation);
    fit.disconnect();
    devices.dispose();
    batch?.dispose();
    renderer.dispose();
  });
  chooseRider(Number(params.get('horse')));
  animation = requestAnimationFrame(draw);
}
