import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { K, allStuntArtJobs, stuntJob } from './textures';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : /\.ts$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}

describe('stunt art jobs', () => {
  const jobs = allStuntArtJobs();
  it('has unique stunt: keys', () => {
    expect(new Set(jobs.map((j) => j.key)).size).toBe(jobs.length);
    for (const j of jobs) expect(j.key).toMatch(/^stunt:[a-z]+(:[a-z]+)?:[A-Za-z]+$/);
  });
  it('has positive integer sizes and a kind with a drawing or prompt', () => {
    for (const j of jobs) {
      expect(Number.isInteger(j.w) && j.w > 0).toBe(true);
      expect(Number.isInteger(j.h) && j.h > 0).toBe(true);
      expect(['shape', 'prompt', 'tile']).toContain(j.kind);
      expect(j.prompt.length).toBeGreaterThan(10);
      expect(typeof j.draw).toBe('function');
    }
  });
  it('K lists only registered keys', () => {
    const walk = (o: unknown): string[] => typeof o === 'string' ? [o] : Object.values(o as object).flatMap(walk);
    for (const k of walk(K)) expect(stuntJob(k), k).toBeDefined();
  });
  it('every stunt: literal in the art code is registered', () => {
    const root = join(__dirname);
    for (const f of sources(root)) {
      if (f.endsWith('textures.ts')) continue;
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/'(stunt:[A-Za-z:]+)'/g)) expect(stuntJob(m[1]), `${f}: ${m[1]}`).toBeDefined();
    }
  });
});
