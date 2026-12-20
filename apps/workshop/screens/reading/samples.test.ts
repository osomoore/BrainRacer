import { describe, expect, it } from 'vitest';
import { readingSamples } from './samples';

describe('reading-level samples', () => {
  it('uses a shared test example before a workshop has been chosen', () => {
    expect(readingSamples()).toEqual({
      1: 'Pick a test.',
      2: 'Pick a test for your build.',
      3: 'Choose a test to see how well your new build works.',
    });
  });

  it('shows Faery examples when Faery is the known workshop', () => {
    expect(readingSamples('faery')).toEqual({
      1: 'Pick your wings.',
      2: 'Pick wings for your faery.',
      3: 'Choose wings that help your faery fly.',
    });
  });

  it('keeps samples matched to another known workshop', () => {
    expect(readingSamples('race')[1]).toBe('Hop in!');
    expect(readingSamples('dino')[1]).toBe('Pick your dino.');
  });
});
