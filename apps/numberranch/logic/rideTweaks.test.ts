import { afterEach, expect, test } from 'vitest';
import { removeShared, writeShared } from '../../../shared/storage';
import { DEFAULT_RIDE_TWEAKS, loadRideTweaks, saveRideTweaks } from './rideTweaks';

const key = 'numberranch.ride-tweaks.v1';
afterEach(() => removeShared(key));

test('persists edited ride tweaks and keeps defaults intact', () => {
  const tweaks = loadRideTweaks();
  expect(tweaks.jerkCost).toBe(0.3);
  expect(tweaks.normalSpeedPercent).toBe(70);
  expect(tweaks.wildGallopPercent).toBe(90);
  expect(tweaks.steepTerrainCameraLiftPercent).toBe(200 / 3);
  expect(tweaks.separateScreens).toBe(false);
  tweaks.separateScreens = true;
  tweaks.wildGallopPercent = 120;
  tweaks.normalSpeedPercent = 80;
  tweaks.riderMaxSpeed = 750;
  tweaks.riderAccel = 950;
  tweaks.riderBrake = 2000;
  tweaks.gallopDurationSec = 10;
  tweaks.staminaRecoverySec = 5;
  saveRideTweaks(tweaks);
  expect(loadRideTweaks()).toEqual(tweaks);
  expect(DEFAULT_RIDE_TWEAKS.gallopDurationSec).toBe(8);
  expect(DEFAULT_RIDE_TWEAKS.staminaRecoverySec).toBe(6.25);
  expect(DEFAULT_RIDE_TWEAKS.riderMaxSpeed).toBe(620);
});

test('validates saved ranges and orders the two zoom endpoints', () => {
  writeShared(key, { throwDurationSec: -3, spinRad: 'fast', separateScreens: 'true', jerkCost: 100, wildGallopPercent: 300, zoomAtRest: 40, zoomAtSpeed: 10,
    steepTerrainCameraLiftPercent: 140 });
  expect(loadRideTweaks()).toMatchObject({
    separateScreens: false, throwDurationSec: 0.15, spinRad: DEFAULT_RIDE_TWEAKS.spinRad, jerkCost: 0.75,
    zoomAtRest: 40, zoomAtSpeed: 40, wildGallopPercent: 150, steepTerrainCameraLiftPercent: 100,
  });
});
