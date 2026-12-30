import { describe, expect, it } from 'vitest';
import type { MenuAction } from '../../shared/input/menuInput';
import { moveFocus, shouldForward, type LauncherFocus } from './logic';

const wide = { tiles: 6, columns: 3, buttons: 2 };
const portrait = { tiles: 6, columns: 2, buttons: 2 };
const at = (tile: number): LauncherFocus => ({ zone: 'tiles', tile, button: 0 });
const press = (from: LauncherFocus, actions: MenuAction[], layout = wide) => actions.reduce((f, a) => moveFocus(f, a, layout), from);

describe('launcher grid', () => {
  it('moves left, right, up and down across 3 by 2', () => {
    expect(press(at(0), ['right']).tile).toBe(1);
    expect(press(at(1), ['right']).tile).toBe(2);
    expect(press(at(2), ['down']).tile).toBe(5);
    expect(press(at(5), ['left']).tile).toBe(4);
    expect(press(at(4), ['up']).tile).toBe(1);
  });
  it('does not wrap', () => {
    for (const [tile, action] of [[0, 'left'], [3, 'left'], [2, 'right'], [5, 'right'], [0, 'up'], [2, 'up']] as const) {
      expect(press(at(tile), [action])).toEqual(at(tile));
    }
  });
  it('goes down to the garden from the left column and to Build info from the others', () => {
    expect(press(at(3), ['down']).zone).toBe('garden');
    expect(press(at(4), ['down'])).toMatchObject({ zone: 'buttons', button: 0, tile: 4 });
    expect(press(at(5), ['down'])).toMatchObject({ zone: 'buttons', button: 0, tile: 5 });
  });
  it('joins the garden and the buttons sideways and returns up to the grid', () => {
    const garden = press(at(3), ['down']);
    expect(press(garden, ['right'])).toMatchObject({ zone: 'buttons', button: 0 });
    expect(press(garden, ['right', 'left']).zone).toBe('garden');
    expect(press(garden, ['right', 'right', 'right'])).toMatchObject({ zone: 'buttons', button: 1 });
    expect(press(garden, ['up'])).toEqual(at(3));
    expect(press(garden, ['back'])).toEqual(at(3));
    expect(press(at(5), ['down', 'right', 'up'])).toMatchObject({ zone: 'tiles', tile: 5 });
    expect(press(garden, ['left'])).toEqual(garden);
    expect(press(garden, ['down'])).toEqual(garden);
  });
  it('works as 2 by 3 on a portrait phone', () => {
    expect(press(at(0), ['down', 'down'], portrait).tile).toBe(4);
    expect(press(at(1), ['right'], portrait)).toEqual(at(1));
    expect(press(at(4), ['down'], portrait).zone).toBe('garden');
    expect(press(at(5), ['down'], portrait).zone).toBe('buttons');
  });
  it('leaves no tile stranded when the last row is short', () => {
    expect(press(at(2), ['down'], { tiles: 5, columns: 3, buttons: 2 }).tile).toBe(4);
  });
  it('forwards only when there is a query', () => {
    expect(shouldForward('')).toBe(false);
    expect(shouldForward('?')).toBe(false);
    expect(shouldForward('?race=1&seed=3')).toBe(true);
  });
});
