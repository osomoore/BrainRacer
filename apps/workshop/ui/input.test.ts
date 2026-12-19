import { describe, expect, it } from 'vitest';
import type { PaneInput } from '../core/runtime';
import { promptChip, promptLabel, type ShellPaneInput } from './input';

const pad = (padFamily: ShellPaneInput['padFamily']): PaneInput =>
  ({ poll: () => [], text: () => [], touch: false, prompts: 'pad', device: { kind: 'pad', index: 0 }, padFamily }) as ShellPaneInput;

const keyboard = (layout: 1 | 2): PaneInput =>
  ({ poll: () => [], text: () => [], touch: false, prompts: 'keys', device: { kind: 'kb', layout }, padFamily: 'other' }) as ShellPaneInput;

describe('promptLabel', () => {
  it('names the Xbox letters on an Xbox or unknown pad', () => {
    for (const family of ['xbox', 'other'] as const) {
      expect(promptLabel(pad(family), 'confirm')).toBe('A');
      expect(promptLabel(pad(family), 'back')).toBe('B');
      expect(promptLabel(pad(family), 'menu')).toBe('Start');
    }
  });

  it('swaps A and B on a Switch pad, where confirm is the button printed B', () => {
    expect(promptLabel(pad('nintendo'), 'confirm')).toBe('B');
    expect(promptLabel(pad('nintendo'), 'back')).toBe('A');
    expect(promptLabel(pad('nintendo'), 'menu')).toBe('+');
  });

  it('keeps the keyboard and touch prompts', () => {
    expect(promptLabel(keyboard(1), 'confirm')).toBe('Space');
    expect(promptLabel(keyboard(2), 'back')).toBe('Back');
    expect(promptLabel({ poll: () => [], touch: true, prompts: 'none' }, 'confirm')).toBeNull();
  });
});

describe('promptChip', () => {
  it('colours by the action, not the letter: confirm stays "go" when it is called B', () => {
    expect(promptChip(pad('nintendo'), 'confirm')).toEqual({ label: 'B', tone: 'go' });
    expect(promptChip(pad('nintendo'), 'back')).toEqual({ label: 'A', tone: 'stop' });
    expect(promptChip(pad('xbox'), 'confirm')).toEqual({ label: 'A', tone: 'go' });
    expect(promptChip(keyboard(1), 'confirm')).toEqual({ label: 'Space', tone: 'go' });
  });

  it('has no chip on touch', () => {
    expect(promptChip({ poll: () => [], touch: true, prompts: 'none' }, 'back')).toBeNull();
  });
});
