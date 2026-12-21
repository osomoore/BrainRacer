import {
  Color, OrthographicCamera, Scene, SRGBColorSpace, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { wildHorseLook } from '../art/horseLooks';
import type { BakedHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import type { ModelId } from '../../../shared/horse-renderer/types';

export function makeHorsePortraits(renderer: WebGLRenderer, asset: BakedHorse, model: ModelId, detailed = false) {
  const [width, height] = detailed ? [384, 288] : [160, 116];
  const target = new WebGLRenderTarget(width, height);
  target.texture.colorSpace = SRGBColorSpace;
  if (detailed) target.samples = Math.min(2, renderer.capabilities.maxSamples);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 15);
  const batch = makeHorseBatch(asset, model, 1, { sharePoseTexture: true, catalog: true, profile: detailed, profileStance: detailed });
  scene.add(batch.mesh);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context?.createImageData(width, height);
  const pixels = new Uint8Array(width * height * 4);
  const cache = new Map<number, string>();
  const clear = new Color();
  const viewport = new Vector4();
  const scissor = new Vector4();
  function portrait(number: number, silhouette = false): string | undefined {
    const key = silhouette ? -number - 1 : number;
    const existing = cache.get(key);
    if (existing || !context || !image || renderer.getContext().isContextLost()) return existing;
    const look = wildHorseLook(number);
    const horseHeight = asset.height * look.height;
    const scale = detailed ? look.size : 1;
    const halfHeight = detailed
      ? Math.max((horseHeight + .19) * .5, look.length * .48) * scale
      : Math.max((horseHeight + .27) * .5, look.length * .45);
    camera.left = -halfHeight * width / height;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    if (detailed) {
      const center = (horseHeight * .51 + .025) * scale;
      camera.position.set(-4, center + .39, -.86);
      camera.lookAt(0, center, 0);
    } else {
      camera.position.set(3.7, 1.04, .93);
      camera.lookAt(0, horseHeight * .52, 0);
    }
    camera.updateProjectionMatrix();

    const previous = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    const scissorTest = renderer.getScissorTest();
    renderer.getClearColor(clear);
    renderer.getViewport(viewport);
    renderer.getScissor(scissor);
    try {
      batch.setInstance(0, 0, 0, 0, look.width * scale, look.height * scale, look.length * scale, 0, look);
      batch.finish(1, false, silhouette);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setViewport(viewport);
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
      renderer.setClearColor(clear, alpha);
    }
    for (let y = 0; y < height; y++) {
      const start = (height - 1 - y) * width * 4;
      image.data.set(pixels.subarray(start, start + width * 4), y * width * 4);
    }
    if (silhouette) {
      const alphaAt = (x: number, y: number): number =>
        x < 0 || y < 0 || x >= width || y >= height ? 0 : pixels[((height - 1 - y) * width + x) * 4 + 3];
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const inside = Math.min(alphaAt(x - 2, y), alphaAt(x + 2, y), alphaAt(x, y - 2), alphaAt(x, y + 2));
        const index = (y * width + x) * 4 + 3;
        image.data[index] = Math.max(0, image.data[index] - inside);
      }
    }
    context.putImageData(image, 0, 0);
    const url = canvas.toDataURL();
    if (detailed && cache.size >= 24) cache.delete(cache.keys().next().value!);
    cache.set(key, url);
    return url;
  }

  return {
    portrait,
    bytes: batch.bytes + width * height * (8 + target.samples * 8),
    dispose() { target.dispose(); batch.dispose(); cache.clear(); },
  };
}
