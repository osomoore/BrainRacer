import { rainShelter } from '../faery/rainShelter';
import { Q, type PartSpec } from '../bake';
import { hashStr } from '../geom';
import { artFile, HOUSE_STYLE, jobSpecHash, NEGATIVE, PAINT_TUNE, PICKS, type ArtJob } from './jobs';

export function rainShelterJob(specs: Map<string, PartSpec>): ArtJob {
  const { key, w, h } = rainShelter;
  specs.set(key, rainShelter);
  const subject = 'side view of a tiny woodland rain shelter made of four overlapping broad green leaves on two curved brown stems, open doorway between stems, visible leaf veins';
  const defaultSeed = hashStr(key);
  const pick = PICKS[key]?.pick;
  const job: ArtJob = {
    key, file: artFile(key), kind: 'shape', workshop: 'scene', view: 'side', aspect: 'scenery',
    part: 'shelter', subject, prompt: `${HOUSE_STYLE}, ${subject}, water beads on the foliage`,
    negative: `${NEGATIVE}, characters, faces, flowers, solid wall, house, cloth, furniture`,
    defaultSeed, seed: typeof pick === 'number' ? pick : defaultSeed,
    w: Math.ceil(w * Q), h: Math.ceil(h * Q),
    denoise: PAINT_TUNE.denoise, control: PAINT_TUNE.control, sticker: PAINT_TUNE.sticker, specHash: '',
  };
  job.specHash = jobSpecHash(job);
  return job;
}
