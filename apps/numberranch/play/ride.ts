import './pasture.css';
import { Color, DirectionalLight, Fog, HemisphereLight, Scene, WebGLRenderer } from 'three';
import { createDeviceInput, keyAction, sameDevice, type DeviceEvent } from '../../../shared/input/deviceInput';
import { loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { makeRenderMeter } from '../../../shared/horse-renderer/metrics';
import type { RenderSettings } from '../../../shared/horse-renderer/settings';
import type { ModelId } from '../../../shared/horse-renderer/types';
import { riderHorseLooks, wildHorseLook } from '../art/horseLooks';
import { HORSE, LASSO, MAX_FRAME_SEC, PASTURE_SETTINGS, PASTURE_VIEW as VIEW, RIDE, STARTER_HORSE_NUMBER, WORLD_STREAM } from '../config';
import { catalogHorse } from '../catalog/catalog';
import { computeHudScale } from '../hud/hudScale';
import { makePlayerHud } from '../hud/PlayerHud';
import { makeTownPanel } from '../hud/TownPanel';
import { loadAdminSettings } from '../logic/adminSettings';
import { radiusForHorse, type Horse } from '../logic/horse';
import type { Tug } from '../logic/lasso';
import { loadRideTweaks } from '../logic/rideTweaks';
import { GEAR, hasCaughtNumber, mountModifiers, type Gear, type GearSlot, type TownAction, type TownProgress } from '../logic/progression';
import { loadTownProgress, updateTownProgress } from '../logic/progressionSave';
import { Ranch, type CatchStop, type RanchCommand } from '../logic/ranch';
import { townHorseSpots, townPlaceAt } from '../logic/townLayout';
import { createExpandedTerrain } from '../logic/expandedTerrain';
import { loadWorldProgress, resolveWorldSeed, saveWorldProgress } from '../logic/worldSave';
import type { RideSceneData } from '../shell/types';
import { makeHorsePortraits } from './horsePortraits';
import { HorseLabels } from './HorseLabels';
import { makeCatchPreview } from './CatchPreview';
import { PastureCamera } from './PastureCamera';
import { addRanchWorld } from './RanchWorld';
import { HARD_SHARED_ZOOM_MAX, RIDER_FRAME_RESERVE, USER_ZOOM_MAX, limitSharedMove } from './framing';
import { desktopGraphics, makeGraphicsMenu, phoneGraphics } from './graphics';
import { RideInput } from './input';
import { loadNextPasture } from './pastureSettings';
import { advanceRidePose, type RidePose } from './gait';

type Pose = RidePose;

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
  const regionLabel = document.createElement('div');
  regionLabel.className = 'nr-region-label';
  regionLabel.setAttribute('role', 'status');
  regionLabel.setAttribute('aria-label', 'Current region');
  const regionLabel2 = regionLabel.cloneNode() as HTMLDivElement;
  regionLabel2.classList.add('nr-region-label-right');
  const divider = document.createElement('div');
  divider.className = 'nr-divider';
  const regroup = document.createElement('p');
  regroup.className = 'nr-regroup';
  regroup.textContent = 'Ride closer together';
  regroup.setAttribute('role', 'status');
  regroup.hidden = true;
  field.append(canvas, labelCanvas, panes, regionLabel, regionLabel2, divider, regroup, notice);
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
  const scrubSky = new Color(0xc4c5a1);
  const canyonSky = new Color(0xe4b389);
  const sky = scrubSky.clone();
  scene.background = sky;
  const haze = new Fog(sky, VIEW.cameraDistance + 4, VIEW.cameraDistance + 27);
  scene.fog = haze;
  const fill = new HemisphereLight(0xfff4dc, 0xb4b585, 2.1);
  const sun = new DirectionalLight(0xffe3b2, 1.8);
  sun.position.set(-18, 25, -12);
  scene.add(fill, sun);
  const savedSettings = loadNextPasture(data.players.length);
  const tweaks = loadRideTweaks();
  const host = data.players[0].profile.id;
  const seed = resolveWorldSeed(host, data.seed, savedSettings.seed);
  const nextPasture = { seed, herdSize: savedSettings.herdSize };
  const regionSize = Math.round(WORLD_STREAM.regionSizeRange[0] * Math.sqrt(tweaks.regionAreaPercent / 100));
  const terrain = createExpandedTerrain(seed, () => false, {
    regionSize, riverWidth: tweaks.riverWidth, waterCoverage: tweaks.waterCoverage,
  });
  const worldProgress = loadWorldProgress(host, seed);
  // Old saves carry slot entries from the finite pasture. Region checkpoints
  // keep their original names and the new world uses coordinate-based slot IDs.
  for (const id of Object.keys(worldProgress.herd.slots)) {
    if (!id.startsWith('h:')) delete worldProgress.herd.slots[id];
  }
  const restartTown = terrain.townFor(worldProgress.checkpoint);
  const world = { ...terrain, unbounded: true, spawns: [...restartTown.spawns] };
  const progress = data.players.map(player => loadTownProgress(player.profile.id));
  const stableSpots = townHorseSpots(restartTown).length;
  let recentHorses: number[] = [];
  const parkedPose: Pose = { phase: 0, frame: 0, lift: 0, gait: 0 };
  let shownStable: readonly TownProgress['stable'][] = [];
  const ranch = new Ranch(world, seed, data.players.map((player, index) => ({
    ...player.setup, score: progress[index].score,
    mountNumber: progress[index].stable.find(horse => horse.id === progress[index].mountId)?.number,
  })), loadAdminSettings().corralEquations, nextPasture.herdSize, tweaks, [],
  { terrain, stream: terrain, progress: worldProgress, herdTarget: () => nextPasture.herdSize, onCatch: (index, number) => {
    if (hasCaughtNumber(progress[index], number)) return false;
    progress[index] = updateTownProgress(data.players[index].profile.id, { type: 'recordCatch', number });
    return true;
  } });
  const capacity = PASTURE_SETTINGS.herdRange[1] + data.players.length * 5
    + stableSpots * data.players.length;
  const ranchWorld = addRanchWorld(scene, terrain, data.players.length, capacity);
  const { pasture, landscape } = ranchWorld;
  let lastWorldSave = worldProgress.herd.elapsed;
  function persistWorld(): void {
    saveWorldProgress(host, seed, worldProgress);
    lastWorldSave = worldProgress.herd.elapsed;
  }
  const labels = new HorseLabels(labelCanvas, mobile);
  const view = new PastureCamera();
  const playerViews = data.players.map(() => new PastureCamera());
  const split = () => data.players.length === 2 && tweaks.separateScreens;
  let wasSplit = split();
  const worldDebug = { ranch, terrain, progress: worldProgress, landscape: landscape.group, camera: view.camera,
    get effectiveCameraAngle() { return view.effectiveAngle; },
    get streaming() { return { ...landscape.diagnostics, ...ranch.streamDiagnostics }; } };
  const debugHost = window as Window & { __numberRanchWorld?: typeof worldDebug };
  if (import.meta.env.DEV || import.meta.env.VITE_QA_QUICK_MAPS === '1') debugHost.__numberRanchWorld = worldDebug;
  for (const camera of [view, ...playerViews]) data.players.forEach((_, index) => camera.camera.layers.enable(index + 1));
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
    pane.dataset.player = String(index);
    if (index !== touchIndex) panes.append(pane);
    const hud = index === touchIndex
      ? makePlayerHud(sidebar, player, { action: action => {
        if (action !== 'lasso' || !openTown(index)) nextTouch.action = action;
      } }, () => openGraphics(), number => portraits?.portrait(number), () => toggleTown(index))
      : makePlayerHud(pane, player, undefined, () => openGraphics(), undefined, () => toggleTown(index));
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
      detailPortrait: number => {
        detailedPortraits ??= createDetailedPortraits?.();
        return detailedPortraits?.portrait(number);
      },
      preview: gear => showRiderTack(index, gear),
      close: () => closeTown(index),
      enterCorral: () => bankCompleted(index),
    });
    return { hud, town, entry, closingTown: false, loopRadius: tweaks.loopRadius, input: new RideInput(player.device), pose: { phase: index / 2, frame: 0, lift: 0, gait: 0 },
      look: riderHorseLooks[index], lastTug: null as Tug | null, lastCatch: null as CatchStop | null, releaseProgress: 0 };
  });
  const horsePoses = new WeakMap<Horse, Pose>();
  let batch: ReturnType<typeof makeHorseBatch> | undefined;
  let ghostBatch: ReturnType<typeof makeHorseBatch> | undefined;
  let portraits: ReturnType<typeof makeHorsePortraits> | undefined;
  let detailedPortraits: ReturnType<typeof makeHorsePortraits> | undefined;
  let createDetailedPortraits: (() => ReturnType<typeof makeHorsePortraits>) | undefined;
  let modelHeight = 1;
  let renderOriginX = 0;
  let renderOriginY = 0;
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
    () => closeRide({ ...data, seed: nextPasture.seed }), tweaks, selected => resolveWorldSeed(host, selected), data.players.length);
  openGraphics = () => menu.toggle();
  const meter = makeRenderMeter(metrics => {
    if (!menu.open) return;
    menu.metrics.update(metrics);
    const { activeChunks, queuedChunks, meshCount, physicsChunks, horses, savedSlots } = worldDebug.streaming;
    const { x, y } = ranch.riders[0].state;
    const biome = biomeNameAt(x, y);
    menu.worldStats(`${biome} · ${activeChunks} terrain chunks · ${queuedChunks} queued · ${meshCount} terrain meshes · ${physicsChunks} collision chunks · ${horses} wild horses · ${savedSlots} saved herd slots`);
  });
  const resize = new ResizeObserver(() => { dirtySize = true; });
  resize.observe(field);
  stage.append(root);
  riders.forEach((_, index) => applyTownProgress(index));

  function applyTownProgress(index: number): void {
    const saved = progress[index];
    const rider = riders[index];
    const mount = saved.stable.find(horse => horse.id === saved.mountId);
    const number = mount?.number ?? STARTER_HORSE_NUMBER;
    rider.look = wildHorseLook(number);
    ranch.riders[index].score = saved.score;
    const modifiers = mountModifiers(saved, STARTER_HORSE_NUMBER);
    ranch.setMountModifiers(index, modifiers, number);
    rider.loopRadius = tweaks.loopRadius * (modifiers.loop ?? 1);
    showRiderTack(index, null);
    const stables = progress.map(item => item.stable);
    if (stables.some((stable, player) => stable !== shownStable[player])) {
      shownStable = stables;
      recentHorses = [];
      for (let depth = 1; depth <= stableSpots; depth++) {
        for (const stable of stables) {
          const horse = stable.at(-depth);
          if (horse && catalogHorse(horse.number)) recentHorses.push(horse.number);
        }
      }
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

  function bankCompleted(index: number): TownProgress {
    const deposit = ranch.depositCompleted(index);
    progress[index] = deposit
      ? updateTownProgress(data.players[index].profile.id, { type: 'deposit', points: deposit.points, horses: deposit.horses })
      : loadTownProgress(data.players[index].profile.id);
    applyTownProgress(index);
    return progress[index];
  }

  function toggleTown(index: number): void {
    if (riders[index].town.open) closeTown(index);
    else openTown(index, 'corral');
  }

  function openTown(index: number, section?: 'corral' | 'outfitter'): boolean {
    const rider = riders[index];
    const place = townPlaceAt(ranch.nearestTown(ranch.riders[index].state), ranch.riders[index].state);
    const current = ranch.riders[index];
    if (rider.town.open || menu.open || (!section && !place) || current.catchStop || current.tug || current.throwing) return false;
    if (index === touchIndex) nextTouch = {};
    const selectedPlace = section ?? place!;
    if (selectedPlace === 'corral') bankCompleted(index);
    else progress[index] = loadTownProgress(data.players[index].profile.id);
    applyTownProgress(index);
    rider.entry.hidden = true;
    rider.hud.setHidden(true);
    rider.town.show(progress[index], selectedPlace);
    return true;
  }

  function closeTown(index: number): void {
    const { town, entry, hud } = riders[index];
    town.hide();
    riders[index].closingTown = true;
    hud.setHidden(false);
    if (index === touchIndex) hud.focusTownAction();
    else {
      entry.hidden = !townPlaceAt(ranch.nearestTown(ranch.riders[index].state), ranch.riders[index].state);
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
          if (event.action === 'menu' || event.action === 'back' || event.action === 'topFace') closeTown(index);
          else town.handle(event);
          return;
        }
        if (event.action === 'topFace') { toggleTown(index); return; }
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
      const nextGhost = makeHorseBatch(asset, model, capacity, { sharePoseTexture: true, ghost: true });
      nextGhost.mesh.name = 'Terrain horse ghosts';
      catchPreview.setModel(asset, model);
      portraits?.dispose();
      portraits = makeHorsePortraits(renderer, asset, model);
      detailedPortraits?.dispose();
      detailedPortraits = undefined;
      createDetailedPortraits = () => makeHorsePortraits(renderer, asset, model, true);
      batch?.dispose();
      ghostBatch?.dispose();
      batch = next;
      ghostBatch = nextGhost;
      scene.add(next.mesh);
      scene.add(nextGhost.mesh);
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
    if (!key || key === 'scenery') landscape.setScenery(graphics.scenery);
    if (!key || key === 'shadows') landscape.setShadows(graphics.shadows);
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
    updateCamera(width / height, 0);
  }

  function place(index: number, x: number, y: number, angle: number, radius: number, pose: Pose,
    look: ReturnType<typeof wildHorseLook>, target = batch): void {
    const size = radius * 2 / VIEW.units;
    const heading = Math.PI / 2 - angle;
    const width = size * look.width;
    const length = size * look.length;
    const swimming = terrain.waterAt(x, y) === 'swim';
    const ground = (terrain.heightAt(x, y) - (swimming ? radius * .46 : 0)) / VIEW.units;
    const localX = (x - renderOriginX) / VIEW.units, localY = (y - renderOriginY) / VIEW.units;
    target?.setInstance(index, localX, localY, heading, width, size * look.height, length, pose.frame, look, ground);
    if (target === batch && graphics.shadows) pasture.moveShadow(index, localX, localY,
      heading, swimming ? 0 : width, swimming ? 0 : length, ground);
  }

  function updateCamera(aspect: number, dt: number): void {
    const states = ranch.riders.map(rider => rider.state);
    const update = (camera: PastureCamera, indices: number[], cameraAspect: number) => {
      const own = indices.map(i => states[i]);
      const ground = own.reduce((sum, rider) => sum + terrain.heightAt(rider.x, rider.y), 0) / own.length / VIEW.units;
      const midpoint = own.reduce((sum, rider) => ({ x: sum.x + rider.x / own.length, y: sum.y + rider.y / own.length }), { x: 0, y: 0 });
      camera.update(own, cameraAspect, dt, { angle: graphics.angle, ...tweaks,
        mountGallopSpeeds: indices.map(i => ranch.mountGallopSpeed(i)),
        regionalWeight: terrain.blendAt(midpoint.x, midpoint.y), regionalLiftPercent: tweaks.steepTerrainCameraLiftPercent }, ground);
    };
    // Leave the idle camera alone: a shared camera tracking distant riders would keep a huge zoom.
    if (split()) playerViews.forEach((camera, i) => update(camera, [i], aspect / 2));
    else update(view, states.map((_, i) => i), aspect);
  }

  function pointInView(camera: PastureCamera, x: number, y: number): boolean {
    return Math.abs(x - camera.viewport.center.x) <= camera.viewport.width / camera.viewport.zoom / 2 + 200
      && Math.abs(y - camera.viewport.center.y) <= camera.viewport.height / camera.viewport.zoom / 2 + 450;
  }

  function terrainObscures(camera: PastureCamera, x: number, y: number, radius: number): boolean {
    if (terrain.blendAt(x, y) <= 0) return false;
    const dx = camera.camera.position.x * VIEW.units - x;
    const dy = camera.camera.position.z * VIEW.units - y;
    const reach = Math.hypot(dx, dy);
    const head = terrain.heightAt(x, y) + radius;
    const rise = camera.camera.position.y * VIEW.units - head;
    for (let distance = 45; distance < reach; distance += distance < 800 ? 45 : 90) {
      const t = distance / reach;
      if (terrain.heightAt(x + dx * t, y + dy * t) > head + rise * t) return true;
    }
    return false;
  }

  function biomeNameAt(x: number, y: number): string {
    return terrain.regionAt(x, y) === 'canyonlands' ? 'Canyonlands' : 'Scrubland';
  }

  function draw(dt: number): void {
    updateCamera(labelCanvas.width / labelCanvas.height, dt);
    const cameras = split() ? playerViews : [view];
    const { x, y } = cameras[0].viewport.center;
    const hostPosition = ranch.riders[0].state;
    const biome = biomeNameAt(hostPosition.x, hostPosition.y);
    if (regionLabel.textContent !== biome) regionLabel.textContent = biome;
    const biome2 = split() ? biomeNameAt(ranch.riders[1].state.x, ranch.riders[1].state.y) : '';
    if (regionLabel2.textContent !== biome2) regionLabel2.textContent = biome2;
    root.classList.toggle('nr-split', split());
    renderOriginX = x;
    renderOriginY = y;
    batch?.mesh.position.set(x / VIEW.units, 0, y / VIEW.units);
    ghostBatch?.mesh.position.set(x / VIEW.units, 0, y / VIEW.units);
    pasture.shadows.position.set(x / VIEW.units, 0, y / VIEW.units);
    landscape.update(cameras.map(camera => camera.viewport.center), { budget: tweaks.buildsPerFrame, radius: tweaks.renderRadius, fences: false });
    const visibleTowns = cameras.map(camera => {
      const center = camera.viewport.center;
      const town = terrain.townAt(center.x, center.y);
      return Math.hypot(town.x - center.x, town.y - center.y) < 5300 ? town : undefined;
    }).filter((town): town is NonNullable<typeof town> => !!town)
      .filter((town, i, all) => all.findIndex(other => other.id === town.id) === i);
    ranchWorld.syncTowns(visibleTowns);
    poseElapsed = graphics.animationHz ? poseElapsed + dt : 0;
    const poseStep = Math.floor(poseElapsed * graphics.animationHz) / (graphics.animationHz || 1);
    poseElapsed -= poseStep;
    lariatAngle = (lariatAngle + tweaks.spinRad * dt) % (Math.PI * 2);
    let count = 0;
    const selected = ranch.riders.map(rider => ranch.horses.find(horse => horse.id === (rider.tug?.horseId ?? rider.targetId)));
    ranch.riders.forEach(({ state, tug, throwing, catchStop }, index) => {
      const rider = riders[index];
      const horse = selected[index];
      if (tug && tug !== rider.lastTug && horse) catchPreview.show(index, horse, !hasCaughtNumber(progress[index], horse.number));
      if (catchStop && catchStop !== rider.lastCatch && catchStop.elapsed >= LASSO.catchPullUpSec) {
        catchPreview.showCaught(index, catchStop.horse, { ...catchStop, partnerName: data.players.find((_, i) => i !== index)?.profile.name });
        rider.lastCatch = catchStop;
      } else if (!catchStop) rider.lastCatch = null;
      rider.lastTug = tug;
      const pose = rider.pose;
      if (poseStep) advanceRidePose(pose, state.vx, state.vy, state.angle, VIEW.gaitSpeed, poseStep);
      const look = rider.look;
      place(count++, state.x, state.y, state.angle, RIDE.radius * look.size, pose, look);
      ranchWorld.syncRider(index, state, horse, !!tug, modelHeight, look.height * look.size, lariatAngle, pose.lift,
        throwing, rider.loopRadius, ranch.riders[index].jumpTime, ranch.riders[index].jumpDuration,
        terrain.waterAt(state.x, state.y) === 'swim' ? RIDE.radius * look.size * .46 / VIEW.units : 0);
    });
    const drawHorse = (horse: Horse): void => {
      let pose = horsePoses.get(horse);
      if (!pose) {
        pose = { phase: (horse.id * 0.618) % 1, frame: 0, lift: 0, gait: 0 };
        horsePoses.set(horse, pose);
      }
      if (poseStep) advanceRidePose(pose, horse.vx, horse.vy, horse.angle, VIEW.gaitSpeed, poseStep);
      const look = wildHorseLook(horse.number);
      place(count++, horse.x, horse.y, horse.angle, horse.radius, pose, look);
    };
    for (const horse of ranch.horses) drawHorse(horse);
    for (const { catchStop } of ranch.riders) if (catchStop) drawHorse(catchStop.horse);
    for (const visibleTown of visibleTowns) {
      townHorseSpots(visibleTown).forEach((spot, i) => {
        const number = recentHorses[i];
        if (number !== undefined) {
          place(count++, spot.x, spot.y, spot.angle, radiusForHorse(number, HORSE), parkedPose, wildHorseLook(number));
        }
      });
    }
    batch?.finish(count, false);
    pasture.shadows.visible = graphics.shadows && !!batch;
    pasture.shadows.count = count;
    if (pasture.shadows.visible) pasture.shadows.instanceMatrix.needsUpdate = true;

    const hideRegroup = split() || !view.regroup;
    if (regroup.hidden !== hideRegroup) regroup.hidden = hideRegroup;
    cameras.forEach((camera, index) => {
      let ghostCount = 0;
      const ghost = (x: number, y: number, angle: number, radius: number, pose: Pose, look: ReturnType<typeof wildHorseLook>) => {
        if (ghostBatch && pointInView(camera, x, y) && terrainObscures(camera, x, y, radius))
          place(ghostCount++, x, y, angle, radius, pose, look, ghostBatch);
      };
      ranch.riders.forEach(({ state }, i) => ghost(state.x, state.y, state.angle, RIDE.radius * riders[i].look.size, riders[i].pose, riders[i].look));
      for (const horse of [...ranch.horses, ...ranch.riders.flatMap(r => r.catchStop ? [r.catchStop.horse] : [])]) {
        const pose = horsePoses.get(horse);
        if (pose) ghost(horse.x, horse.y, horse.angle, horse.radius, pose, wildHorseLook(horse.number));
      }
      if (ghostBatch) { ghostBatch.mesh.visible = ghostCount > 0; if (ghostCount) ghostBatch.finish(ghostCount, false); }
      const center = camera.viewport.center;
      sky.copy(scrubSky).lerp(canyonSky, terrain.blendAt(center.x, center.y));
      haze.color.copy(sky);
      const left = split() ? Math.floor(canvas.width / 2) : canvas.width;
      const px = index ? left : 0, width = index ? canvas.width - left : left;
      renderer.setViewport(px, 0, width, canvas.height);
      renderer.setScissor(px, 0, width, canvas.height);
      renderer.setScissorTest(split());
      renderer.render(scene, camera.camera);
      const labelLeft = split() ? Math.floor(labelCanvas.width / 2) : labelCanvas.width;
      const labelX = index ? labelLeft : 0;
      labels.draw(camera.camera, ranch.horses, modelHeight, selected, graphics.labels && !!batch, terrain.heightAt,
        horse => pointInView(camera, horse.x, horse.y), mobile ? horse => ranch.canTarget(touchIndex, horse) : undefined,
        { x: labelX, y: 0, width: index ? labelCanvas.width - labelLeft : labelLeft, height: labelCanvas.height }, index === 0);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, canvas.width, canvas.height);
    renderer.setScissor(0, 0, canvas.width, canvas.height);
    catchPreview.draw(dt);

    riders.forEach(({ hud, entry, town: townPanel }, index) => {
      const rider = ranch.riders[index];
      const horse = selected[index];
      const town = ranch.townDirection(rider, (split() ? playerViews[index] : view).viewport);
      const place = townPlaceAt(ranch.nearestTown(rider.state), rider.state);
      const placeName = rider.catchStop ? null : place === 'corral' ? 'Corral' : place === 'outfitter' ? 'Outfitter' : null;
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
    if (wasSplit && !split()) {
      const a = ranch.riders[0].state, b = ranch.riders[1].state;
      const zoom = Math.max(HARD_SHARED_ZOOM_MAX, Math.min(USER_ZOOM_MAX, tweaks.zoomAtSpeed));
      const spanY = (zoom - 2 * RIDER_FRAME_RESERVE) * VIEW.units;
      const spanX = (zoom * Math.max(.2, labelCanvas.width / labelCanvas.height) - 2 * RIDER_FRAME_RESERVE) * VIEW.units;
      if (Math.abs(a.x - b.x) > spanX || Math.abs(a.y - b.y) > spanY) ranch.regroupRider();
    }
    wasSplit = split();
    const paused = menu.open || !batch || contextLost;
    if (paused || wasPaused) ranch.syncHeldInputs(commands);
    else if (dt > 0) {
      const views = riders.map((_, i) => (split() ? playerViews[i] : view).viewport);
      const aspect = labelCanvas.width / labelCanvas.height;
      const checkpoint = worldProgress.checkpoint;
      const slots = worldProgress.herd.slots;
      const deposits = ranch.step(commands, views, dt, riders.length > 1 && !split()
        ? (states, index, displacement) => limitSharedMove(states, index, displacement, aspect, { angle: view.effectiveAngle, zoom: tweaks.zoomAtSpeed })
        : undefined);
      if (worldProgress.checkpoint !== checkpoint || worldProgress.herd.slots !== slots
        || worldProgress.herd.elapsed - lastWorldSave >= 3) persistWorld();
      for (const { rider, points, horses } of deposits) {
        changeTownProgress(rider, { type: 'deposit', points, horses });
      }
    }
    wasPaused = paused;
    if (!contextLost) {
      // Keep drawing and animating in the graphics preview while settings own the controls.
      draw(dt);
      meter.sample(frameSeconds, renderer.info, ranchWorld.bytes + (batch?.bytes ?? 0) + (ghostBatch?.bytes ?? 0)
        + catchPreview.bytes + (portraits?.bytes ?? 0) + (detailedPortraits?.bytes ?? 0));
    }
    frameId = requestAnimationFrame(frame);
  }

  function leave(): void { closeRide(); }

  function closeRide(restart?: RideSceneData): void {
    if (disposed) return;
    disposed = true;
    persistWorld();
    if (debugHost.__numberRanchWorld === worldDebug) delete debugHost.__numberRanchWorld;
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
    detailedPortraits?.dispose();
    catchPreview.dispose();
    batch?.dispose();
    ghostBatch?.dispose();
    ranchWorld.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    root.remove();
    if (restart) startRide(stage, restart, onReturn);
    else onReturn();
  }

  window.addEventListener('pagehide', persistWorld, listenerOptions);

  if (mobile) canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || event.button !== 0 || menu.open || !batch || riders[touchIndex].town.open) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relativeX = (event.clientX - rect.left) / rect.width;
    if (split() && (relativeX < .5 ? 0 : 1) !== touchIndex) return;
    const relativeY = (event.clientY - rect.top) / rect.height;
    const horse = labels.pick(relativeX * labelCanvas.width, relativeY * labelCanvas.height);
    if (horse) nextTouch = { targetId: horse.id };
    else nextTouch = { destination: landscape.pointAt((split() ? playerViews[touchIndex] : view).camera, split() ? relativeX * 2 - touchIndex : relativeX, relativeY) };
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
      if (key?.action === 'topFace') { event.preventDefault(); toggleTown(index); return; }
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
