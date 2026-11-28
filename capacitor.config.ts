import type { CapacitorConfig } from '@capacitor/cli';

export default {
  appId: 'com.osomoore.adventureworkshop',
  appName: 'Adventure Workshop',
  webDir: 'dist-store',
  android: { path: 'native/android' },
} satisfies CapacitorConfig;
