import { describe, expect, it } from 'vitest';
import { nextCyclingQuestion, regionalQuestionOrder } from './questionCycling';

const book = [
  { id: 1, points: 10, region: 'north' },
  { id: 2, points: 10, region: 'east' },
  { id: 3, points: 10, region: 'north' },
  { id: 4, points: 10, region: 'south' },
  { id: 5, points: 20, region: 'east' },
] as const;

describe('garden question cycling', () => {
  it('follows question numbers across regions and wraps to the start', () => {
    const eligible = new Set([1, 2, 3, 4]);
    expect(nextCyclingQuestion(book, eligible, 1)?.id).toBe(2);
    expect(nextCyclingQuestion(book, eligible, 4)?.id).toBe(1);
  });

  it('finishes eligible questions in the current region before crossing to the next one', () => {
    const order = regionalQuestionOrder(book);
    expect(order.map(question => question.id)).toEqual([1, 3, 2, 5, 4]);
    expect(nextCyclingQuestion(order, new Set([2, 3, 4]), 1, 'north')?.id).toBe(3);
    expect(nextCyclingQuestion(order, new Set([1, 2, 4]), 3, 'north')?.id).toBe(1);
    expect(nextCyclingQuestion(order, new Set([2, 4]), 3, 'north')?.id).toBe(2);
  });

  it('starts from the current region and skips a region with no eligible questions', () => {
    const order = regionalQuestionOrder(book);
    expect(nextCyclingQuestion(order, new Set([1, 5, 4]), undefined, 'east')?.id).toBe(5);
    expect(nextCyclingQuestion(order, new Set([1, 4]), undefined, 'east')?.id).toBe(4);
    expect(nextCyclingQuestion(order, new Set([1]), 4, 'south')?.id).toBe(1);
    expect(nextCyclingQuestion(order, new Set(), 4, 'south')).toBeUndefined();
  });
});
