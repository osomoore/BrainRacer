import './pasture.css';
import { AmbientLight, Color, DirectionalLight, Scene, WebGLRenderer } from 'three';
import { Rng } from '../../../src/core/rng';
import { createDeviceInput } from '../../../shared/input/deviceInput';
import { FRAME_STEPS, loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { makeRenderMeter } from '../../../shared/horse-renderer/metrics';
import { CYCLES_PER_SECOND, GAITS, liftForGait } from '../../../shared/horse-renderer/poses';
import type { RenderSettings } from '../../../shared/horse-renderer/settings';
import type { ModelId } from '../../../shared/horse-renderer/types';
import { riderHorseLooks, wildHorseLook } from '../art/horseLooks';
import { MATH, MAX_FRAME_SEC, PASTURE_VIEW as VIEW, RIDE, WORLD } from '../config';
import { makePlayerHud } from '../hud/PlayerHud';
import { loadAdminSettings } from '../logic/adminSettings';
import type { Horse } from '../logic/horse';
import { inThrowRange } from '../logic/lasso';
import { Ranch, type RanchCommand } from '../logic/ranch';
import { loadRanchScore, saveTownDeposit } from '../logic/save';
import { unproject } from '../logic/view';
import { generateWorld } from '../logic/worldGen';
import type { RideSceneData } from '../shell/types';
import { HorseLabels } from './HorseLabels';
import { PastureCamera } from './PastureCamera';
import { addRanchWorld } from './RanchWorld';
import { limitSharedMove } from './framing';
import { desktopGraphics, makeGraphicsMenu, phoneGraphics } from './graphics';
import { RideInput } from './input';
import { loadNextPasture } from './pastureSettings';

interface Pose { phase: number; frame: number; lift: number }

function advance(pose: Pose, speed: number, dt: number): void {
  const [walk, trot, gallop] = VIEW.gaitSpeed;
  const magnitude = Math.abs(speed);
  const gaitIndex = magnitude < walk ? 0 : magnitude < trot ? 1 : magnitude < gallop ? 2 : 3;
  const gait = GAITS[gaitIndex];
  pose.phase = (pose.phase + dt * CYCLES_PER_SECOND[gait] * (speed < 0 ? -1 : 1)) % 1;
  if (pose.phase < 0) pose.phase += 1;
  pose.frame = gaitIndex * FRAME_STEPS + Math.floor(pose.phase * FRAME_STEPS);
  pose.lift = liftForGait(gait, pose.phase);
}

export function startRide(stage: HTMLElement, data: RideSceneData, onReturn: () => void): void {
  const touchIndex = data.players.findIndex(player => player.device.kind === 'touch');
  const mobile = touchIndex >= 0;
  const graphics = mobile ? phoneGraphics : desktopGraphics;
  const root = document.createElement('main');
  root.className = mobile ? 'nr-pasture nr-pasture-touch' : 'nr-pasture';
  const field = document.createElement('div');
  field.className = 'nr-field';
  const sidebar = document.createElement('aside');
  sidebar.className = 'nr-sidebar';
  const canvas = document.createElement('canvas');
  canvas.className = 'nr-world';
  canvas.setAttribute('aria-label', 'Number Ranch pasture');
  const labelCanvas = document.createElement('canvas');
  labelCanvas.className = 'nr-labels';
  labelCanvas.setAttribute('aria-hidden', 'true');
  const panes = document.createElement('div');
  panes.className = 'nr-views';
  const notice = document.createElement('div');
  notice.className = 'nr-notice';
  notice.setAttribute('role', 'status');
  const regroup = document.createElement('p');
  regroup.className = 'nr-regroup';
  regroup.textContent = 'Ride closer together';
  regroup.setAttribute('role', 'status');
  regroup.hidden = true;
  field.append(canvas, labelCanvas, panes, regroup, notice);
  root.append(field);
  if (mobile) root.append(sidebar);

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false });
  } catch (error) {
    console.error('Number Ranch could not initialize WebGL', error);
    notice.textContent = 'This device could not start the 3D pasture.';
    const back = document.createElement('button');
    back.className = 'nr-graphics-button';
    back.textContent = 'Return to title';
    back.onclick = () => { root.remove(); onReturn(); };
    field.append(back);
    stage.append(root);
    back.focus();
    return;
  }
  renderer.info.autoReset = false;

  const scene = new Scene();
  scene.background = new Color(0xa0b56c);
  scene.add(new AmbientLight(0xffffff, 1.25));
  const sun = new DirectionalLight(0xffeed1, 2);
  sun.position.set(-12, 18, 8);
  scene.add(sun);
  const savedSettings = loadNextPasture();
  const seed = data.seed ?? savedSettings.seed ?? (Date.now() >>> 0);
  const nextPasture = { seed, herdSize: savedSettings.herdSize };
  const world = generateWorld(new Rng(seed), WORLD);
  const ranch = new Ranch(world, seed, data.players.map(player => ({
    ...player.setup, score: loadRanchScore(player.profile.id), autoTarget: player.device.kind !== 'touch',
  })), loadAdminSettings().corralEquations, nextPasture.herdSize);
  // Per player: mount, current answer supply, and room for a retired horse on a rope.
  const capacity = nextPasture.herdSize + data.players.length * (3 + MATH.decoyOffsets.length);
  const ranchWorld = addRanchWorld(scene, world, ranch.town, data.players.length, capacity);
  const { pasture } = ranchWorld;
  const labels = new HorseLabels(labelCanvas, mobile);
  const view = new PastureCamera();
  data.players.forEach((_, index) => view.camera.layers.enable(index + 1));
  let nextTouch: NonNullable<RanchCommand['touch']> = {};
  const menuInput = createDeviceInput(window, { keyboard: false });
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };
  const riders = data.players.map((player, index) => {
    const pane = document.createElement('div');
    pane.className = 'nr-view';
    if (index !== touchIndex) panes.append(pane);
    const hud = index === touchIndex
      ? makePlayerHud(sidebar, player, { action: action => { nextTouch.action = action; } })
      : makePlayerHud(pane, player);
    return { hud, input: new RideInput(player.device), pose: { phase: index / 2, frame: 0, lift: 0 } };
  });
  const horsePoses = new WeakMap<Horse, Pose>();
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let modelHeight = 1;
  let requestedModel: ModelId | undefined;
  let modelVersion = 0;
  let frameId = 0;
  let lastFrame = 0;
  let poseElapsed = 0;
  let lariatAngle = 0;
  let dirtySize = true;
  let disposed = false;
  let contextLost = false;
  let wasPaused = false;

  const menu = makeGraphicsMenu(field, graphics, applyGraphics, leave, nextPasture,
    () => closeRide({ ...data, seed: nextPasture.seed }));
  const meter = makeRenderMeter(menu.metrics.update);
  const resize = new ResizeObserver(() => { dirtySize = true; });
  resize.observe(field);
  stage.append(root);

  function status(message: string): void {
    notice.textContent = message;
    notice.hidden = !message;
  }

  async function switchModel(model: ModelId): Promise<void> {
    requestedModel = model;
    const version = ++modelVersion;
    menu.status('Preparing model…');
    if (!batch) status('Preparing the pasture…');
    try {
      const asset = await loadHorse(model);
      if (disposed || version !== modelVersion) {
        asset.geometry.dispose();
        asset.poses.dispose();
        return;
      }
      const next = makeHorseBatch(asset, model, capacity);
      batch?.dispose();
      batch = next;
      scene.add(next.mesh);
      modelHeight = asset.height;
      meter.reset();
      menu.status('');
      if (!contextLost) status('');
    } catch (error) {
      if (disposed || version !== modelVersion) return;
      console.error('Number Ranch horse model failed to load', error);
      menu.status('Model could not load. Choose another model.');
      if (!batch) status('Horse model could not load. Open Graphics to choose another.');
    }
  }

  function applyGraphics(key?: keyof RenderSettings): void {
    if (!key || key === 'scenery') pasture.setScenery(graphics.scenery, false, 'tuft');
    if ((!key || key === 'model') && graphics.model !== requestedModel) void switchModel(graphics.model);
    if (!key || key === 'resolution') dirtySize = true;
    meter.reset();
  }

  function syncSize(): void {
    if (!dirtySize) return;
    dirtySize = false;
    const width = Math.max(1, field.clientWidth);
    const height = Math.max(1, field.clientHeight);
    labelCanvas.width = width;
    labelCanvas.height = height;
    renderer.setSize(Math.max(1, Math.round(width * graphics.resolution)),
      Math.max(1, Math.round(height * graphics.resolution)), false);
    menu.size(canvas.width, canvas.height);
    view.update(ranch.riders.map(rider => rider.state), width / height, 0, graphics);
  }

  function place(index: number, x: number, y: number, angle: number, radius: number, pose: Pose,
    look: ReturnType<typeof wildHorseLook>): void {
    const size = radius * 2 / VIEW.units;
    const heading = Math.PI / 2 - angle;
    const width = size * look.width;
    const length = size * look.length;
    batch?.setInstance(index, x / VIEW.units, y / VIEW.units, heading, width, size * look.height, length, pose.frame, look);
    if (graphics.shadows) pasture.moveShadow(index, x / VIEW.units, y / VIEW.units, heading, width, length);
  }

  function draw(dt: number): void {
    poseElapsed = graphics.animationHz ? poseElapsed + dt : 0;
    const poseStep = Math.floor(poseElapsed * graphics.animationHz) / (graphics.animationHz || 1);
    poseElapsed -= poseStep;
    lariatAngle = (lariatAngle + RIDE.lariatSpinRad * dt) % (Math.PI * 2);
    let count = 0;
    const selected = ranch.riders.map(rider => ranch.horses.find(horse => horse.id === (rider.tug?.horseId ?? rider.targetId)));
    ranch.riders.forEach(({ state, tug }, index) => {
      const pose = riders[index].pose;
      if (poseStep) advance(pose, Math.hypot(state.vx, state.vy) * Math.sign(state.speed), poseStep);
      place(count++, state.x, state.y, state.angle, RIDE.radius, pose, riderHorseLooks[index]);
      ranchWorld.syncRider(index, state, selected[index], !!tug, modelHeight, lariatAngle, pose.lift);
    });
    for (const horse of ranch.horses) {
      let pose = horsePoses.get(horse);
      if (!pose) {
        pose = { phase: (horse.id * 0.618) % 1, frame: 0, lift: 0 };
        horsePoses.set(horse, pose);
      }
      if (poseStep) advance(pose, Math.hypot(horse.vx, horse.vy), poseStep);
      place(count++, horse.x, horse.y, horse.angle, horse.radius, pose, wildHorseLook(horse.number, horse.id));
    }
    batch?.finish(count, false);
    pasture.shadows.visible = graphics.shadows && !!batch;
    pasture.shadows.count = count;
    if (pasture.shadows.visible) pasture.shadows.instanceMatrix.needsUpdate = true;

    view.update(ranch.riders.map(rider => rider.state), labelCanvas.width / labelCanvas.height, dt, graphics);
    if (regroup.hidden === view.regroup) regroup.hidden = !view.regroup;
    renderer.setViewport(0, 0, canvas.width, canvas.height);
    renderer.render(scene, view.camera);
    labels.draw(view.camera, ranch.horses, modelHeight, selected, graphics.labels && !!batch);

    riders.forEach(({ hud }, index) => {
      const rider = ranch.riders[index];
      const horse = selected[index];
      const town = ranch.townDirection(rider, view.viewport);
      hud.update(rider, ranch.capacity, town && Math.atan2(town.y, town.x), horse,
        !!horse && !rider.tug && inThrowRange(rider.state, horse));
    });
  }

  function frame(now: number): void {
    for (const event of menuInput.poll()) {
      menu.handle(event);
      if (disposed) return;
    }
    syncSize();
    const frameSeconds = lastFrame ? (now - lastFrame) / 1000 : 0;
    const dt = Math.min(frameSeconds, MAX_FRAME_SEC);
    lastFrame = now;
    const commands = riders.map(({ input }, index): RanchCommand => {
      const command = input.read();
      return index === touchIndex ? { ...command, touch: nextTouch } : command;
    });
    nextTouch = {};
    const paused = menu.open || !batch || contextLost;
    if (paused || wasPaused) ranch.syncHeldInputs(commands);
    else if (dt > 0) {
      const views = riders.map(() => view.viewport);
      const aspect = labelCanvas.width / labelCanvas.height;
      for (const { rider, points } of ranch.step(commands, views, dt, riders.length > 1
        ? (states, index, displacement) => limitSharedMove(states, index, displacement, aspect, graphics)
        : undefined)) {
        saveTownDeposit(data.players[rider].profile.id, points);
      }
    }
    wasPaused = paused;
    if (!contextLost) {
      // Keep drawing and animating in the graphics preview while settings own the controls.
      draw(dt);
      meter.sample(frameSeconds, renderer.info, ranchWorld.bytes + (batch?.bytes ?? 0));
    }
    frameId = requestAnimationFrame(frame);
  }

  function leave(): void { closeRide(); }

  function closeRide(restart?: RideSceneData): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frameId);
    listeners.abort();
    resize.disconnect();
    menuInput.dispose();
    riders.forEach(({ input, hud }) => { input.destroy(); hud.destroy(); });
    batch?.dispose();
    ranchWorld.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    root.remove();
    if (restart) startRide(stage, restart, onReturn);
    else onReturn();
  }

  if (mobile) canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || event.button !== 0 || menu.open || !batch) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relativeX = (event.clientX - rect.left) / rect.width;
    const relativeY = (event.clientY - rect.top) / rect.height;
    const horse = labels.pick(relativeX * labelCanvas.width, relativeY * labelCanvas.height);
    if (horse) nextTouch = { targetId: horse.id };
    else nextTouch = { destination: unproject(view.viewport,
      { x: relativeX * view.viewport.width, y: relativeY * view.viewport.height }) };
  }, listenerOptions);

  window.addEventListener('keydown', event => {
    if (event.repeat) return;
    if (event.code === 'F9') { event.preventDefault(); menu.toggle(); }
    if (event.code === 'Escape' && !menu.open && !document.fullscreenElement) {
      event.preventDefault();
      leave();
    }
  }, listenerOptions);
  document.addEventListener('visibilitychange', () => { lastFrame = 0; meter.reset(); }, listenerOptions);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    meter.reset();
    status('Graphics context lost. Open Graphics to return to title.');
  }, listenerOptions);
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    status(batch ? '' : 'Preparing the pasture…');
  }, listenerOptions);
  applyGraphics();
  frameId = requestAnimationFrame(frame);
}
