import { expect, test, vi } from 'vitest';
import { makeRenderMeter } from './metrics';

test('the meter reports one average across rendered frames and excludes startup', () => {
  const publish = vi.fn();
  const meter = makeRenderMeter(publish);
  const info = {
    render: { triangles: 999, calls: 999, frame: 0, points: 0, lines: 0 },
    memory: { geometries: 9, textures: 1 },
    reset: vi.fn(),
  };
  meter.sample(0, info, 1);
  info.render.triangles = 100;
  info.render.calls = 10;
  meter.sample(0.125, info, 10);
  expect(publish).not.toHaveBeenCalled();
  info.render.triangles = 200;
  info.render.calls = 20;
  meter.sample(0.375, info, 2048);
  expect(info.reset).toHaveBeenCalledTimes(3);
  expect(publish).toHaveBeenCalledExactlyOnceWith({
    fps: 4, frameMs: 250, triangles: 150, calls: 15, geometries: 9, textures: 1, bytes: 2048,
  });
});
