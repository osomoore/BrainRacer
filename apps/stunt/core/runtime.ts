/**
 * Math Stunt Racer — Phaser-facing contracts (orchestrator-owned). Implementations live in art/ and shell/.
 */
import type Phaser from 'phaser';
import type { DeviceId } from '../../../shared/input/deviceInput';
import type { PlayerProfile } from '../../../shared/profiles';
import type { FeatureId, PanelGeometry, Panel, PathSample, Segment, ThemeId } from './types';

/** Draw order inside a pane's world. */
export const DEPTH = {
  backdrop: 0,
  scenery: 10,
  ground: 20,
  wall: 30,
  car: 40,
  featureFront: 50,
  debris: 60,
  fx: 70,
} as const;

// ------------------------------------------------------------------ panel art (S2)

/** A drawn panel. Owns all its game objects; `destroy` removes them. */
export interface PanelView {
  readonly panel: Panel;
  /** Move the exit opening's floor to a height (animated slide). */
  setOpening(height: number): void;
  /** Redraw the ground for a new geometry (operator/operand panels change the ramp live). */
  setGeometry(geom: PanelGeometry): void;
  /** Ramp label text, e.g. "+4", "? 4", "+ ?", "+ 1?" (big, readable). */
  setRampLabel(text: string): void;
  /** Highlight the thing the player is adjusting (opening or ramp). */
  setFocus(target: 'opening' | 'ramp' | 'none'): void;
  /** Counter-scale ruler/labels so they stay >= 40 px on screen at this camera zoom. */
  setZoom(zoom: number): void;
  /** Exit wall shakes when hit (crash). */
  hitWall(x: number, y: number): void;
  /** Car passes the opening (celebration sparkle). */
  passWall(): void;
  /** World y of the pane's top edge: keeps the lifted end plate fully on screen. Optional. */
  setViewTop?(worldY: number): void;
  /** Result: world positions of the start/end number plates (glyph px = height); blinks them. Optional. */
  labelAnchors?(): { start: { x: number; y: number; px: number }; end: { x: number; y: number; px: number }; op?: { x: number; y: number; px: number } };
  /** Every run sample (landing confetti/dust, speed streaks in the air). Optional. */
  carAt?(sample: PathSample): void;
  /** Only the active panel shows its numbers (gate values, operation arrow); the others fade out. Default: active. Optional. */
  setActive?(active: boolean): void;
  update(dt: number): void;
  destroy(): void;
}

export type BuildPanel = (scene: Phaser.Scene, panel: Panel, geom: PanelGeometry, maxHeight: number) => PanelView;

/** Feature art (S2). One per FeatureId. */
export interface FeatureView {
  /** Car enters / is inside (u = 0..1 through the segment) / leaves: spray, splash, hoop sparkle. */
  carAt(u: number, sample: PathSample): void;
  update(dt: number): void;
  destroy(): void;
}

export type BuildFeature = (scene: Phaser.Scene, seg: Segment, geom: PanelGeometry, seed: number, theme?: ThemeId) => FeatureView;
export type FeatureArtRegistry = Record<FeatureId, BuildFeature>;

/** Backdrop behind a panel (sky, toy-room shelves, hills). */
export type BuildBackdrop = (scene: Phaser.Scene, theme: ThemeId, geom: PanelGeometry, seed: number) => { destroy(): void };

// ------------------------------------------------------------------ car (S3)

export interface StuntCarOptions {
  /** Race Shop model: aspect id -> variant id. Missing aspects use Race Shop defaults. */
  model: Record<string, string>;
  /** Target car height in world px (wheels to roof); the rig is scaled to fit. */
  fitHeight: number;
  /** Depth for the car and its debris. */
  depth?: number;
}

export interface StuntCar {
  /** Root object positioned at the wheel contact point under the car's middle. */
  readonly root: Phaser.GameObjects.Container;
  /** Pose on the path (wheels at x,y, rotated by angle). Spins wheels by distance travelled. */
  pose(sample: PathSample): void;
  /** Place at rest (aim phase). */
  park(x: number, y: number): void;
  /**
   * Break apart at the current pose with the impact velocity (px/s). Pieces bounce on `floorY` (world y), then
   * poof. Resolves when every piece is gone. The car root stays hidden until `reassemble`.
   */
  scatter(vx: number, vy: number, floorY: number): Promise<void>;
  /** Rebuild at x,y with a poof (after scatter). */
  reassemble(x: number, y: number): Promise<void>;
  /** Happy bounce at the finish. */
  celebrate(): void;
  setModel(model: Record<string, string>): void;
  destroy(): void;
}

export type CreateStuntCar = (scene: Phaser.Scene, opts: StuntCarOptions) => StuntCar;

// ------------------------------------------------------------------ shell (S4)

/** One joined player: profile picked on the Profiles screen + the device they joined with. */
export interface StuntSelection { profile: PlayerProfile; device: DeviceId }
