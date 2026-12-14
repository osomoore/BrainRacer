import Phaser from 'phaser';
import { Q, partImage, type PartSpec } from '../../art/bake';

const candidateKey = (spec: PartSpec) => spec.key + ':review';

interface CandidateIndex {
  jobs: Record<string, { file: string; seeds: number[] }>;
}

/** Load an individual picker column for in-scene review in the local dev server. */
export async function loadReviewArt(scene: Phaser.Scene, specs: readonly PartSpec[], params: URLSearchParams): Promise<void> {
  const slot = Number(params.get('candidate'));
  if (!import.meta.env.DEV || params.get('art') === 'shapes' || !Number.isInteger(slot) || slot < 1 || slot > 4) return;

  const base = './art-candidates/';
  let index: CandidateIndex;
  try {
    const response = await fetch(base + 'index.json', { cache: 'no-store' });
    if (!response.ok) return;
    index = await response.json() as CandidateIndex;
  } catch {
    return;
  }
  if (!scene.scene.isActive() || !index.jobs) return;

  let queued = 0;
  for (const spec of specs) {
    const job = index.jobs[spec.key];
    const seed = job?.seeds[slot - 1];
    if (seed === undefined || scene.textures.exists(candidateKey(spec))) continue;
    scene.load.image(candidateKey(spec), base + job.file + '/' + seed + '.png');
    queued++;
  }
  if (!queued) return;
  await new Promise<void>((resolve) => {
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
    scene.load.start();
  });
}

export function placeReviewArt(scene: Phaser.Scene, spec: PartSpec, x: number, y: number, scale: number): Phaser.GameObjects.Image {
  const key = candidateKey(spec);
  const image = scene.textures.exists(key)
    ? scene.add.image(x, y, key).setOrigin(spec.ox / spec.w, spec.oy / spec.h)
    : partImage(scene, spec, x, y);
  return image.setScale(scale / Q);
}
