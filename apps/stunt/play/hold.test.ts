import { describe, expect, it } from 'vitest';
import { STUNT_HUD } from '../config';
import { HeldInput, RepeatTimer } from './hold';

describe('hold to repeat', () => {
  it('waits, then repeats, then speeds up', () => {
    const H = STUNT_HUD.hold;
    const r = new RepeatTimer();
    expect(r.tick(H.delay * 0.9)).toBe(0);
    expect(r.tick(H.delay * 0.2)).toBe(1);
    let steps = 0;
    for (let t = 0; t < 1; t += 0.01) steps += r.tick(0.01);
    expect(steps).toBeGreaterThanOrEqual(Math.floor(1 / H.every) - 1);
    let fast = 0;
    for (let t = 0; t < 1; t += 0.01) fast += r.tick(0.01);
    expect(fast).toBeGreaterThan(steps);
    r.reset();
    expect(r.tick(H.delay * 0.5)).toBe(0);
  });

  it('tracks held keys per keyboard layout', () => {
    const listeners = new Map<string, (e: { code: string }) => void>();
    const target = { addEventListener: (k: string, f: (e: { code: string }) => void) => listeners.set(k, f), removeEventListener: () => undefined } as unknown as Window;
    const h = new HeldInput(target);
    listeners.get('keydown')!({ code: 'ArrowUp' });
    expect(h.held({ kind: 'kb', layout: 2 })).toBe('up');
    expect(h.held({ kind: 'kb', layout: 1 })).toBe(null);
    listeners.get('keyup')!({ code: 'ArrowUp' });
    listeners.get('keydown')!({ code: 'KeyS' });
    expect(h.held({ kind: 'kb', layout: 1 })).toBe('down');
    expect(h.held({ kind: 'touch' })).toBe(null);
  });
});
