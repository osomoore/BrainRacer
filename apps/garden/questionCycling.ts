import type { GardenQuestion } from './rules';

export type QuestionCycling = 'sequential' | 'regional';

/** The book is in question-number order, which also determines each region's first stop. */
export function regionalQuestionOrder<T extends GardenQuestion>(book: readonly T[]): T[] {
  const regions = new Map<string, T[]>();
  for (const question of book) {
    const region = regions.get(question.region) ?? [];
    region.push(question);
    regions.set(question.region, region);
  }
  return [...regions.values()].flat();
}

export function nextCyclingQuestion<T extends GardenQuestion>(
  order: readonly T[], eligible: ReadonlySet<number>, after?: number, region?: string,
): T | undefined {
  const matches = (question: T) => eligible.has(question.id);
  if (region !== undefined) {
    const inRegion = (question: T) => question.region === region && matches(question);
    const local = order.find(question => inRegion(question) && question.id > (after ?? 0))
      ?? order.find(inRegion);
    if (local) return local;
  }

  const anchor = order.findIndex(question => question.id === after);
  const start = anchor >= 0 ? anchor + 1 : Math.max(0, order.findIndex(question => question.region === region));
  return order.find((question, index) => index >= start && matches(question)) ?? order.find(matches);
}
