/**
 * Birthday Test illustration candidates. The manifest defaults are the art choices used by Workshop until an
 * administrator picks a different candidate in `workshop.html?dev=FaeryBirthdayArtPicker`.
 *
 * Images live under `public/art/workshop/birthdays/` and are addressed through Vite's BASE_URL so the same URLs
 * work on a local server and when the site is deployed below a repository path.
 */
export const BIRTHDAY_ART_MANIFEST = {
  cinderella: { name: 'Cinderella', scene: 2, wearable: 1 },
  rapunzel: { name: 'Rapunzel', scene: 3, wearable: 3 },
  'snow-white': { name: 'Snow White', scene: 1, wearable: 1 },
  'sleeping-beauty': { name: 'Sleeping Beauty', scene: 4, wearable: 1 },
  jack: { name: 'Jack and the Beanstalk', scene: 2, wearable: 4 },
  'hansel-gretel': { name: 'Hansel and Gretel', scene: 1, wearable: 2 },
  mermaid: { name: 'The Little Mermaid', scene: 3, wearable: 1 },
  'snow-queen': { name: 'The Snow Queen', scene: 2, wearable: 4 },
  'beauty-beast': { name: 'Beauty and the Beast', scene: 3, wearable: 3 },
  thumbelina: { name: 'Thumbelina', scene: 3, wearable: 4 },
} as const;

export type BirthdayArtStoryId = keyof typeof BIRTHDAY_ART_MANIFEST;
export type BirthdayArtKind = 'scene' | 'wearable';
export type BirthdayWearableView = 'front' | 'side';
export type BirthdayArtCandidate = 1 | 2 | 3 | 4;
export type BirthdayArtSelection = Partial<Record<BirthdayArtStoryId, Partial<Record<BirthdayArtKind, BirthdayArtCandidate>>>>;

export const BIRTHDAY_ART_STORAGE_KEY = 'workshop.faeryBirthdayArt.v1';
export const BIRTHDAY_ART_CANDIDATES: readonly BirthdayArtCandidate[] = [1, 2, 3, 4];
const ART_BASE = `${import.meta.env.BASE_URL}art/workshop/birthdays/`;

function isCandidate(value: unknown): value is BirthdayArtCandidate {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function readSelection(): BirthdayArtSelection {
  try {
    const value: unknown = JSON.parse(globalThis.localStorage?.getItem(BIRTHDAY_ART_STORAGE_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return {};
    const clean: BirthdayArtSelection = {};
    for (const id of Object.keys(BIRTHDAY_ART_MANIFEST) as BirthdayArtStoryId[]) {
      const row = (value as Record<string, unknown>)[id];
      if (!row || typeof row !== 'object') continue;
      const picked = row as Record<string, unknown>;
      const scene = isCandidate(picked.scene) ? picked.scene : undefined;
      const wearable = isCandidate(picked.wearable) ? picked.wearable : undefined;
      if (scene !== undefined || wearable !== undefined) clean[id] = { ...(scene ? { scene } : {}), ...(wearable ? { wearable } : {}) };
    }
    return clean;
  } catch {
    return {};
  }
}

/** Read the global, same-origin art picks. Missing entries use the defaults below. */
export function getBirthdayArtSelection(): BirthdayArtSelection {
  return readSelection();
}

/** Persist one story's scene or wearable candidate; the four paired wearable views share one candidate number. */
export function setBirthdayArtSelection(id: BirthdayArtStoryId, kind: BirthdayArtKind, candidate: BirthdayArtCandidate): void {
  const selection = readSelection();
  selection[id] = { ...selection[id], [kind]: candidate };
  try { globalThis.localStorage?.setItem(BIRTHDAY_ART_STORAGE_KEY, JSON.stringify(selection)); } catch { /* storage may be disabled */ }
}

/** Restore the manifest default(s) for a story without changing any other story's selections. */
export function resetBirthdayArtSelection(id: BirthdayArtStoryId): void {
  const selection = readSelection();
  delete selection[id];
  try { globalThis.localStorage?.setItem(BIRTHDAY_ART_STORAGE_KEY, JSON.stringify(selection)); } catch { /* storage may be disabled */ }
}

export function birthdayArtCandidate(id: string, kind: BirthdayArtKind): BirthdayArtCandidate {
  const storyId = id as BirthdayArtStoryId;
  const saved = Object.hasOwn(BIRTHDAY_ART_MANIFEST, id) ? readSelection()[storyId]?.[kind] : undefined;
  const fallback = Object.hasOwn(BIRTHDAY_ART_MANIFEST, id) ? BIRTHDAY_ART_MANIFEST[storyId][kind] : 1;
  return saved ?? fallback;
}

/** Resolve a scene illustration or a wearable front/side view. Omit candidate to use the saved choice or manifest default. */
export function birthdayArtUrl(
  id: string,
  kind: BirthdayArtKind,
  candidate?: BirthdayArtCandidate,
  view: BirthdayWearableView = 'front',
): string {
  const chosen = candidate ?? birthdayArtCandidate(id, kind);
  const file = kind === 'scene'
    ? `${id}-scene-${chosen}.webp`
    : `${id}-wearable-${view}-${chosen}.webp`;
  return `${ART_BASE}${file}`;
}

/** Four alternatives for the picker, or the currently selected front/side wearable image. */
export function birthdayArtCandidates(id: string, kind: BirthdayArtKind, view: BirthdayWearableView = 'front') {
  const selected = birthdayArtCandidate(id, kind);
  const fallback = Object.hasOwn(BIRTHDAY_ART_MANIFEST, id) ? BIRTHDAY_ART_MANIFEST[id as BirthdayArtStoryId][kind] : 1;
  return BIRTHDAY_ART_CANDIDATES.map((candidate) => ({
    candidate,
    url: birthdayArtUrl(id, kind, candidate, view),
    isDefault: fallback === candidate,
    selected: selected === candidate,
  }));
}
