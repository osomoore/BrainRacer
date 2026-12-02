/** Tunables for the JBQ Garden's day-based plant care. */
export const GARDEN = {
  /** Number of distinct other questions required before a question can be retried. */
  cooldownOtherQuestions: 3,
  cooldownMs: 30_000,
  /** Plants may start declining after this many days without care. */
  wiltAfterDays: 3,
  /** Per-day wilt chance before the garden-size modifier. */
  wiltChance: 0.1,
  /** Chance halves after this many cultivated plants, with a floor for large gardens. */
  wiltChanceFloor: 0.004,
  wiltPlantsPerHalving: 48,
  maxWiltsPerDay: 20,
  /** A seed packet is awarded on each second separate-day care of a mature plant. */
  matureWateringsForSeed: 2,
  seedColors: [0xe56a68, 0xf2ba45, 0x63b878, 0x65a9dc, 0xa77bd1] as readonly number[],
  /** Healthy states that count toward region completion. */
  healthyStates: ['seedling', 'young', 'mature'] as readonly string[],
} as const;
