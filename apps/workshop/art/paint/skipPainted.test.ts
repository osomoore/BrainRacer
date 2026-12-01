import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('skipPaintedArt keeps code shapes for the skipped keys only', async () => {
  vi.resetModules();
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ version: 1, entries: {} }) })));
  const { paintTexture, skipPaintedArt, startPaintedArt } = await import('./painted');
  await startPaintedArt();
  const g = {} as CanvasRenderingContext2D;
  skipPaintedArt((k) => k.startsWith('ws:r:body:'));
  expect(paintTexture('ws:r:body:body.sports:shape.boxy:paint.blue:38:16', g, () => {})).toBe(false);
  skipPaintedArt(null);
});
