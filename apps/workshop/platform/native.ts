import { isQuizCruisers } from '../../../src/config/quizCruisers';
import { installSaveMirror, type PreferencesLike } from './saveMirror';
import type { Platform } from './target';

interface NativeApp {
  addListener(event: 'appStateChange', callback: (state: { isActive: boolean }) => void): unknown;
  addListener(event: 'backButton', callback: () => void): unknown;
  exitApp(): unknown;
}

interface NativeBridge {
  isNativePlatform(): boolean;
  getPlatform(): string;
  Plugins: { App: NativeApp; Preferences: PreferencesLike };
}

export async function initNativePlatform(isStore: boolean) {
  // Capacitor injects its bridge and plugin proxies into the native document before the entry runs.
  const bridge = (globalThis as typeof globalThis & { Capacitor?: NativeBridge }).Capacitor;
  if (!bridge?.isNativePlatform()) return;
  const name = bridge.getPlatform();
  if (name !== 'android' && name !== 'ios') return;
  const { App, Preferences } = bridge.Plugins;
  const mirror = await installSaveMirror(Preferences).catch(error => {
    console.warn('Could not initialize the native save mirror', error);
  });
  const pause = new Set<() => void>();
  const resume = new Set<() => void>();
  App.addListener('appStateChange', ({ isActive }) => {
    for (const notify of isActive ? resume : pause) notify();
  });
  if (name === 'android') {
    App.addListener('backButton', () => {
      // Arrows, Enter and Backspace belong to the same device in the existing router.
      if (!isQuizCruisers) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace' }));
        return;
      }
      const key = { key: 'Backspace', code: 'Backspace', bubbles: true, cancelable: true };
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', key));
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keyup', key));
    });
  }
  const subscribe = (listeners: Set<() => void>, callback: () => void) => {
    listeners.add(callback);
    return () => { listeners.delete(callback); };
  };
  const platform: Platform = {
    name,
    isStore,
    exitApp() {
      if (name === 'android') {
        void Promise.resolve(mirror?.flush()).then(() => App.exitApp());
      }
    },
    onPause: callback => subscribe(pause, callback),
    onResume: callback => subscribe(resume, callback),
  };
  return platform;
}
