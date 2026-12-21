import { OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { loadHorse } from '../../../shared/horse-renderer/horseAssets';
import { makeHorseBatch } from '../../../shared/horse-renderer/horseBatch';
import { wildHorseLook } from '../art/horseLooks';
import { horseCatalog } from './catalog';

/** Offline art export. This module is loaded by the Playwright render script through Vite. */
export async function makeProfileStillRenderer() {
  const width = 768;
  const height = 576;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const halfHeight = 0.72;
  const halfWidth = halfHeight * width / height;
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 10);
  camera.position.set(-4, 1.02, -0.86);
  camera.lookAt(0, 0.63, 0);
  const asset = await loadHorse('quaternius');
  const batch = makeHorseBatch(asset, 'quaternius', 1, { catalog: true, profile: true, profileStance: true });
  scene.add(batch.mesh);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const paint = canvas.getContext('2d', { willReadFrequently: true })!;
  return {
    render(number: number) {
      const look = wildHorseLook(number);
      batch.setInstance(0, 0, 0, 0, look.width * look.size, look.height * look.size, look.length * look.size, 0, look);
      batch.finish(1, false);
      renderer.render(scene, camera);

      paint.clearRect(0, 0, width, height);
      paint.drawImage(renderer.domElement, 0, 0);
      const { data } = paint.getImageData(0, 0, width, height);
      let opaque = 0;
      let cropped = false;
      for (let pixel = 3; pixel < data.length; pixel += 4) {
        if (data[pixel] > 128) {
          opaque++;
          const offset = (pixel - 3) / 4;
          const x = offset % width, y = Math.floor(offset / width);
          cropped ||= x <= 6 || x >= width - 7 || y <= 6 || y >= height - 7;
        }
      }
      if (cropped || opaque < 2500 || opaque > width * height * 0.65) throw new Error(`Invalid transparency or framing for horse ${number}`);
      return canvas.toDataURL('image/png');
    },
    dispose() {
      batch.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export async function renderProfileStills() {
  const profiles = await makeProfileStillRenderer();
  try {
    return horseCatalog.map(({ number }) => ({ number, png: profiles.render(number).split(',')[1] }));
  } finally {
    profiles.dispose();
  }
}
