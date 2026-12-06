import type { GardenEdition } from './editions';

export const selectorLevelSlots = (edition: GardenEdition) => edition.allowsPointLevels ? edition.pointLevels : [];

export function selectorMoveVertical(focus: number, direction: -1 | 1, leftSlots: number, choiceCount: number, columns: number): number {
  if (focus < leftSlots) return Math.max(0, Math.min(leftSlots - 1, focus + direction));
  const next = focus - leftSlots + direction * columns;
  return next >= 0 && next < choiceCount ? next + leftSlots : focus;
}
