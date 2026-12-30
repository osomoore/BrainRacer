import { describe, expect, it } from 'vitest';
import { workshopName } from './brand';
import { GAMES, gameUrl, lastGame, setLastGame } from './hub';
import { readShared, writeShared } from './storage';

describe('hub', () => {
  it('lists each game on a separate page', () => {
    expect(GAMES.map((g) => g.id)).toEqual(['racer', 'workshop', 'world', 'stunt', 'garden', 'numberranch', 'dinoescape']);
    expect(new Set(GAMES.map((g) => g.page)).size).toBe(GAMES.length);
    expect(gameUrl('racer', '?race=1')).toBe('racer.html?race=1');
    expect(gameUrl('garden')).toBe('garden.html');
  });
  it('marks the Adventure World, JBQ Garden, Number Ranch and Dinosaur Escape tiles as beta', () => {
    expect(GAMES.filter((g) => g.beta).map((g) => g.id)).toEqual(['world', 'garden', 'numberranch', 'dinoescape']);
  });
  it('includes Math Stunt Racer as a ready tile', () => {
    expect(GAMES.find((g) => g.id === 'stunt')).toMatchObject({ title: 'Math Stunt Racer', page: 'stunt.html', ready: true });
  });
  it('includes Dinosaur Escape in its own folder, as a game that needs a controller', () => {
    expect(GAMES.find((g) => g.id === 'dinoescape')).toMatchObject({ title: 'Dinosaur Escape', ready: true, beta: true, needsController: true });
    expect(gameUrl('dinoescape')).toBe('dinosaur-escape/index.html');
  });
  it('shows the configured Workshop display name', () => {
    expect(GAMES.find((g) => g.id === 'workshop')?.title).toBe(workshopName);
  });
  it('includes Adventure World as a ready beta tile', () => {
    expect(GAMES.find((g) => g.id === 'world')).toMatchObject({ title: 'Adventure World', page: 'world.html', ready: true, beta: true });
  });
  it('includes Number Ranch as a ready beta tile at a relative URL', () => {
    expect(GAMES.find((g) => g.id === 'numberranch')).toMatchObject({ title: 'Number Ranch', ready: true, beta: true });
    expect(gameUrl('numberranch')).toBe('numberranch.html');
  });
  it('remembers the last game (in-memory fallback without localStorage)', () => {
    expect(lastGame()).toBeNull();
    setLastGame('workshop');
    expect(lastGame()).toBe('workshop');
  });
  it('ignores unknown stored ids', () => {
    writeShared('lastGame', 'pinball');
    expect(lastGame()).toBeNull();
  });
  it('round-trips shared JSON values', () => {
    writeShared('x', { a: 1 });
    expect(readShared('x', null)).toEqual({ a: 1 });
    expect(readShared('missing', 7)).toBe(7);
  });
});
