/** Staleness guard for painted World art. Empty or partial manifests are valid while art is being produced. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { worldArtJobs } from '../../apps/world/art/jobs';
import type { PaintedManifest } from '../../apps/workshop/art/paint/painted';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'public', 'art', 'world');
const mpath = join(dir, 'manifest.json');
const manifest: PaintedManifest = existsSync(mpath) ? JSON.parse(readFileSync(mpath, 'utf8')) : { version: 1, entries: {} };
const jobList = worldArtJobs();
const jobs = new Map(jobList.map((j) => [j.key, j]));

describe('World painted art manifest', () => {
  it('has unique jobs and the shared top-down prompt constraints', () => {
    expect(jobs.size).toBe(jobList.length);
    for (const job of jobList) {
      expect(job.prompt).toContain('top-down overhead view, seen from directly above');
      expect(job.negative).toContain('side view');
      expect(job.negative).toContain('horizon');
      expect(job.negative).toContain('perspective');
      expect(job.negative).toMatch(/text/i);
    }
  });

  it('has the expected version', () => { expect(manifest.version).toBe(1); });

  it('every painted entry has a job, matching spec hash and dimensions, and a PNG', () => {
    const stale: string[] = [];
    for (const [key, entry] of Object.entries(manifest.entries)) {
      const job = jobs.get(key);
      if (!job) { stale.push(`${key} (no such job: run npm run art:world:paint -- --prune)`); continue; }
      if (entry.specHash !== job.specHash) stale.push(`${key} (spec changed: re-run npm run art:world:paint -- --only "${key}")`);
      if (entry.w !== job.w || entry.h !== job.h) stale.push(`${key} (size ${entry.w}x${entry.h} != ${job.w}x${job.h})`);
      if (!existsSync(join(dir, entry.file))) stale.push(`${key} (missing file ${entry.file})`);
    }
    expect(stale, `re-run npm run art:world:paint for:\n${stale.join('\n')}`).toEqual([]);
  });
});
