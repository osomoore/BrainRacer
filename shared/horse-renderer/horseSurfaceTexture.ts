import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';

const size = 256;
let pixels: Uint8Array | undefined;

function fiberValue(x: number, y: number, salt: number): number {
  let n = Math.imul(x + salt, 1_597_334_677) ^ Math.imul(y - salt, 3_812_015_801);
  n = Math.imul(n ^ (n >>> 16), 2_246_822_519);
  return (n & 0xffff) / 0xffff;
}

function field(u: number, v: number, columns: number, rows: number, salt: number): number {
  const x = Math.floor(u * columns), y = Math.floor(v * rows);
  const tx = u * columns - x, ty = v * rows - y;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const x0 = x % columns, x1 = (x + 1) % columns;
  const y0 = y % rows, y1 = (y + 1) % rows;
  const a = fiberValue(x0, y0, salt) * (1 - sx) + fiberValue(x1, y0, salt) * sx;
  const b = fiberValue(x0, y1, salt) * (1 - sx) + fiberValue(x1, y1, salt) * sx;
  return a * (1 - sy) + b * sy;
}

function makePixels(): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (x + y * size) * 4;
    // Grain runs in U. Different aspect ratios give short body hairs, long
    // mane fibers, and softer coarse variation between neighboring tufts.
    data[i] = 255 * (.71 * field(u, v, 34, 91, 11) + .29 * field(u, v, 55, 112, 17));
    data[i + 1] = 255 * (.6 * field(u, v, 13, 24, 23) + .4 * field(u, v, 7, 8, 41));
    data[i + 2] = 255 * (.65 * field(u, v, 9, 85, 51) + .35 * field(u, v, 17, 44, 39));
    data[i + 3] = 255;
  }
  return data;
}

/** A small linear-color texture shared by close-up renders. No riding batch requests it. */
export function makeHorseSurfaceTexture(): DataTexture {
  const texture = new DataTexture(pixels ??= makePixels(), size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
