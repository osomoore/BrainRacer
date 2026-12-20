import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { makeFieldModel } from './fieldModels';

test.each([[false, 168], [true, 300]] as const)('field model %s has %i nondegenerate triangles', (detailed, triangles) => {
  const { geometry, pivots, parents } = makeFieldModel(detailed);
  const { position, part } = geometry.attributes;
  expect(position.count).toBe(triangles * 3);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let vertex = 0; vertex < position.count; vertex += 3) {
    a.fromBufferAttribute(position, vertex);
    b.fromBufferAttribute(position, vertex + 1).sub(a);
    c.fromBufferAttribute(position, vertex + 2).sub(a);
    expect(b.cross(c).lengthSq()).toBeGreaterThan(1e-12);
    const bone = part.getX(vertex);
    expect(bone).toBeLessThan(pivots.length);
    expect(part.getX(vertex + 1)).toBe(bone);
    expect(part.getX(vertex + 2)).toBe(bone);
  }
  expect(parents.every((parent, index) => parent < index)).toBe(true);
  geometry.computeBoundingBox();
  expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 5);
  expect(geometry.boundingBox!.getSize(a).z).toBeCloseTo(1, 5);
});
