/** Pure launcher logic (no DOM). */
import type { MenuAction } from '../../shared/input/menuInput';

/** Move the highlight on a single row of `count` tiles (clamped, no wrap). */
export function moveSelection(index: number, action: MenuAction, count: number): number {
  if (count <= 0) return 0;
  if (action === 'left') return Math.max(0, index - 1);
  if (action === 'right') return Math.min(count - 1, index + 1);
  return Math.min(Math.max(index, 0), count - 1);
}

/** Where the highlight is: on a game tile, or on one of the bottom-right buttons. */
export interface LauncherFocus {
  zone: 'tiles' | 'buttons';
  /** Index of the game tile (kept while the focus is on the buttons). */
  tile: number;
  /** Index of the highlighted button (0 = Build info, 1 = Reload). */
  button: number;
}

/**
 * Move the focus. From a tile, 'down' drops onto the first button; from the buttons,
 * 'up' or 'back' returns to the tile that was last highlighted, and left/right step
 * between buttons (clamped). Tile navigation uses moveSelection.
 */
export function moveFocus(focus: LauncherFocus, action: MenuAction, tileCount: number, buttonCount: number): LauncherFocus {
  if (focus.zone === 'tiles') {
    if (action === 'down' && buttonCount > 0) return { ...focus, zone: 'buttons', button: 0 };
    return { ...focus, tile: moveSelection(focus.tile, action, tileCount) };
  }
  if (action === 'left') return { ...focus, button: Math.max(0, focus.button - 1) };
  if (action === 'right') return { ...focus, button: Math.min(buttonCount - 1, focus.button + 1) };
  if (action === 'up' || action === 'back') return { ...focus, zone: 'tiles' };
  return focus;
}

/** Any query string means a dev/test URL meant for Brain Racer: forward it there. */
export function shouldForward(search: string): boolean {
  return search.length > 1;
}
