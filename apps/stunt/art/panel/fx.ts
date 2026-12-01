/** Small particle helper shared by panel and feature art. Textures come from the registry (white, tinted here). */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import { K } from '../textures';
import { stuntTexture } from '../paint/painted';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type Cfg = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

export type FxKind = 'dust' | 'crumbs' | 'sparkle' | 'snow' | 'drops' | 'mud' | 'confetti' | 'streak' | 'bubble' | 'splash' | 'splat' | 'plume' | 'mudplume';

const TEX: Record<FxKind, string> = {
  dust: K.fx.puff, crumbs: K.fx.crumb, sparkle: K.fx.star, snow: K.fx.flake, drops: K.fx.drop, mud: K.fx.blob, confetti: K.fx.paper, streak: K.fx.streak, splash: K.fx.drop, splat: K.fx.blob, plume: K.fx.drop, mudplume: K.fx.blob, bubble: K.fx.ring,
};
const CONFIG: Record<FxKind, Cfg> = {
  dust: { lifespan: { min: 350, max: 700 }, speed: { min: 40, max: 160 }, angle: { min: 200, max: 340 }, scale: { start: 1.1, end: 2.6 }, alpha: { start: 0.8, end: 0 }, tint: 0xf3e3c3 },
  crumbs: { lifespan: { min: 600, max: 1000 }, speed: { min: 140, max: 380 }, angle: { min: 195, max: 345 }, gravityY: 1100, scale: { start: 0.9, end: 0.5 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint: [0xef4444, 0xf87171, 0xffd43b, 0xffffff] },
  sparkle: { lifespan: { min: 500, max: 900 }, speed: { min: 120, max: 420 }, angle: { min: 0, max: 360 }, scale: { start: 0.9, end: 0 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint: [0xfff176, 0xff6b6b, 0x4dabf7, 0x69db7c, 0xffffff] },
  snow: { lifespan: { min: 500, max: 900 }, speed: { min: 120, max: 380 }, angle: { min: 215, max: 330 }, gravityY: 500, scale: { start: 1.3, end: 0.3 }, alpha: { start: 1, end: 0 }, tint: 0xffffff },
  drops: { lifespan: { min: 550, max: 950 }, speed: { min: 160, max: 420 }, angle: { min: 225, max: 315 }, gravityY: 1200, scale: { start: 1.2, end: 0.5 }, alpha: { start: 1, end: 0.2 }, tint: [0x74c0fc, 0xa5d8ff, 0xffffff] },
  mud: { lifespan: { min: 600, max: 1000 }, speed: { min: 120, max: 360 }, angle: { min: 210, max: 330 }, gravityY: 1100, scale: { start: 1.2, end: 0.6 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0.3 }, tint: [0x7a4a28, 0x5a3720, 0x8d5a34] },
  confetti: { lifespan: { min: 700, max: 1200 }, speed: { min: 100, max: 300 }, angle: { min: 200, max: 340 }, gravityY: 600, scale: { start: 1.3, end: 0.5 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0.2 }, tint: [0xff6b6b, 0x4dabf7, 0xffd43b, 0x51cf66, 0xc77dff] },
  splash: { lifespan: { min: 420, max: 660 }, speed: { min: 280, max: 640 }, angle: { min: 215, max: 325 }, gravityY: 1600, scale: { start: 1.65, end: 0.55 }, alpha: { start: 1, end: 0 }, tint: [0x74c0fc, 0xa5d8ff, 0xffffff] },
  splat: { lifespan: { min: 300, max: 480 }, speed: { min: 140, max: 300 }, angle: { min: 235, max: 305 }, gravityY: 1600, scale: { start: 1.0, end: 0.5 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint: [0x7a4a28, 0x5a3720, 0x8d5a34] },
  plume: { lifespan: { min: 650, max: 950 }, speed: { min: 500, max: 1250 }, angle: { min: 245, max: 295 }, gravityY: 2400, scale: { start: 2.0, end: 0.8 }, alpha: { start: 1, end: 0.25 }, tint: [0x339af0, 0x4dabf7, 0x74c0fc, 0xa5d8ff] },
  mudplume: { lifespan: { min: 650, max: 950 }, speed: { min: 500, max: 1200 }, angle: { min: 245, max: 295 }, gravityY: 2400, scale: { start: 1.8, end: 0.9 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0.3 }, tint: [0x7a4a28, 0x5a3720, 0x8d5a34, 0x3e2412] },
  streak: { lifespan: { min: 220, max: 380 }, speed: 0, angle: 0, scale: { start: 1.2, end: 0.5 }, alpha: { start: 0.75, end: 0 }, tint: 0xffffff },
  bubble: { lifespan: { min: 500, max: 800 }, speed: { min: 20, max: 80 }, angle: { min: 240, max: 300 }, scale: { start: 0.1, end: 0.3 }, alpha: { start: 0.9, end: 0 }, tint: 0xd9a273 },
};

export class Fx {
  private emitters = new Map<FxKind, Emitter>();
  constructor(private scene: Phaser.Scene, private depth: number = DEPTH.fx) {}

  burst(kind: FxKind, x: number, y: number, count: number): void {
    let em = this.emitters.get(kind);
    if (!em) {
      em = this.scene.add.particles(0, 0, stuntTexture(this.scene, TEX[kind]), { ...CONFIG[kind], emitting: false });
      em.setDepth(this.depth);
      this.emitters.set(kind, em);
    }
    em.explode(count, x, y);
  }

  destroy(): void { for (const e of this.emitters.values()) e.destroy(); this.emitters.clear(); }
}
