import './pasture.css';
import { AmbientLight, Color, DirectionalLight, Scene, WebGLRenderer } from 'three';
import { Rng } from '../../../src/core/rng';
import { createDeviceInput, keyAction, sameDevice, type DeviceEvent } from '../../../shared/input/deviceInput';
import { FRAME_STEPS, loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { makeRenderMeter } from '../../../shared/horse-renderer/metrics';
import { CYCLES_PER_SECOND, GAITS, liftForGait } from '../../../shared/horse-renderer/poses';
import type { RenderSettings } from '../../../shared/horse-renderer/settings';
import type { ModelId } from '../../../shared/horse-renderer/types';
import { riderHorseLooks, wildHorseLook } from '../art/horseLooks';
import { HORSE, MATH, MAX_FRAME_SEC, PASTURE_VIEW as VIEW, RIDE, WORLD } from '../config';
import { catalogHorse } from '../catalog/catalog';
import { computeHudScale } from '../hud/hudScale';
import { makePlayerHud } from '../hud/PlayerHud';
import { makeTownPanel } from '../hud/TownPanel';
import { loadAdminSettings } from '../logic/adminSettings';
import { radiusForHorse, type Horse } from '../logic/horse';
import type { Tug } from '../logic/lasso';
import { loadRideTweaks } from '../logic/rideTweaks';
import { GEAR, mountModifiers, type Gear, type GearSlot, type TownAction, type TownProgress } from '../logic/progression';
import { loadTownProgress, updateTownProgress } from '../logic/progressionSave';
import { Ranch, type RanchCommand } from '../logic/ranch';
import { townBarriers, townGroundContains, townHorseSpots, townPlaceAt } from '../logic/townLayout';
import { unproject } from '../logic/view';
import { generateWorld } from '../logic/worldGen';
import type { RideSceneData } from '../shell/types';
import { makeHorsePortraits } from './horsePortraits';
import { HorseLabels } from './HorseLabels';
import { makeCatchPreview } from './CatchPreview';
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
  if (data.players.length > 1) root.classList.add('nr-pasture-coop');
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
    back.className = 'nr-fallback-button';
    back.textContent = 'Return to title';
    back.onclick = () => { root.remove(); onReturn(); };
    field.append(back);
    stage.append(root);
    back.focus();
    return;
  }
  renderer.info.autoReset = false;
  const catchPreview = makeCatchPreview(renderer, field, data.players.length);

  const scene = new Scene();
  scene.background = new Color(0xa0b56c);
  scene.add(new AmbientLight(0xffffff, 1.25));
  const sun = new DirectionalLight(0xffeed1, 2);
  sun.position.set(-12, 18, 8);
  scene.add(sun);
  const savedSettings = loadNextPasture();
  const tweaks = loadRideTweaks();
  const seed = data.seed ?? savedSettings.seed ?? (Date.now() >>> 0);
  const nextPasture = { seed, herdSize: savedSettings.herdSize };
  const terrain = generateWorld(new Rng(seed), WORLD);
  const townCenter = { x: terrain.width / 2, y: terrain.height / 2 };
  const outsideTown = (prop: { x: number; y: number; radius: number }) =>
    !townGroundContains(townCenter, prop, prop.radius + RIDE.radius);
  const world = { ...terrain, rocks: terrain.rocks.filter(outsideTown), cacti: terrain.cacti.filter(outsideTown) };
  const progress = data.players.map(player => loadTownProgress(player.profile.id));
  const townHorses = townHorseSpots(townCenter).map(spot => ({ ...spot, horseNumber: undefined as number | undefined }));
  const parkedPose: Pose = { phase: 0, frame: 0, lift: 0 };
  let shownStable: readonly TownProgress['stable'][] = [];
  const ranch = new Ranch(world, seed, data.players.map((player, index) => ({
    ...player.setup, score: progress[index].score,
  })), loadAdminSettings().corralEquations, nextPasture.herdSize, tweaks, townBarriers(townCenter));
  // Per player: mount, current answer supply, and room for a retired horse on a rope.
  const capacity = nextPasture.herdSize + data.players.length * (3 + MATH.decoyOffsets.length) + townHorses.length;
  const ranchWorld = addRanchWorld(scene, world, ranch.town, data.players.length, capacity);
  const { pasture } = ranchWorld;
  const labels = new HorseLabels(labelCanvas, mobile);
  const view = new PastureCamera();
  data.players.forEach((_, index) => view.camera.layers.enable(index + 1));
  let nextTouch: NonNullable<RanchCommand['touch']> = {};
  const menuInput = createDeviceInput(window, { keyboard: false });
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };
  // The graphics menu is created after the riders (it needs their panes' field), but each
  // player's HUD needs a way to open it immediately — indirect through a mutable callback.
  let openGraphics = () => {};
  const riders = data.players.map((player, index) => {
    const pane = document.createElement('div');
    pane.className = 'nr-view';
    if (index !== touchIndex) panes.append(pane);
    const hud = index === touchIndex
      ? makePlayerHud(sidebar, player, { action: action => {
        if (action !== 'lasso' || !openTown(index)) nextTouch.action = action;
      } }, () => openGraphics(), number => portraits?.portrait(number))
      : makePlayerHud(pane, player, undefined, () => openGraphics());
    const townHost = document.createElement('div');
    townHost.className = 'nr-town-host';
    if (index === 1) townHost.classList.add('nr-town-host-right');
    const entry = document.createElement('button');
    entry.className = 'nr-town-entry';
    entry.type = 'button';
    entry.hidden = true;
    entry.addEventListener('click', () => { openTown(index); });
    if (index !== touchIndex) pane.append(entry);
    root.append(townHost);
    const town = makeTownPanel(townHost, player.profile.name, {
      dispatch: action => changeTownProgress(index, action),
      portrait: (number, silhouette) => portraits?.portrait(number, silhouette),
      preview: gear => showRiderTack(index, gear),
      close: () => closeTown(index),
    });
    return { hud, town, entry, closingTown: false, loopRadius: tweaks.loopRadius, input: new RideInput(player.device), pose: { phase: index / 2, frame: 0, lift: 0 },
      look: riderHorseLooks[index], lastTug: null as Tug | null, releaseProgress: 0 };
  });
  const horsePoses = new WeakMap<Horse, Pose>();
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let portraits: ReturnType<typeof makeHorsePortraits> | undefined;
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
    () => closeRide({ ...data, seed: nextPasture.seed }), tweaks);
  openGraphics = () => menu.toggle();
  const meter = makeRenderMeter(menu.metrics.update);
  const resize = new ResizeObserver(() => { dirtySize = true; });
  resize.observe(field);
  stage.append(root);
  riders.forEach((_, index) => applyTownProgress(index));

  function applyTownProgress(index: number): void {
    const saved = progress[index];
    const rider = riders[index];
    const mount = saved.stable.find(horse => horse.id === saved.mountId);
    const starter = catalogHorse(index + 1);
    rider.look = wildHorseLook(mount?.number ?? starter?.number ?? index + 1);
    ranch.riders[index].score = saved.score;
    const modifiers = mountModifiers(saved, index + 1);
    ranch.setMountModifiers(index, modifiers);
    rider.loopRadius = tweaks.loopRadius * (modifiers.loop ?? 1);
    showRiderTack(index, null);
    const stables = progress.map(item => item.stable);
    if (stables.some((stable, player) => stable !== shownStable[player])) {
      shownStable = stables;
      const recent: number[] = [];
      for (let depth = 1; depth <= townHorses.length; depth++) {
        for (const stable of stables) {
          const horse = stable.at(-depth);
          if (horse && catalogHorse(horse.number)) recent.push(horse.number);
        }
      }
      townHorses.forEach((spot, i) => { spot.horseNumber = recent[i]; });
    }
  }

  function showRiderTack(index: number, preview: Gear | null): void {
    const saved = progress[index];
    const color = (slot: GearSlot): number | undefined => preview?.slot === slot
      ? preview.color
      : GEAR.find(item => item.id === saved.equipped[slot])?.color;
    ranchWorld.setRiderTack(index, {
      saddle: color('saddle'), lasso: color('lasso'), blanket: color('blanket'), hat: color('hat'),
    });
  }

  function changeTownProgress(index: number, action: TownAction): TownProgress {
    const saved = updateTownProgress(data.players[index].profile.id, action);
    progress[index] = saved;
    applyTownProgress(index);
    return saved;
  }

  function openTown(index: number): boolean {
    const rider = riders[index];
    const place = townPlaceAt(ranch.town, ranch.riders[index].state);
    if (rider.town.open || menu.open || !place) return false;
    if (index === touchIndex) nextTouch = {};
    progress[index] = loadTownProgress(data.players[index].profile.id);
    applyTownProgress(index);
    rider.entry.hidden = true;
    rider.hud.setHidden(true);
    rider.town.show(progress[index], place);
    return true;
  }

  function closeTown(index: number): void {
    const { town, entry, hud } = riders[index];
    town.hide();
    riders[index].closingTown = true;
    hud.setHidden(false);
    if (index === touchIndex) hud.focusTownAction();
    else {
      entry.hidden = !townPlaceAt(ranch.town, ranch.riders[index].state);
      if (!entry.hidden) entry.focus({ preventScroll: true });
    }
    showRiderTack(index, null);
  }

  function handleDevice(event: DeviceEvent): void {
    if (!menu.open && event.type === 'action') {
      const index = data.players.findIndex(player => sameDevice(player.device, event.device));
      if (index >= 0) {
        const { town } = riders[index];
        if (town.open) {
          if (event.action === 'menu' || event.action === 'back') closeTown(index);
          else town.handle(event);
          return;
        }
        if (event.action === 'confirm' && openTown(index)) return;
      }
    }
    menu.handle(event);
  }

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
      const next = makeHorseBatch(asset, model, capacity, { catalog: true });
      catchPreview.setModel(asset, model);
      portraits?.dispose();
      portraits = makeHorsePortraits(renderer, asset, model);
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
    // The HUD is DOM over the canvas, so its px are physical px; hold a constant fraction of
    // screen height instead (docs/NUMBER_RANCH.md, HUD decision 20).
    root.style.setProperty('--nr-scale', String(computeHudScale(height)));
    renderer.setSize(Math.max(1, Math.round(width * graphics.resolution)),
      Math.max(1, Math.round(height * graphics.resolution)), false);
    menu.size(canvas.width, canvas.height);
    view.update(ranch.riders.map(rider => rider.state), width / height, 0, { angle: graphics.angle, ...tweaks });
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
    lariatAngle = (lariatAngle + tweaks.spinRad * dt) % (Math.PI * 2);
    let count = 0;
    const selected = ranch.riders.map(rider => ranch.horses.find(horse => horse.id === (rider.tug?.horseId ?? rider.targetId)));
    ranch.riders.forEach(({ state, tug, throwing }, index) => {
      const rider = riders[index];
      const horse = selected[index];
      if (tug && tug !== rider.lastTug && horse) catchPreview.show(index, horse);
      rider.lastTug = tug;
      const pose = rider.pose;
      if (poseStep) advance(pose, Math.hypot(state.vx, state.vy) * Math.sign(state.speed), poseStep);
      const look = rider.look;
      place(count++, state.x, state.y, state.angle, RIDE.radius * look.size, pose, look);
      ranchWorld.syncRider(index, state, horse, !!tug, modelHeight, look.height * look.size, lariatAngle, pose.lift,
        throwing, rider.loopRadius, ranch.riders[index].jumpTime, ranch.riders[index].jumpDuration);
    });
    for (const horse of ranch.horses) {
      let pose = horsePoses.get(horse);
      if (!pose) {
        pose = { phase: (horse.id * 0.618) % 1, frame: 0, lift: 0 };
        horsePoses.set(horse, pose);
      }
      if (poseStep) advance(pose, Math.hypot(horse.vx, horse.vy), poseStep);
      place(count++, horse.x, horse.y, horse.angle, horse.radius, pose, wildHorseLook(horse.number));
    }
    for (const spot of townHorses) {
      const number = spot.horseNumber;
      if (number === undefined) continue;
      place(count++, spot.x, spot.y, spot.angle, radiusForHorse(number, HORSE), parkedPose, wildHorseLook(number));
    }
    batch?.finish(count, false);
    pasture.shadows.visible = graphics.shadows && !!batch;
    pasture.shadows.count = count;
    if (pasture.shadows.visible) pasture.shadows.instanceMatrix.needsUpdate = true;

    view.update(ranch.riders.map(rider => rider.state), labelCanvas.width / labelCanvas.height, dt, { angle: graphics.angle, ...tweaks });
    if (regroup.hidden === view.regroup) regroup.hidden = !view.regroup;
    renderer.setViewport(0, 0, canvas.width, canvas.height);
    renderer.render(scene, view.camera);
    const covered = catchPreview.draw(dt);
    labels.draw(view.camera, ranch.horses, modelHeight, selected, graphics.labels && !!batch, covered);

    riders.forEach(({ hud, entry, town: townPanel }, index) => {
      const rider = ranch.riders[index];
      const horse = selected[index];
      const town = ranch.townDirection(rider, view.viewport);
      const place = townPlaceAt(ranch.town, rider.state);
      const placeName = place === 'corral' ? 'Corral' : place === 'outfitter' ? 'Outfitter' : null;
      const openLabel = placeName && `Open ${placeName}`;
      const hideEntry = townPanel.open || !openLabel;
      if (openLabel && entry.textContent !== openLabel) {
        entry.textContent = openLabel;
        entry.setAttribute('aria-label', `${openLabel} for ${data.players[index].profile.name}`);
      }
      if (entry.hidden !== hideEntry) entry.hidden = hideEntry;
      hud.update(rider, ranch.capacity, town && Math.atan2(town.y, town.x), horse,
        !!horse && !rider.tug && ranch.canLasso(index, horse), riders[index].releaseProgress,
        progress[index].points, openLabel);
    });
  }

  function frame(now: number): void {
    for (const event of menuInput.poll()) {
      handleDevice(event);
      if (disposed) return;
    }
    syncSize();
    const frameSeconds = lastFrame ? (now - lastFrame) / 1000 : 0;
    const dt = Math.min(frameSeconds, MAX_FRAME_SEC);
    lastFrame = now;
    const commands = riders.map((rider, index): RanchCommand => {
      const command = rider.input.read();
      if (!command.lasso && !command.release) rider.closingTown = false;
      const inTown = rider.town.open || rider.closingTown;
      rider.releaseProgress = inTown ? 0 : command.releaseProgress ?? 0;
      return { ...command, inTown, touch: index === touchIndex ? nextTouch : undefined };
    });
    nextTouch = {};
    const paused = menu.open || !batch || contextLost;
    if (paused || wasPaused) ranch.syncHeldInputs(commands);
    else if (dt > 0) {
      const views = riders.map(() => view.viewport);
      const aspect = labelCanvas.width / labelCanvas.height;
      const deposits = ranch.step(commands, views, dt, riders.length > 1
        ? (states, index, displacement) => limitSharedMove(states, index, displacement, aspect, { angle: graphics.angle, zoom: tweaks.zoomAtSpeed })
        : undefined);
      for (const { rider, points, horses } of deposits) {
        changeTownProgress(rider, { type: 'deposit', points, horses });
      }
    }
    wasPaused = paused;
    if (!contextLost) {
      // Keep drawing and animating in the graphics preview while settings own the controls.
      draw(dt);
      meter.sample(frameSeconds, renderer.info, ranchWorld.bytes + (batch?.bytes ?? 0) + catchPreview.bytes + (portraits?.bytes ?? 0));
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
    riders.forEach(({ input, hud, town }) => {
      input.destroy();
      hud.destroy();
      town.destroy();
    });
    portraits?.dispose();
    catchPreview.dispose();
    batch?.dispose();
    ranchWorld.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    root.remove();
    if (restart) startRide(stage, restart, onReturn);
    else onReturn();
  }

  if (mobile) canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || event.button !== 0 || menu.open || !batch || riders[touchIndex].town.open) return;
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
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.code === 'KeyB' ? { layout: 1 as const, action: 'back' as const } : keyAction(event.code);
    const index = data.players.findIndex(({ device }) => device.kind === 'kb'
      && (device.layout === key?.layout || (event.code === 'KeyE' && device.layout === 1)));
    if (index >= 0 && !menu.open) {
      const isOpen = riders[index].town.open;
      if (isOpen && event.code === 'KeyE') {
        event.preventDefault();
        closeTown(index);
        return;
      }
      if (isOpen && key) {
        event.preventDefault();
        handleDevice({ type: 'action', device: { kind: 'kb', layout: key.layout }, action: key.action });
        return;
      }
      if ((event.code === 'KeyE' || key?.action === 'confirm') && openTown(index)) {
        event.preventDefault();
        return;
      }
    }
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
