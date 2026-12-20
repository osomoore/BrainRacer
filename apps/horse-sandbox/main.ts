import {
  AmbientLight, Color, DirectionalLight, MathUtils, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { bindControls, type ModelId } from './controls';
import { advancePose, ride, riders, roam, standardPad, wild, type Horse } from './herd';
import { FRAME_STEPS, loadHorse } from '../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../shared/horse-renderer/horseBatch';
import { addPasture } from '../../shared/horse-renderer/pasture';
import { CYCLES_PER_SECOND, GAITS } from '../../shared/horse-renderer/poses';

const CAPACITY = wild.length + riders.length;
const stage = document.querySelector<HTMLElement>('#stage')!;
const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const overlay = document.querySelector<HTMLCanvasElement>('#labels')!;
const paint = overlay.getContext('2d');
const viewName = document.querySelector('#view-mode')!;
const viewHelp = document.querySelector('#view-help')!;
const resolutionOutput = document.querySelector('#resolution-value')!;
const gaitOutput = document.querySelector<HTMLOutputElement>('#riding-gaits')!;

function start() {
  const controls = bindControls(() => {
    updateSettings();
    void switchModel();
  });
  const { settings } = controls;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch {
    controls.status('WebGL 2 is unavailable in this browser');
    return;
  }

  const scene = new Scene();
  scene.background = new Color(0xa0b56c);
  scene.add(new AmbientLight(0xfff7da, 1.30));
  const sun = new DirectionalLight(0xfff3d3, 1.80);
  sun.position.set(-7, 11, 4);
  scene.add(sun);
  const pasture = addPasture(scene);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 130);
  const projected = new Vector3();
  const target = new Vector3();
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let liveAsset: { height: number; triangles: number } | undefined;
  let requested: ModelId | undefined;
  let loadingSequence = 0;
  let width = 0;
  let height = 0;
  let orbit = -1.27;
  let inspectZoom = 1.5;
  let orbitDrag: { pointer: number; x: number } | undefined;
  let inspectPhase = 0;
  let previous = 0;
  let animationElapsed = 0;
  let metricElapsed = 0;
  let metricFrames = 0;
  let warmThrough = 0;
  let dirtySize = true;
  let appliedResolution = 0;
  let lostContext = false;
  let pollGamepads = Boolean(navigator.getGamepads);
  let displayedGaits = '';
  const keys = new Set<string>();
  const inspection = { ...riders[0], x: 0, z: 0, heading: 0, phase: 0 };
  const labels: { horse: Horse; number: number; player: boolean }[] = [];
  const occupied: { x: number; y: number }[] = [];
  renderer.info.autoReset = false;

  function syncSize() {
    if (!dirtySize) return;
    dirtySize = false;
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    if (appliedResolution !== settings.resolution) {
      appliedResolution = settings.resolution;
      renderer.setPixelRatio(appliedResolution);
    }
    renderer.setSize(width, height, false);
    resolutionOutput.textContent =
      `${settings.resolution}× / ${canvas.width}×${canvas.height}`;
    overlay.width = width;
    overlay.height = height;
  }

  function updateSettings() {
    dirtySize ||= appliedResolution !== settings.resolution;
    stage.dataset.inspect = String(settings.inspect);
    viewName.textContent = settings.inspect ? 'Model inspection' : settings.split ? 'Shared pasture · 2 players' : 'Pasture ride';
    viewHelp.textContent = settings.inspect ? 'Drag to orbit · scroll to zoom' : 'Track-up orthographic';
    pasture.setScenery(settings.scenery, settings.inspect);
    pasture.field.visible = !settings.inspect;
    if (scene.background instanceof Color) scene.background.set(settings.inspect ? 0x798e72 : 0xa0b56c);
  }

  async function switchModel() {
    if (requested === settings.model) return;
    const model = settings.model;
    requested = model;
    const sequence = ++loadingSequence;
    controls.status('Preparing model…');
    try {
      const asset = await loadHorse(model);
      if (sequence !== loadingSequence) {
        asset.geometry.dispose();
        asset.poses.dispose();
        return;
      }
      const next = makeHorseBatch(asset, model, CAPACITY);
      batch?.dispose();
      batch = next;
      scene.add(next.mesh);
      liveAsset = { height: asset.height, triangles: asset.triangles };
      controls.status(`${asset.triangles.toLocaleString()} tris / horse`);
      warmThrough = performance.now() + 300;
      metricElapsed = 0;
      metricFrames = 0;
    } catch (error) {
      if (sequence === loadingSequence) controls.status('Model failed to load');
      console.error('Horse Lab model load failed', error);
    }
  }

  const keyBindings = [
    { left: 'KeyA', right: 'KeyD', forward: 'KeyW', reverse: 'KeyS', boost: 'ShiftLeft', alternate: 'ShiftRight' },
    { left: 'ArrowLeft', right: 'ArrowRight', forward: 'ArrowUp', reverse: 'ArrowDown', boost: 'ControlRight', alternate: 'ControlLeft' },
  ];
  const ridingKeys = new Set(keyBindings.flatMap(binding => Object.values(binding)));
  window.addEventListener('keydown', event => {
    if (!ridingKeys.has(event.code) || event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
    keys.add(event.code);
    event.preventDefault();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      previous = 0;
      animationElapsed = 0;
      metricElapsed = 0;
      metricFrames = 0;
      keys.clear();
    }
  });
  new ResizeObserver(() => { dirtySize = true; }).observe(stage);

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lostContext = true;
    controls.status('Graphics context lost');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lostContext = false;
    controls.status(liveAsset ? `${liveAsset.triangles.toLocaleString()} tris / horse` : 'Preparing model…');
  });

  window.addEventListener('horse-lab:reset-view', () => {
    orbit = -1.27;
    inspectZoom = 1.5;
    riders.forEach((rider, index) => {
      rider.x = index === 0 ? -1.4 : 1.4;
      rider.z = -1;
      rider.heading = 0;
      rider.speed = 0;
    });
  });
  canvas.addEventListener('pointerdown', event => {
    if (!settings.inspect) return;
    orbitDrag = { pointer: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (orbitDrag?.pointer !== event.pointerId) return;
    orbit += (event.clientX - orbitDrag.x) * 0.009;
    orbitDrag.x = event.clientX;
  });
  canvas.addEventListener('lostpointercapture', () => { orbitDrag = undefined; });
  canvas.addEventListener('wheel', event => {
    if (!settings.inspect) return;
    event.preventDefault();
    inspectZoom = MathUtils.clamp(inspectZoom * Math.exp(event.deltaY * 0.0015), 0.85, 4);
  }, { passive: false });

  function simulate(dt: number) {
    if (settings.inspect) {
      gaitOutput.hidden = true;
      return;
    }
    gaitOutput.hidden = false;
    let pads: Gamepad[] = [];
    if (pollGamepads) {
      try {
        pads = Array.from(navigator.getGamepads()).filter((pad): pad is Gamepad => !!pad?.connected);
      } catch {
        // Some browsers block gamepads on embedded or insecure origins.
        pollGamepads = false;
      }
    }
    for (let index = 0; index < (settings.split ? 2 : 1); index++) {
      const { left, right, forward, reverse, boost, alternate } = keyBindings[index];
      const pad = standardPad(pads[index]);
      const touch = index === 0 ? controls.touch : undefined;
      const keyboardSteer = Number(keys.has(right)) - Number(keys.has(left));
      const keyboardThrottle = Number(keys.has(forward)) - Number(keys.has(reverse));
      ride(riders[index], {
        steer: keyboardSteer || touch?.steer || pad.steer,
        throttle: keyboardThrottle || touch?.throttle || pad.throttle,
        sprint: keys.has(boost) || keys.has(alternate) || !!touch?.sprint || pad.sprint,
      }, dt);
    }
    for (let index = 0; index < settings.population; index++) roam(wild[index], dt);
    const text = settings.split ? `P1 ${riders[0].gait} / P2 ${riders[1].gait}` : `P1 ${riders[0].gait}`;
    if (text !== displayedGaits) {
      displayedGaits = text;
      gaitOutput.value = text;
    }
  }

  function prepareHorses(animationStep: number) {
    if (!batch) return;
    let count = 0;
    labels.length = 0;
    function place(actor: Horse, number: number, player: boolean) {
      if (animationStep > 0 || settings.inspect) {
        if (!settings.inspect) advancePose(actor, animationStep);
        actor.pose = GAITS.indexOf(actor.gait) * FRAME_STEPS + Math.floor(actor.phase * FRAME_STEPS);
      }
      batch!.setInstance(count, actor.x, actor.z, actor.heading, actor.width, actor.height, actor.length, actor.pose);
      if (settings.shadows) pasture.moveShadow(count, actor.x, actor.z, actor.heading, actor.width, actor.length);
      labels.push({ horse: actor, number, player });
      count++;
    }
    if (settings.inspect) {
      inspectPhase = (inspectPhase + animationStep * CYCLES_PER_SECOND[settings.gait]) % 1;
      inspection.gait = settings.gait;
      inspection.phase = inspectPhase;
      place(inspection, 1, true);
    } else {
      place(riders[0], 1, true);
      if (settings.split) place(riders[1], 2, true);
      for (let index = 0; index < settings.population; index++) place(wild[index], index + 3, false);
    }
    batch.finish(count, settings.inspect);
    pasture.shadows.visible = settings.shadows && !settings.inspect;
    pasture.shadows.count = count;
    if (pasture.shadows.visible) pasture.shadows.instanceMatrix.needsUpdate = true;
  }

  function drawLabels(left: number, span: number, player: number) {
    if (!paint) return;
    paint.save();
    paint.beginPath();
    paint.rect(left, 0, span, height);
    paint.clip();
    if (settings.split && !settings.inspect) {
      paint.font = 'bold 12px system-ui';
      paint.fillStyle = player === 0 ? '#eaf7bf' : '#c9edfc';
      paint.textAlign = 'left';
      paint.textBaseline = 'top';
      paint.fillText(`P${player + 1}`, left + 12, 12);
    }
    if (settings.labels && liveAsset && !settings.inspect) {
      occupied.length = 0;
      paint.font = 'bold 11px system-ui';
      paint.textAlign = 'center';
      paint.textBaseline = 'middle';
      for (const { horse, number, player: isPlayer } of labels) {
        projected.set(horse.x, liveAsset.height * horse.height + 0.19, horse.z).project(camera);
        const x = left + (projected.x + 1) * span / 2;
        const y = (1 - projected.y) * height / 2;
        if (x < left + 11 || x > left + span - 11 || y < 10 || y > height - 10) continue;
        if (!isPlayer && occupied.some(other => Math.abs(other.x - x) < 22 && Math.abs(other.y - y) < 13)) continue;
        occupied.push({ x, y });
        paint.fillStyle = isPlayer ? number === 1 ? '#263522' : '#163543' : '#213120cf';
        paint.fillRect(x - 10, y - 7, 20, 14);
        paint.fillStyle = isPlayer ? number === 1 ? '#eaf7bf' : '#c9edfc' : '#ffffff';
        paint.fillText(String(number), x, y);
      }
    }
    paint.restore();
  }

  function drawView(left: number, span: number, player: number) {
    const actor = riders[player];
    const heading = settings.inspect ? orbit : actor.heading;
    const x = Math.sin(heading);
    const z = Math.cos(heading);
    const tilt = MathUtils.degToRad(settings.inspect ? Math.max(14, settings.angle - 32) : settings.angle);
    const tiltSin = Math.sin(tilt);
    const tiltCos = Math.cos(tilt);
    const halfHeight = (settings.inspect ? inspectZoom : settings.zoom) / 2;
    const halfWidth = halfHeight * span / height;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    if (settings.inspect) target.set(0, (liveAsset?.height ?? 1) * 0.48, 0);
    else target.set(actor.x + x * 2.5, 0.22, actor.z + z * 2.5);
    camera.position.set(target.x - x * tiltCos * 42, target.y + tiltSin * 42, target.z - z * tiltCos * 42);
    camera.up.set(x * tiltSin, tiltCos, z * tiltSin);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.setViewport(left, 0, span, height);
    renderer.setScissor(left, 0, span, height);
    renderer.render(scene, camera);
    drawLabels(left, span, player);
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (lostContext || document.hidden) return;
    syncSize();
    const realDt = previous ? (now - previous) / 1000 : 0;
    const dt = Math.min(realDt, 0.05);
    previous = now;
    simulate(dt);
    animationElapsed = settings.animationHz ? animationElapsed + dt : 0;
    const step = settings.animationHz ? Math.floor(animationElapsed * settings.animationHz) / settings.animationHz : 0;
    animationElapsed -= step;
    prepareHorses(step);
    renderer.info.reset();
    paint?.clearRect(0, 0, width, height);
    const split = settings.split && !settings.inspect;
    renderer.setScissorTest(split);
    const seam = split ? Math.floor(width / 2) : width;
    drawView(0, seam, 0);
    if (split) {
      drawView(seam, width - seam, 1);
      if (paint) {
        paint.fillStyle = '#151e16';
        paint.fillRect(seam - 1, 0, 2, height);
      }
    }

    if (now >= warmThrough) {
      metricElapsed += realDt;
      metricFrames++;
      if (metricElapsed >= 0.5) {
        const { render, memory } = renderer.info;
        const frameMs = metricElapsed * 1000 / metricFrames;
        controls.metrics({
          fps: 1000 / frameMs, frameMs, triangles: render.triangles, calls: render.calls,
          geometries: memory.geometries, textures: memory.textures,
          bytes: pasture.bytes + (batch?.bytes ?? 0),
        });
        metricElapsed = 0;
        metricFrames = 0;
      }
    }
  }
  updateSettings();
  void switchModel();
  requestAnimationFrame(frame);
}

start();
