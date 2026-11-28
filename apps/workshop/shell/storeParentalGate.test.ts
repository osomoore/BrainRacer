import { describe, expect, it } from 'vitest';
import { isStoreGateAnswer, makeStoreGateQuestion } from './storeParentalGate';

describe('store parental gate', () => {
  it('uses randomized factors from its stronger store-only range', () => {
    const q = makeStoreGateQuestion(() => 0);
    expect(q).toEqual({ a: 8, b: 8, answer: 64 });
    const upper = makeStoreGateQuestion(() => 0.999999);
    expect(upper).toEqual({ a: 19, b: 19, answer: 361 });
  });

  it('accepts only the exact product', () => {
    const q = makeStoreGateQuestion(() => 0);
    expect(isStoreGateAnswer(q, '64')).toBe(true);
    expect(isStoreGateAnswer(q, '63')).toBe(false);
    expect(isStoreGateAnswer(q, '')).toBe(false);
    expect(isStoreGateAnswer(q, '064')).toBe(false);
  });
});
