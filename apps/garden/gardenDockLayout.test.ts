import { describe, expect, it } from 'vitest';
import { gardenDockLayout, gardenDockWidth, gardenIntegerFitScale, gardenQuestionLayout, gardenWorldControlsLayout } from './gardenDockLayout';

describe('garden integer art scaling', () => {
  it('uses the largest whole-number scale that fits both slot dimensions', () => {
    expect(gardenIntegerFitScale(64, 64, 250, 220)).toBe(3);
    expect(gardenIntegerFitScale(64, 32, 300, 100)).toBe(3);
    expect(gardenIntegerFitScale(64, 64, 128, 128)).toBe(2);
  });

  it('keeps source art at scale one when the slot is smaller than the art', () => {
    expect(gardenIntegerFitScale(64, 64, 32, 48)).toBe(1);
  });
});

describe('garden world controls layout', () => {
  it('places the menu and clock together at upper-left with height-based sizing', () => {
    const controls = gardenWorldControlsLayout(1920, 1080);
    expect(controls.menu.x).toBeLessThan(controls.advanceDay.x);
    expect(controls.menu.y).toBe(controls.advanceDay.y);
    expect(controls.menu.size).toBe(controls.advanceDay.size);
    expect(controls.menu.x - controls.menu.size / 2).toBeGreaterThanOrEqual(0);
    expect(controls.menu.y - controls.menu.size / 2).toBeGreaterThanOrEqual(0);
    expect(controls.advanceDay.x + controls.advanceDay.size / 2).toBeLessThanOrEqual(1920);
    const shorter = gardenWorldControlsLayout(1920, 720);
    expect(shorter.menu.size).toBeLessThan(controls.menu.size);
  });

  it('keeps dev controls at lower-right within safe insets', () => {
    const controls = gardenWorldControlsLayout(1920, 1080, 20, 40, 30, 60);
    expect(controls.devGrow.x).toBeLessThan(controls.devDecrease.x);
    expect(controls.devGrow.y).toBe(controls.devDecrease.y);
    expect(controls.devDecrease.x + controls.devDecrease.size / 2).toBeLessThanOrEqual(1890);
    expect(controls.devGrow.y + controls.devGrow.size / 2).toBeLessThanOrEqual(1020);
    const tiny = gardenWorldControlsLayout(100, 80);
    for (const point of [tiny.menu,tiny.advanceDay,tiny.devGrow,tiny.devDecrease,...tiny.navigation]) {
      expect(point.size).toBeGreaterThanOrEqual(0);
    }
  });

  it('aligns the large watering can and three smaller controls to the safe edge', () => {
    const controls=gardenWorldControlsLayout(574,390,47,0,0,21);
    const first=controls.navigation[0];
    expect(first.x-first.size/2).toBe(50);
    expect(controls.menu.x-controls.menu.size/2).toBe(50);
    expect(controls.menu.y-controls.menu.size/2).toBe(3);
    expect(controls.navigation).toHaveLength(4);
    expect(first.size).toBe(80);
    for (const point of controls.navigation.slice(1)) {
      expect(point.size).toBe(first.size/2);
      expect(point.y+point.size/2).toBe(first.y+first.size/2);
    }
    expect(first.y+first.size/2).toBe(366);
  });
});

