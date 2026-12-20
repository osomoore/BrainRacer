/**
 * The world: riding + split-screen rotated cameras + the collision foundation. Stage 1 scope only —
 * no horses, lasso, equations or corral yet (docs/NUMBER_RANCH.md). Up to 2 players share one open
 * grassland world.
 */
import Phaser from 'phaser';
import { CameraRig } from '../../../src/camera/CameraRig';
import { EventBus } from '../../../src/core/events';
import { Rng } from '../../../src/core/rng';
import type { PlayerId } from '../../../src/core/types';
import { createDeviceInput, type DeviceInput } from '../../../shared/input/deviceInput';
import { buildPlaceholderArt, TEX } from '../art/textures';
import { COLLISION, RIDE, WORLD } from '../config';
import { resolveCircleCircle, resolveCircleSegment, SpatialGrid } from '../logic/collision';
import { stepRider, type RiderState } from '../logic/rider';
import type { Circle, MovingCircle } from '../logic/types';
import { generateWorld, type WorldLayout } from '../logic/worldGen';
import { PlayerHud } from '../hud/PlayerHud';
import type { RideSceneData } from '../shell/types';
import { RideInput } from './input';

interface RiderEntity {
  state: RiderState;
  sprite: Phaser.GameObjects.Image;
  lariat: Phaser.GameObjects.Image;
  lariatAngle: number;
  hud?: PlayerHud;
  input: RideInput;
}

/** `CameraRig` reads x/y/velocity/angle live off the rider state every frame via getters. */
function cameraTargetFor(rider: RiderEntity) {
  return {
    get x() { return rider.state.x; },
    get y() { return rider.state.y; },
    get velocity() { return { x: rider.state.vx, y: rider.state.vy }; },
    get angle() { return rider.state.angle; },
  };
}

export class RideScene extends Phaser.Scene {
  private sceneData!: RideSceneData;
  private world!: WorldLayout;
  private obstacleGrid!: SpatialGrid<Circle>;
  private riders: RiderEntity[] = [];
  private rig!: CameraRig;
  private adminInput!: DeviceInput;
  private debugText?: Phaser.GameObjects.Text;
  private debugOn = false;

  constructor() { super('Ride'); }

  init(data: RideSceneData): void { this.sceneData = data; }

