/**
 * The shell singleton: shared services every shell scene needs. Populated once by `createShell` (game.ts) before
 * any scene runs, so scenes can import `shell` safely.
 */
import type Phaser from 'phaser';
import type { HandoffPlayer } from '../../../shared/handoff';
import type { DeviceId } from '../../../shared/input/deviceInput';
import type { WorkshopAudio } from '../core/runtime';
import type { AudioMixer } from './audioMixer';
import type { InputRouter } from './inputRouter';
import type { PaneScene } from './PaneScene';
import type { AdminSandboxes } from './sandboxes';
import type { SaveStore } from './store';

export interface Shell {
  game: Phaser.Game;
  store: SaveStore;
  router: InputRouter;
  sandboxes: AdminSandboxes;
  mixer: AudioMixer;
  baseAudio: WorkshopAudio;
  /** Builds the real audio once BootScene has preloaded the files (before that `baseAudio` is silent). */
  initAudio(): void;
  mobile: boolean;
  /** 0 = title / join screen, 1 or 2 = panes running. */
  count: 0 | 1 | 2;
  /** Game frame in which the title was last requested (its events belong to the pane that closed). */
  titleFrame: number;
  panes: PaneScene[];
  adminOpen: boolean;
  adminGatePending: boolean;
  adminGearFocused: boolean;
  adminMode(): boolean;
  setAdminMode(on: boolean): void;
  /** Per-pane hand-off from the World (profile + workshop), consumed by the pane's first screen. */
  resume: readonly (HandoffPlayer | undefined)[];
  /** `resume` skips the profile screen: each pane opens its player's workshop room. */
  startPanes(devices: readonly DeviceId[], resume?: readonly HandoffPlayer[]): void;
  toTitle(fromBoot?: boolean): void;
  /** Opens the grown-up admin (gate = ask the multiplication question first: gear). */
  openAdmin(gate: boolean): Promise<boolean>;
  closeAdmin(): void;
}

export const shell = {} as Shell;
