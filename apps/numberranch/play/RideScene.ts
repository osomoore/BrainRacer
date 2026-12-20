/** Phaser adapter for the Number Ranch simulation and the existing track-up camera rig. */
import Phaser from 'phaser';
import { CameraRig } from '../../../src/camera/CameraRig';
import { EventBus } from '../../../src/core/events';
import { Rng } from '../../../src/core/rng';
import type { PlayerId } from '../../../src/core/types';
import { createDeviceInput, type DeviceInput } from '../../../shared/input/deviceInput';
import { buildPlaceholderArt, TEX } from '../art/textures';
import { MAX_FRAME_SEC, NUMBERRANCH, RIDE, TOWN, WORLD } from '../config';
import { PlayerHud } from '../hud/PlayerHud';
import { loadAdminSettings } from '../logic/adminSettings';
import { bankedPoints } from '../logic/equation';
import { Ranch, type RanchRider } from '../logic/ranch';
import { loadRanchScore, saveTownDeposit } from '../logic/save';
import { unproject, type Viewport } from '../logic/view';
import { generateWorld, type WorldLayout } from '../logic/worldGen';
import { AdminPanel } from '../shell/AdminPanel';
import type { RideSceneData } from '../shell/types';
import { HerdView } from './HerdView';
import { RideInput } from './input';

interface RiderView {
  sprite: Phaser.GameObjects.Image;
  lariat: Phaser.GameObjects.Image;
  lariatAngle: number;
  hud: PlayerHud;
  input: RideInput;
}

function cameraTargetFor(rider: RanchRider) {
  return {
    get x() { return rider.state.x; },
    get y() { return rider.state.y; },
    get velocity() { return { x: rider.state.vx, y: rider.state.vy }; },
    get angle() { return rider.state.angle; },
  };
}

export class RideScene extends Phaser.Scene {
  private sceneData!: RideSceneData;
  private ranch!: Ranch;
  private riders: RiderView[] = [];
  private rig!: CameraRig;
  private herdView!: HerdView;
  private adminInput!: DeviceInput;
  private admin!: AdminPanel;

  constructor() { super('Ride'); }

  init(data: RideSceneData): void { this.sceneData = data; }

