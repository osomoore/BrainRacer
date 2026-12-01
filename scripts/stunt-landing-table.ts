/**
 * Regenerates apps/stunt/logic/landingTable.json: the complete Stunt landing table for STUNT.unitPx.
 * Run with `npm run stunt:table` after changing anything the landing planner depends on (geometry, styles, features,
 * run physics, config). The Vitest guard in geometry.test.ts fails until the file is regenerated.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const jsonPath = fileURLToPath(new URL('../apps/stunt/logic/landingTable.json', import.meta.url));
// geometry.ts imports the JSON, so a missing file must not stop the first run.
if (!existsSync(jsonPath)) writeFileSync(jsonPath, '{"unitPx":0,"entries":{}}\n');

const { STUNT } = await import('../apps/stunt/config');
const { computeLandingEntries } = await import('../apps/stunt/logic/geometry');

const t0 = performance.now();
const entries = computeLandingEntries(STUNT.unitPx);
for (const [key, value] of Object.entries(entries)) {
  if (!Number.isInteger(value)) throw new Error(`landing entry ${key} is not an integer (${value}); store it at full precision`);
}
writeFileSync(jsonPath, `${JSON.stringify({ unitPx: STUNT.unitPx, entries })}\n`);
console.log(`wrote ${Object.keys(entries).length} entries for unitPx ${STUNT.unitPx} in ${Math.round(performance.now() - t0)} ms`);
