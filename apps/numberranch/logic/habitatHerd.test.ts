import { describe, expect, it } from 'vitest';
import { consumeHabitatSlot, habitatHorse, habitatWeight, sanitizeHerdLedger, settleHabitatSlots, type HabitatSlot } from './habitatHerd';

const scrub: HabitatSlot = { id: 'scrub-0', region: 'scrubland', x: 120, y: 340 };
const canyon: HabitatSlot = { id: 'canyon-0', region: 'canyonlands', x: 800, y: 220 };

describe('persistent habitat herds', () => {
  it('keeps all catalog horses possible and lowers encounter weights by tier', () => {
    for (const region of ['scrubland', 'canyonlands'] as const) {
      expect(Array.from({ length: 100 }, (_, i) => habitatWeight(i + 1, region)).every(weight => weight > 0)).toBe(true);
      expect(habitatWeight(1, region)).toBeGreaterThan(habitatWeight(21, region));
      expect(habitatWeight(21, region)).toBeGreaterThan(habitatWeight(41, region));
      expect(habitatWeight(41, region)).toBeGreaterThan(habitatWeight(61, region));
      expect(habitatWeight(61, region)).toBeGreaterThan(habitatWeight(81, region));
    }
    expect(habitatWeight(20, 'scrubland')).toBeGreaterThan(habitatWeight(20, 'canyonlands'));
    expect(habitatWeight(32, 'scrubland')).toBeGreaterThan(habitatWeight(32, 'canyonlands'));
    for (const number of [51, 52, 53, 54]) {
      expect(habitatWeight(number, 'canyonlands')).toBeGreaterThan(habitatWeight(number, 'scrubland'));
      expect(habitatWeight(number, 'canyonlands')).toBeLessThan(habitatWeight(10, 'canyonlands'));
    }
  });

  it('assigns stable identities for a seed, slot, and generation', () => {
    const first = habitatHorse(90210, scrub, 3);
    expect(habitatHorse(90210, scrub, 3)).toBe(first);
    expect(habitatHorse(90210, { ...scrub, x: 121 }, 3)).toBe(habitatHorse(90210, { ...scrub, x: 121 }, 3));
    expect(habitatHorse(90210, scrub, 4)).toBe(habitatHorse(90210, scrub, 4));
  });

  it('favors both riders? progression bands and makes far-above-range starter encounters rare', () => {
    const rolls = (mounts: number[]) => Array.from({ length: 600 }, (_, index) =>
      habitatHorse(523, { ...scrub, id: String(index) }, 0, mounts));
    const starter = rolls([1]);
    expect(starter.filter(number => number <= 11).length).toBeGreaterThan(500);
    expect(starter.filter(number => number > 30).length).toBeLessThan(30);
    const mixed = rolls([1, 40]);
    expect(mixed.filter(number => number <= 11).length).toBeGreaterThan(190);
    expect(mixed.filter(number => number >= 40 && number <= 50).length).toBeGreaterThan(190);
  });

  it('retains vacancy cooldown and only advances generation with active elapsed time', () => {
    const ledger = { elapsed: 12, slots: { [scrub.id]: { generation: 4, readyAt: 0 } } };
    const vacant = consumeHabitatSlot(ledger, scrub.id, 8);
    expect(vacant.slots[scrub.id]).toEqual({ generation: 4, readyAt: 20 });
    expect(settleHabitatSlots(vacant, 7).slots[scrub.id]).toEqual({ generation: 4, readyAt: 20 });
    const ready = settleHabitatSlots(vacant, 8);
    expect(ready.slots[scrub.id]).toEqual({ generation: 5, readyAt: 0 });
    expect(settleHabitatSlots(ready, 100).slots[scrub.id]).toEqual({ generation: 5, readyAt: 0 });
  });

  it('sanitizes saved time and entries against stable defined slots', () => {
    const clean = sanitizeHerdLedger({ elapsed: -3, slots: { [scrub.id]: { generation: 2.5, readyAt: -9 }, stale: { generation: 80, readyAt: 1 } } }, [scrub, canyon]);
    expect(clean).toEqual({ elapsed: 0, slots: { [scrub.id]: { generation: 0, readyAt: 0 }, [canyon.id]: { generation: 0, readyAt: 0 } } });
    const retained = sanitizeHerdLedger({ elapsed: 30, slots: { [scrub.id]: { generation: 2, readyAt: 36 } } }, [scrub]);
    expect(retained.slots[scrub.id]).toEqual({ generation: 2, readyAt: 36 });
  });
});