  create(): void {
    buildPlaceholderArt(this);
    const seed = this.sceneData.seed ?? Date.now() >>> 0;
    const world = generateWorld(new Rng(seed), WORLD);
    this.ranch = new Ranch(world, seed, this.sceneData.players.map((player) => ({
      ...player.setup,
      score: loadRanchScore(player.profile.id),
      autoTarget: player.device.kind !== 'touch',
    })), loadAdminSettings().corralEquations);
    this.buildWorldVisuals(world);
    this.rig = new CameraRig(this, {
      targets: this.ranch.riders.map(cameraTargetFor),
      worldBounds: { x: 0, y: 0, w: world.width, h: world.height },
      bus: new EventBus(),
    });

    const worldCameras = [...this.cameras.cameras];
    const screen = this.cameras.add(0, 0, NUMBERRANCH.width, NUMBERRANCH.height, false, 'controls');
    screen.ignore(this.children.list);
    const showOnScreen = (objects: Phaser.GameObjects.GameObject[]) => {
      for (const camera of worldCameras) camera.ignore(objects);
    };
    this.riders = this.sceneData.players.map((player, i) => {
      const { x, y } = this.ranch.riders[i].state;
      const sprite = this.add.image(x, y, TEX.rider((i % 2) as 0 | 1)).setDepth(500);
      const lariat = this.add.image(x, y, TEX.lariat).setDepth(501);
      screen.ignore([sprite, lariat]);
      return {
        sprite, lariat, lariatAngle: 0,
        hud: new PlayerHud(this, this.rig, i as PlayerId, player.profile.name, player.setup.op, player.setup.difficulty, screen),
        input: new RideInput(this, player.device, showOnScreen),
      };
    });
    this.herdView = new HerdView(this, this.rig, screen);
    this.adminInput = createDeviceInput(window);
    this.admin = new AdminPanel(this, () => { this.ranch.capacity = loadAdminSettings().corralEquations; }, showOnScreen);
    this.renderRanch(0);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.adminInput.dispose();
      this.admin.destroy();
      this.herdView.destroy();
      this.riders.forEach((rider) => rider.input.destroy());
    });
  }

  private buildWorldVisuals(world: WorldLayout): void {
    this.add.tileSprite(0, 0, world.width, world.height, TEX.grassTile).setOrigin(0, 0);
    for (const rock of world.rocks) {
      this.add.image(rock.x, rock.y, TEX.rock).setDisplaySize(rock.radius * 2, rock.radius * 2);
    }
    for (const cactus of world.cacti) {
      this.add.image(cactus.x, cactus.y, TEX.cactus).setDisplaySize(cactus.radius * 2, cactus.radius * 2);
    }
    for (const cliff of world.cliffs) {
      const len = Math.hypot(cliff.bx - cliff.ax, cliff.by - cliff.ay);
      const angle = Math.atan2(cliff.by - cliff.ay, cliff.bx - cliff.ax);
      this.add.image((cliff.ax + cliff.bx) / 2, (cliff.ay + cliff.by) / 2, TEX.cliff)
        .setDisplaySize(len, 56).setRotation(angle);
    }
    const { x, y } = this.ranch.town;
    this.add.circle(x, y, TOWN.radius, 0xf5cc83, 0.68).setStrokeStyle(8, 0x6e3c22);
    this.add.rectangle(x, y, 108, 88, 0x9d582e).setStrokeStyle(8, 0x5b311d);
    this.add.rectangle(x, y, 84, 64, 0xe7ae65).setStrokeStyle(4, 0x5b311d);
  }

  override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, MAX_FRAME_SEC);
    let adminFrame = this.admin.isOpen;
    for (const event of this.adminInput.poll()) {
      if (this.admin.isOpen) this.admin.handle(event);
      else if (event.type === 'admin') { this.admin.open(); adminFrame = true; }
    }
    const panes = this.rig.layout().playerViews;
    const views = panes.map((_, i) => this.viewport(i));
    const commands = this.riders.map(({ input }, i) => input.read((screen) =>
      unproject(views[i], { x: screen.x - panes[i].x, y: screen.y - panes[i].y })));
    if (adminFrame) {
      this.ranch.syncHeldInputs(commands);
      return;
    }

    const deposits = this.ranch.step(commands, views, dt);
    for (const { rider, points } of deposits) saveTownDeposit(this.sceneData.players[rider].profile.id, points);
    this.rig.update(dt);
    this.renderRanch(dt);
  }

  private viewport(index: number): Viewport {
    const player = index as PlayerId;
    const pane = this.rig.layout().playerViews[index];
    const world = this.rig.worldView(player);
    return {
      center: { x: world.x + world.w / 2, y: world.y + world.h / 2 },
      rotation: this.rig.viewRotation(player), zoom: this.rig.camZoom(index), width: pane.w, height: pane.h,
    };
  }

  private renderRanch(dt: number): void {
    this.riders.forEach((view, i) => {
      const rider = this.ranch.riders[i];
      const { x, y, angle } = rider.state;
      view.sprite.setPosition(x, y).setRotation(angle);
      view.lariatAngle += RIDE.lariatSpinRad * dt;
      view.lariat.setPosition(
        x + Math.cos(view.lariatAngle) * RIDE.lariatRadius,
        y + Math.sin(view.lariatAngle) * RIDE.lariatRadius,
      ).setRotation(view.lariatAngle).setVisible(rider.tug === null);
      const viewport = this.viewport(i);
      const town = this.ranch.townDirection(rider, viewport);
      view.hud.render({
        view: viewport, equation: rider.equation, capacity: this.ranch.capacity,
        tripPoints: bankedPoints(rider.equation), score: rider.score,
        tug: rider.tug?.progress ?? null, townDirection: town ? Math.atan2(town.y, town.x) : null,
        award: rider.award,
      });
    });
    this.herdView.sync(this.ranch.horses, this.ranch.riders);
  }
}
