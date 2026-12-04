/**
 * Display-cutout insets for full-bleed canvases.
 *
 * Pages use `viewport-fit=cover`, so the canvas runs under the notch, the home indicator and the
 * rounded corners. CSS can read `env(safe-area-inset-*)`, but Phaser cannot, so measure the four
 * values once through a hidden probe and hand them to scenes that place chrome against an edge.
 */
export interface SafeAreaInsets { top: number; right: number; bottom: number; left: number }

const NONE: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };
let probe: HTMLDivElement | undefined;
let cached: SafeAreaInsets | undefined;

/** True once the page is running as an installed app rather than a browser tab. */
export function isStandalone(): boolean {
  try {
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches;
  } catch { return false; }
}

/**
 * Current cutout insets in CSS pixels. Cached until `clearSafeAreaCache()` runs, because the probe
 * forces a style flush and callers ask for this on every HUD redraw.
 */
export function safeAreaInsets(): SafeAreaInsets {
  if (cached) return cached;
  if (typeof document === 'undefined') return NONE;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    // `position:fixed` with zero size keeps the probe out of layout; the paddings are what we read.
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;'
      + 'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);'
      + 'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left)';
    document.body.appendChild(probe);
  }
  const style = getComputedStyle(probe);
  const read = (value: string) => {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
  };
  cached = {
    top: read(style.paddingTop), right: read(style.paddingRight),
    bottom: read(style.paddingBottom), left: read(style.paddingLeft),
  };
  return cached;
}

/** Drop the cached measurement; call on resize/orientation change, when the insets swap sides. */
export function clearSafeAreaCache(): void { cached = undefined; }

if (typeof window !== 'undefined') {
  window.addEventListener('resize', clearSafeAreaCache);
  window.addEventListener('orientationchange', clearSafeAreaCache);
}
