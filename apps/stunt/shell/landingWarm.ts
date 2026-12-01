import { warmLandingTable } from '../logic/geometry';

let warm = false;

/**
 * Landing-table warm-up for the first track start (pure logic, see `warmLandingTable`). Called from scene updates;
 * each call uses about 8 ms and then does nothing once the table is complete.
 */
export function tickLandingWarm(): void {
  if (!warm) warm = warmLandingTable();
}
