import {
  Color, OrthographicCamera, Scene, SRGBColorSpace, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { wildHorseLook } from '../art/horseLooks';
import type { BakedHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import type { ModelId } from '../../../shared/horse-renderer/types';

const WIDTH = 160;
const HEIGHT = 116;

export function makeHorsePortraits(renderer: WebGLRenderer, asset: BakedHorse, model: ModelId) {
  const target = new WebGLRenderTarget(WIDTH, HEIGHT);
  target.texture.colorSpace = SRGBColorSpace;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 15);
  const batch = makeHorseBatch(asset, model, 1, { sharePoseTexture: true, catalog: true });
  scene.add(batch.mesh);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const image = context?.createImageData(WIDTH, HEIGHT);
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  const cache = new Map<number, string>();
  const clear = new Color();
  const viewport = new Vector4();
  const scissor = new Vector4();
  function portrait(number: number, silhouette = false): string | undefined {
    const key = silhouette ? -number - 1 : number;
    const existing = cache.get(key);
    if (existing || !context || !image || renderer.getContext().isContextLost()) return existing;
    const look = wildHorseLook(number);
    const height = asset.height * look.height;
    const halfHeight = Math.max((height + 0.27) * 0.5, look.length * 0.45);
    camera.left = -halfHeight * WIDTH / HEIGHT;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position.set(3.7, 1.04, 0.93);
    camera.lookAt(0, height * 0.52, 0);
    camera.updateProjectionMatrix();

    const previous = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    const scissorTest = renderer.getScissorTest();
    renderer.getClearColor(clear);
    renderer.getViewport(viewport);
    renderer.getScissor(scissor);
    try {
      batch.setInstance(0, 0, 0, 0, look.width, look.height, look.length, 0, look);
      batch.finish(1, false, silhouette);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setViewport(viewport);
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
      renderer.setClearColor(clear, alpha);
    }
    for (let y = 0; y < HEIGHT; y++) {
      const start = (HEIGHT - 1 - y) * WIDTH * 4;
      image.data.set(pixels.subarray(start, start + WIDTH * 4), y * WIDTH * 4);
    }
    if (silhouette) {
      const alphaAt = (x: number, y: number): number =>
        x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? 0 : pixels[((HEIGHT - 1 - y) * WIDTH + x) * 4 + 3];
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
        const inside = Math.min(alphaAt(x - 2, y), alphaAt(x + 2, y), alphaAt(x, y - 2), alphaAt(x, y + 2));
        const index = (y * WIDTH + x) * 4 + 3;
        image.data[index] = Math.max(0, image.data[index] - inside);
      }
    }
    context.putImageData(image, 0, 0);
    const url = canvas.toDataURL();
    cache.set(key, url);
    return url;
  }

  return {
    portrait,
    bytes: batch.bytes + WIDTH * HEIGHT * 8,
    dispose() { target.dispose(); batch.dispose(); cache.clear(); },
  };
}
