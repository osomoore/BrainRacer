/** Store Workshop entry: no development scene registry is imported. */
import { initStorePlatform } from './platform/target';

async function start(): Promise<void> {
  await initStorePlatform();
  // The launch module initializes shared profiles as soon as it is imported.
  const { bootGame } = await import('./launch');
  await bootGame();
}

void start();
