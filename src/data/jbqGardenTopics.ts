/** Stable Garden regions follow the source's 10-point topical sequence.
 * Higher-point questions are assigned to these same subject regions. */
export const JBQ_GARDEN_TOPICS: Record<string, string> = {
  bible_overview: 'The Bible',
  beginnings: 'Creation and the Early World',
  patriarchs: 'The Patriarchs',
  exodus: 'Moses and the Exodus',
  wilderness: 'The Law and the Wilderness',
  conquest: 'Joshua and the Promised Land',
  judges_kings: 'Judges and the Kings',
  divided_kingdom: 'The Divided Kingdom',
  exile: 'Exile and the Prophets',
  messiah_birth: 'The Messiah and His Birth',
  jesus_ministry: 'Jesus’ Ministry',
  cross_resurrection: 'The Cross, Resurrection and Return',
  early_church: 'The Early Church',
  christian_foundations: 'Christian Beliefs and Living',
};

/** Inclusive ID ranges follow topical blocks; every key is established by the
 * 10-point questions. The higher tiers map into this same region set. */
export const JBQ_GARDEN_TOPIC_RANGES: ReadonlyArray<readonly [number, number, string]> = [
  [1, 24, 'bible_overview'], [25, 39, 'beginnings'], [40, 68, 'patriarchs'],
  [69, 84, 'exodus'], [85, 108, 'wilderness'], [109, 120, 'conquest'],
  [121, 144, 'judges_kings'], [145, 156, 'divided_kingdom'], [157, 168, 'exile'],
  [169, 180, 'messiah_birth'], [181, 216, 'jesus_ministry'], [217, 228, 'cross_resurrection'],
  [229, 252, 'early_church'], [253, 288, 'christian_foundations'],

  // 20-point tier: Bible, doctrine, Jesus, creation, Christian life, Spirit,
  // church, healing, then the return and eternal future.
  [289, 305, 'bible_overview'], [306, 312, 'christian_foundations'],
  [313, 342, 'jesus_ministry'], [343, 347, 'beginnings'], [348, 348, 'wilderness'],
  [349, 396, 'christian_foundations'], [397, 440, 'early_church'],
  [441, 445, 'jesus_ministry'], [446, 480, 'cross_resurrection'],

  // 30-point tier: review questions are routed by subject, including the
  // individual mixed-review items at the end.
  [481, 484, 'christian_foundations'], [485, 498, 'bible_overview'],
  [499, 547, 'christian_foundations'], [548, 564, 'early_church'],
  [565, 571, 'cross_resurrection'], [572, 572, 'patriarchs'],
  [573, 574, 'wilderness'], [575, 575, 'early_church'], [576, 576, 'christian_foundations'],
];

export function jbqGardenRegion(id: number): string {
  const range = JBQ_GARDEN_TOPIC_RANGES.find(([start, end]) => id >= start && id <= end);
  if (!range) throw new Error(`No JBQ Garden topic for question ${id}`);
  return range[2];
}
