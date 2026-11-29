import type { CapacitorConfig } from '@capacitor/cli';
import brand from './brand.json';

export default {
  appId: 'com.osomoore.adventureworkshop',
  appName: brand.workshopName,
  webDir: 'dist-store',
  android: { path: 'native/android' },
} satisfies CapacitorConfig;