describe('garden dock layout', () => {
  it('reserves no width while closed and clamps its open width to the screen', () => {
    expect(gardenDockWidth(1920, false)).toBe(0);
    expect(gardenDockWidth(1920, true)).toBeGreaterThan(0);
    expect(gardenDockWidth(240, true)).toBe(240);
    expect(gardenDockWidth(1920, true, 30)).toBe(gardenDockWidth(1920, true) + 30);
  });

  it('uses a narrower sidebar in short landscape phone viewports', () => {
    const phone844 = gardenDockLayout(844, 390);
    const phone667 = gardenDockLayout(667, 375);
    const desktop = gardenDockLayout(1920, 1080);
    expect(phone844.dock.w).toBeLessThan(300);
    expect(phone667.dock.w).toBeLessThan(300);
    expect(phone844.artwork.h).toBeGreaterThan(0);
    expect(phone667.artwork.h).toBeGreaterThan(0);
    expect(phone667.actions.replant.size).toBe(48);
    expect(phone667.actions.contextual.x-phone667.actions.contextual.width!/2)
      .toBeGreaterThan(phone667.actions.replant.x+phone667.actions.replant.width!/2);
    expect(desktop.artwork.h).toBeGreaterThan(500);
    expect(desktop.dock.w).toBe(gardenDockLayout(1920, 900).dock.w);
  });

  it('keeps the dock flush right and all panel regions inside the screen', () => {
    const layout = gardenDockLayout(1920, 1080);
    expect(layout.dock.x + layout.dock.w).toBe(1920);
    expect(layout.dock.h).toBe(1080);
    for (const rect of [layout.header, layout.summary, layout.artwork, layout.instruction]) {
      expect(rect.x).toBeGreaterThanOrEqual(layout.dock.x);
      expect(rect.x + rect.w).toBeLessThanOrEqual(1920);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.h).toBeLessThanOrEqual(1080);
    }
    expect(layout.artwork.h).toBeGreaterThan(layout.header.h);
  });

  it('uses stable close and action positions for either panel mode and scales controls by height', () => {
    const zone = gardenDockLayout(1920, 1080);
    const plant = gardenDockLayout(1920, 1080);
    expect(zone.close).toEqual(plant.close);
    expect(zone.actions).toEqual(plant.actions);
    expect(zone.close.x).toBeGreaterThan(zone.dock.x);
    expect(zone.actions.replant.x).toBeLessThan(zone.actions.contextual.x);
    expect(zone.actions.replant.y).toBe(zone.actions.contextual.y);
    expect(zone.actions.replant.x - zone.actions.replant.width! / 2).toBeGreaterThanOrEqual(zone.dock.x);
    expect(zone.actions.contextual.x + zone.actions.contextual.width! / 2).toBeLessThanOrEqual(1920);
    const small = gardenDockLayout(1920, 720);
    expect(small.close.size).toBeLessThan(zone.close.size);
  });

  it('keeps dock controls clear of a landscape display cutout', () => {
    const layout = gardenDockLayout(844, 390, 47);
    expect(layout.dock.x + layout.dock.w).toBe(844);
    expect(layout.close.x + layout.close.size / 2).toBeLessThanOrEqual(797);
    expect(layout.actions.contextual.x + layout.actions.contextual.width! / 2).toBeLessThanOrEqual(797);
  });

  it('does not produce negative content geometry on a tiny viewport', () => {
    const layout = gardenDockLayout(180, 120);
    for (const rect of [layout.header, layout.summary, layout.artwork, layout.instruction]) {
      expect(rect.w).toBeGreaterThanOrEqual(0);
      expect(rect.h).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps the header and footer inside the safe vertical area', () => {
    const layout = gardenDockLayout(1920, 1080, 0, 40, 60);
    expect(layout.header.y).toBeGreaterThanOrEqual(40);
    expect(layout.actions.replant.y + layout.actions.replant.size / 2).toBeLessThanOrEqual(1020);
  });
});

describe('garden question layout', () => {
  it('reserves the dock and places a question above a 2 by 2 answer grid', () => {
    const layout = gardenQuestionLayout(1920, 1080, 420, 120, [60, 80, 100, 90]);
    expect(layout.world).toEqual({ x: 0, y: 0, w: 1500, h: 1080 });
    expect(layout.question.y + layout.question.h).toBeLessThan(layout.answers[0].y);
    expect(layout.answers[0].x).toBe(layout.answers[2].x);
    expect(layout.answers[1].x).toBe(layout.answers[3].x);
    expect(layout.answers[0].y).toBe(layout.answers[1].y);
    expect(layout.answers[2].y).toBe(layout.answers[3].y);
    expect(layout.answers[2].y).toBeGreaterThan(layout.answers[0].y + layout.answers[0].h);
    for (const rect of [layout.question, ...layout.answers]) {
      expect(rect.x).toBeGreaterThanOrEqual(layout.world.x);
      expect(rect.x + rect.w).toBeLessThanOrEqual(layout.world.x + layout.world.w);
      expect(rect.y).toBeGreaterThanOrEqual(layout.world.y);
      expect(rect.y + rect.h).toBeLessThanOrEqual(layout.world.y + layout.world.h);
    }
  });

  it('gives more height to the question or answer rows with more measured text', () => {
    const shortQuestion = gardenQuestionLayout(1200, 800, 360, 40, [120, 120, 40, 40]);
    const longQuestion = gardenQuestionLayout(1200, 800, 360, 240, [40, 40, 40, 40]);
    expect(shortQuestion.question.h).toBeLessThan(shortQuestion.answers[0].h + shortQuestion.answers[2].h);
    expect(shortQuestion.answers[0].h).toBeGreaterThan(shortQuestion.answers[2].h);
    expect(longQuestion.question.h).toBeGreaterThan(longQuestion.answers[0].h + longQuestion.answers[2].h);
  });

  it('honors safe insets and stays nonnegative on a tiny viewport', () => {
    const inset = gardenQuestionLayout(1000, 700, 300, 80, [40, 40, 40, 40], 20, 30, 10, 50);
    expect(inset.world).toEqual({ x: 20, y: 30, w: 670, h: 620 });
    const tiny = gardenQuestionLayout(100, 80, 120, 0, []);
    expect(tiny.world.w).toBe(0);
    expect(tiny.question.w).toBeGreaterThanOrEqual(0);
    expect(tiny.question.h).toBeGreaterThanOrEqual(0);
    for (const rect of tiny.answers) {
      expect(rect.w).toBeGreaterThanOrEqual(0);
      expect(rect.h).toBeGreaterThanOrEqual(0);
    }
  });
});
