import { describe, expect, it } from 'vitest';
import { clampScroll, dragDistance, scrollIntoViewOffset } from './ui/ScrollList';

describe('garden scroll list logic', () => {
  it('clamps offsets to the scrollable content range', () => {
    expect(clampScroll(-10, 500, 200)).toBe(0);
    expect(clampScroll(90, 500, 200)).toBe(90);
    expect(clampScroll(900, 500, 200)).toBe(300);
    expect(clampScroll(20, 100, 200)).toBe(0);
  });

  it('scrolls only enough to reveal an item above or below the viewport', () => {
    expect(scrollIntoViewOffset(100, 120, 30, 200, 500)).toBe(100);
    expect(scrollIntoViewOffset(100, 60, 30, 200, 500)).toBe(60);
    expect(scrollIntoViewOffset(100, 280, 50, 200, 500)).toBe(130);
  });

  it('clamps an item near the end to the maximum scroll offset', () => {
    expect(scrollIntoViewOffset(250, 490, 30, 200, 500)).toBe(300);
  });

  it('does not begin dragging until the pointer passes the 8px tap threshold', () => {
    expect(dragDistance(100, 107)).toBeUndefined();
    expect(dragDistance(100, 108)).toBe(8);
    expect(dragDistance(100, 90)).toBe(-10);
  });
});
