import manifest from './birthdayArtManifest.json';
import picks from './birthdayArtPicks.json';

type BirthdayArtKind = 'scene' | 'wearable';
type BirthdayArtCandidate = 1 | 2 | 3 | 4;
type ArtEntry = {
  scene: number;
  wearable: number;
  wearableEdition?: number;
  wearableCandidates?: number;
  legacyWearable?: number;
};
const art: Readonly<Record<string, ArtEntry>> = manifest;

export function birthdayArtCandidate(
  id: string, kind: BirthdayArtKind, reviews: Readonly<Record<string, { pick?: unknown }>> = picks,
): BirthdayArtCandidate {
  if (!Object.hasOwn(art, id)) return 1;
  const entry = art[id];
  const vote = reviews[id + ':' + kind]?.pick;
  const count = kind === 'wearable' ? entry.wearableCandidates ?? 4 : 4;
  if ((vote === 1 || vote === 2 || vote === 3 || vote === 4) && vote <= count) return vote;
  return entry[kind] as BirthdayArtCandidate;
}

/** A wearable pick applies to both views. Reviews from the local art picker are included in the build. */
export function birthdayArtUrl(
  id: string, kind: BirthdayArtKind, candidate?: BirthdayArtCandidate, view: 'front' | 'side' = 'front',
): string {
  const legacyId = kind === 'wearable' && id.endsWith(':legacy') ? id.slice(0, -7) : undefined;
  const storyId = legacyId ?? id;
  const edition = !legacyId && art[storyId]?.wearableEdition;
  const chosen = candidate ?? (legacyId ? art[legacyId]?.legacyWearable ?? 1 : birthdayArtCandidate(id, kind));
  const suffix = kind === 'scene' ? 'scene' : ['wearable', edition ? 'v' + edition : null, view].filter(Boolean).join('-');
  const file = `${storyId}-${suffix}-${chosen}.webp`;
  return import.meta.env.BASE_URL + 'art/workshop/birthdays/' + file;
}

const stageSets: Readonly<Record<string, string>> = {
  'cinderella:coach': 'cinderella-road',
  'cinderella:journey': 'cinderella-road',
  'cinderella:ball': 'cinderella-ballroom',
  'rapunzel:brambles': 'rapunzel-clearing',
  'rapunzel:window': 'rapunzel-clearing',
  'rapunzel:spell': 'rapunzel-clearing',
  'snow-white:spell': 'snow-white-bedroom',
  'sleeping-beauty:court': 'sleeping-beauty-court',
  'jack:clouds': 'jack-meadow',
  'jack:giant': 'jack-cloud-hall',
  'jack:goose': 'jack-meadow',
  'hansel-gretel:house': 'hansel-gretel-path',
  'hansel-gretel:witch': 'hansel-gretel-interior',
  'hansel-gretel:lock': 'hansel-gretel-interior',
  'mermaid:grotto': 'mermaid-clearing',
  'mermaid:cavern': 'mermaid-cavern',
  'mermaid:shell': 'mermaid-cavern',
  'snow-queen:kai': 'snow-queen-interior',
  'thumbelina:lily': 'thumbelina-pond',
  'thumbelina:safety': 'thumbelina-pond',
};

export function birthdayStageArtUrl(storyId: string, stageId: string): string | undefined {
  const set = stageSets[storyId + ':' + stageId];
  return set ? import.meta.env.BASE_URL + 'art/workshop/birthdays/' + set + '-set.webp' : undefined;
}