  create(): void {
    buildPlaceholderArt(this);
    this.world = generateWorld(new Rng(this.sceneData.seed ?? Date.now() >>> 0), WORLD);
    this.buildWorldVisuals();

    this.riders = this.sceneData.players.map((p, i) => this.buildRider(p, i as PlayerId));

    this.rig = new CameraRig(this, {
      targets: this.riders.map(cameraTargetFor),
      worldBounds: { x: 0, y: 0, w: this.world.width, h: this.world.height },
      bus: new EventBus(),
    });
    this.riders.forEach((rider, i) => {
      rider.hud = new PlayerHud(this, this.rig, i as PlayerId, this.sceneData.players[i].profile.name,
        this.sceneData.players[i].setup.op, this.sceneData.players[i].setup.difficulty);
    });

    this.adminInput = createDeviceInput(window, { keyboard: false });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.adminInput.dispose();
      this.riders.forEach((r) => r.input.destroy());
    });
  }

  private buildWorldVisuals(): void {
    this.add.tileSprite(0, 0, this.world.width, this.world.height, TEX.grassTile).setOrigin(0, 0);
    for (const rock of this.world.rocks) {
      this.add.image(rock.x, rock.y, TEX.rock).setDisplaySize(rock.radius * 2, rock.radius * 2);
    }
    for (const cactus of this.world.cacti) {
      this.add.image(cactus.x, cactus.y, TEX.cactus).setDisplaySize(cactus.radius * 2, cactus.radius * 2);
    }
    for (const cliff of this.world.cliffs) {
      const len = Math.hypot(cliff.bx - cliff.ax, cliff.by - cliff.ay);
      const angle = Math.atan2(cliff.by - cliff.ay, cliff.bx - cliff.ax);
      this.add.image((cliff.ax + cliff.bx) / 2, (cliff.ay + cliff.by) / 2, TEX.cliff)
        .setDisplaySize(len, 56).setRotation(angle);
    }
    this.obstacleGrid = new SpatialGrid<Circle>(COLLISION.gridCell);
    this.obstacleGrid.build([...this.world.rocks, ...this.world.cacti]);
  }

  private buildRider(player: RideSceneData['players'][number], index: PlayerId): RiderEntity {
    const spawn = this.world.spawns[index] ?? this.world.spawns[0];
    const state: RiderState = { x: spawn.x, y: spawn.y, angle: 0, speed: 0, vx: 0, vy: 0 };
    const sprite = this.add.image(spawn.x, spawn.y, TEX.rider((index % 2) as 0 | 1)).setDepth(500);
    const lariat = this.add.image(spawn.x + RIDE.lariatRadius, spawn.y, TEX.lariat).setDepth(501);
    return { state, sprite, lariat, lariatAngle: 0, input: new RideInput(this, player.device) };
  }

  override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    for (const event of this.adminInput.poll()) {
      if (event.type === 'admin') this.toggleDebug();
    }

    for (const rider of this.riders) {
      const move = rider.input.read();
      rider.state = stepRider(rider.state, move, dt, RIDE);
    }
    this.resolveCollisions(dt);

    for (const rider of this.riders) {
      rider.sprite.setPosition(rider.state.x, rider.state.y).setRotation(rider.state.angle);
      rider.lariatAngle += RIDE.lariatSpinRad * dt;
      rider.lariat.setPosition(
        rider.state.x + Math.cos(rider.lariatAngle) * RIDE.lariatRadius,
        rider.state.y + Math.sin(rider.lariatAngle) * RIDE.lariatRadius,
      ).setRotation(rider.lariatAngle);
      rider.hud?.follow(rider.state.x, rider.state.y);
    }

    this.rig.update(dt);
    this.updateDebug();
  }

  /**
   * Rider-vs-rider, rider-vs-obstacle (via the grid broadphase) and rider-vs-cliff resolution.
   *
   * Only POSITION is written back. Cancelling the overlap is what produces sliding, and it is
   * proportional for free: hit a wall square-on and all forward progress is cancelled, graze it at a
   * shallow angle and almost none is. `state.speed` (the commanded speed) is deliberately left alone,
   * so contact never bleeds speed frame-over-frame and the rider accelerates away the moment they
   * steer off the surface. `vx`/`vy` become the realized velocity — what actually happened — which is
   * what the camera rig should follow.
   */
  private resolveCollisions(dt: number): void {
    const before = this.riders.map((r) => ({ x: r.state.x, y: r.state.y }));
    const circles: MovingCircle[] = this.riders.map((r) => (
      { x: r.state.x, y: r.state.y, vx: r.state.vx, vy: r.state.vy, radius: RIDE.radius, mass: RIDE.mass }
    ));

    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) resolveCircleCircle(circles[i], circles[j]);
    }

    for (const circle of circles) {
      const reach = RIDE.radius + WORLD.rockRadius[1] + 8;
      for (const obstacle of this.obstacleGrid.queryRadius(circle.x, circle.y, reach)) {
        const obstacleCircle: MovingCircle = { x: obstacle.x, y: obstacle.y, radius: obstacle.radius, vx: 0, vy: 0, mass: WORLD.obstacleMass };
        resolveCircleCircle(circle, obstacleCircle);
      }
      for (const cliff of this.world.cliffs) resolveCircleSegment(circle, cliff);
    }

    this.riders.forEach((rider, i) => {
      rider.state.x = circles[i].x;
      rider.state.y = circles[i].y;
      rider.state.vx = dt > 0 ? (circles[i].x - before[i].x) / dt : 0;
      rider.state.vy = dt > 0 ? (circles[i].y - before[i].y) / dt : 0;
    });
  }

  private toggleDebug(): void {
    this.debugOn = !this.debugOn;
    if (!this.debugOn) { this.debugText?.destroy(); this.debugText = undefined; }
  }

  private updateDebug(): void {
    if (!this.debugOn) return;
    const lines = [
      `${Math.round(this.game.loop.actualFps)} FPS`,
      ...this.riders.map((r, i) => `P${i + 1}: (${r.state.x.toFixed(0)}, ${r.state.y.toFixed(0)}) speed ${Math.hypot(r.state.vx, r.state.vy).toFixed(0)}`),
    ];
    if (!this.debugText) {
      this.debugText = this.add.text(16, 16, '', {
        fontFamily: 'monospace', fontSize: 28, color: '#fff', backgroundColor: '#14213d', padding: { x: 10, y: 6 },
      }).setScrollFactor(0).setDepth(2000);
    }
    this.debugText.setText(lines);
  }
}
