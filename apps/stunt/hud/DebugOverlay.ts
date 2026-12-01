import type Phaser from 'phaser';
import { STUNT_DEBUG } from '../config';
import { canvasPixelBytes, debugEnabled, lastDebugError, subscribeDebug } from './debugInfo';

const mb = (bytes: number): string => `${(bytes / 1024 ** 2).toFixed(1)} MB`;

/** Keep the error readable even if the game loop or renderer has stopped. */
export function mountDebugError(): void {
  const box = document.createElement('pre');
  box.setAttribute('role', 'alert');
  Object.assign(box.style, {
    position: 'fixed', top: '4vh', left: '10vw', right: '10vw', zIndex: '100001', margin: '0',
    padding: '0.5em 0.75em', background: '#840d1a', color: '#fff', border: '3px solid #ff8b8b',
    font: `bold clamp(16px, ${STUNT_DEBUG.font / 19.2}vw, 48px)/1.25 system-ui, sans-serif`,
    whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '65vh', overflow: 'auto', pointerEvents: 'none',
  });
  const refresh = (): void => {
    const error = lastDebugError();
    box.hidden = !debugEnabled() || error === undefined;
    box.textContent = debugEnabled() ? error ?? '' : '';
  };
  refresh();
  document.body.append(box);
  subscribeDebug(refresh);
}

export class DebugOverlay {
  private text?: Phaser.GameObjects.Text;
  private nextSample = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly camera: Phaser.Cameras.Scene2D.Camera,
    private readonly hudX: number, private readonly hudY: number) {}

  update(panels: number): void {
    if (!debugEnabled()) { this.destroy(); return; }
    const now = performance.now();
    if (now < this.nextSample) return;
    this.nextSample = now + STUNT_DEBUG.sampleMs;

    const textures = Object.values(this.scene.textures.list) as Phaser.Textures.Texture[];
    const canvases = textures.flatMap((t) => t.source.filter((source) => source.isCanvas));
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const error = lastDebugError()?.split('\n', 1)[0];
    const errorLabel = error === undefined ? 'None' : error.length > 28 ? `${error.slice(0, 27)}…` : error;
    const lines = [
      `${Math.round(this.scene.game.loop.actualFps)} FPS  |  ${textures.length} textures  |  Panels built ${panels}`,
      `Canvas ${mb(canvasPixelBytes(canvases))}${memory ? `  |  Heap ${mb(memory.usedJSHeapSize)}` : ''}`,
      `Last error: ${errorLabel}`,
    ];
    if (!this.text) {
      const inset = STUNT_DEBUG.cornerInset;
      this.text = this.scene.add.text(this.hudX + this.camera.width - inset, this.hudY + this.camera.height - inset, '', {
        fontFamily: 'Arial, sans-serif', fontSize: STUNT_DEBUG.font, color: '#fff', backgroundColor: '#14213d',
        align: 'right', padding: { x: 10, y: 6 },
      }).setOrigin(1, 1).setDepth(100);
      this.text.cameraFilter = ~this.camera.id;
    }
    this.text.setText(lines);
  }

  destroy(): void {
    this.text?.destroy();
    this.text = undefined;
    this.nextSample = 0;
  }
}
