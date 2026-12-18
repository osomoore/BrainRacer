import manifest from './birthdayArtManifest.json';
import picks from './birthdayArtPicks.json';

type BirthdayArtKind = 'scene' | 'wearable';
type BirthdayArtCandidate = 1 | 2 | 3 | 4;

export function birthdayArtCandidate(
  id: string, kind: BirthdayArtKind, reviews: Readonly<Record<string, { pick?: unknown }>> = picks,
): BirthdayArtCandidate {
  if (!Object.hasOwn(manifest, id)) return 1;
  const vote = reviews[id + ':' + kind]?.pick;
  if (vote === 1 || vote === 2 || vote === 3 || vote === 4) return vote;
  return manifest[id as keyof typeof manifest][kind] as BirthdayArtCandidate;
}

/** A wearable pick applies to both views. Reviews from the local art picker are included in the build. */
export function birthdayArtUrl(
  id: string, kind: BirthdayArtKind, candidate?: BirthdayArtCandidate, view: 'front' | 'side' = 'front',
): string {
  const chosen = candidate ?? birthdayArtCandidate(id, kind);
  const file = id + (kind === 'scene' ? '-scene-' : '-wearable-' + view + '-') + chosen + '.webp';
  return import.meta.env.BASE_URL + 'art/workshop/birthdays/' + file;
}
