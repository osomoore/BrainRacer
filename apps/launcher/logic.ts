/** Pure launcher logic (no DOM). */
import type { MenuAction } from '../../shared/input/menuInput';

/**
 * Where the highlight is: on a game tile of the grid, on the hidden garden tile (bottom-left
 * corner), or on one of the bottom-right buttons.
 */
export interface LauncherFocus {
  zone: 'tiles' | 'garden' | 'buttons';
  /** Index of the grid tile, in reading order (kept while the focus is elsewhere). */
  tile: number;
  /** Index of the highlighted button (0 = Build info, 1 = Reload). */
  button: number;
}

export interface LauncherLayout {
  /** Tiles in the grid. */
  tiles: number;
  /** 3 on a wide screen, 2 on a portrait phone. */
  columns: number;
  buttons: number;
}

/**
 * Move the focus, never wrapping.
 * Grid: left/right stay in the row, up/down in the column. Down from the bottom row goes to the
 * first button, except from the leftmost column, which goes to the garden.
 * Buttons: left of the first one is the garden. Garden: right is the first button.
 * 'up' or 'back' from the garden or a button returns to the tile last highlighted.
 */
export function moveFocus(focus: LauncherFocus, action: MenuAction, { tiles, columns, buttons }: LauncherLayout): LauncherFocus {
  const toButton = (button: number): LauncherFocus => ({ ...focus, zone: 'buttons', button });
  if (focus.zone !== 'tiles') {
    if (action === 'up' || action === 'back') return { ...focus, zone: 'tiles' };
    if (focus.zone === 'garden') return action === 'right' ? toButton(0) : focus;
    if (action === 'left') return focus.button > 0 ? toButton(focus.button - 1) : { ...focus, zone: 'garden' };
    if (action === 'right') return toButton(Math.min(buttons - 1, focus.button + 1));
    return focus;
  }
  const { tile } = focus;
  const column = tile % columns;
  const go = (next: number): LauncherFocus => ({ ...focus, tile: next });
  if (action === 'left') return column > 0 ? go(tile - 1) : focus;
  if (action === 'right') return column < columns - 1 && tile + 1 < tiles ? go(tile + 1) : focus;
  if (action === 'up') return tile >= columns ? go(tile - columns) : focus;
  if (action === 'down') {
    // A shorter last row is still reachable from every column above it.
    if (Math.floor(tile / columns) < Math.floor((tiles - 1) / columns)) return go(Math.min(tile + columns, tiles - 1));
    return column === 0 ? { ...focus, zone: 'garden' } : toButton(0);
  }
  return focus;
}

/** Any query string means a dev/test URL meant for Brain Racer: forward it there. */
export function shouldForward(search: string): boolean {
  return search.length > 1;
}
