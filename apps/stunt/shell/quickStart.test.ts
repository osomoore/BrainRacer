import { describe, expect, it } from 'vitest';
import { parseQuickStart, quickStartPlayers } from './quickStart';

describe('parseQuickStart', () => {
  it('parses a full dev quick start', () => {
    expect(parseQuickStart('?play=1&level=easy&seed=3', true)).toEqual({ players: 1, level: 'easy', seed: 3 });
  });

  it('play=2 means two players', () => {
    expect(parseQuickStart('?play=2', true)).toEqual({ players: 2, level: null, seed: null });
  });

  it('is null outside dev', () => {
    expect(parseQuickStart('?play=1&level=easy&seed=3', false)).toBeNull();
  });

  it('is null unless play is 1 or 2', () => {
    expect(parseQuickStart('', true)).toBeNull();
    expect(parseQuickStart('?level=easy', true)).toBeNull();
    expect(parseQuickStart('?play=3', true)).toBeNull();
    expect(parseQuickStart('?play=0', true)).toBeNull();
    expect(parseQuickStart('?play=', true)).toBeNull();
  });

  it('invalid level becomes null without dropping the quick start', () => {
    expect(parseQuickStart('?play=1&level=expert&seed=5', true)).toEqual({ players: 1, level: null, seed: 5 });
    expect(parseQuickStart('?play=1&level=Easy', true)).toEqual({ players: 1, level: null, seed: null });
  });

  it('invalid seed becomes null', () => {
    for (const seed of ['abc', '-1', '1.5', '', '1e3', '99999999999999999999999']) {
      expect(parseQuickStart(`?play=1&seed=${seed}`, true)).toEqual({ players: 1, level: null, seed: null });
    }
  });

  it('accepts 0 as a seed', () => {
    expect(parseQuickStart('?play=2&seed=0', true)).toEqual({ players: 2, level: null, seed: 0 });
  });

  it('accepts every known level', () => {
    for (const level of ['starter', 'easy', 'medium', 'hard']) {
      expect(parseQuickStart(`?play=1&level=${level}`, true)?.level).toBe(level);
    }
  });
});

describe('quickStartPlayers', () => {
  it('gives one keyboard player on layout 1', () => {
    const players = quickStartPlayers({ players: 1, level: null, seed: null });
    expect(players).toEqual([{ profile: { id: 'stunt-quick-1', name: 'Player 1', createdAt: 0 }, device: { kind: 'kb', layout: 1 } }]);
  });

  it('gives two keyboard players on layouts 1 and 2', () => {
    const players = quickStartPlayers({ players: 2, level: null, seed: null });
    expect(players.map(p => p.device)).toEqual([{ kind: 'kb', layout: 1 }, { kind: 'kb', layout: 2 }]);
    expect(players[1].profile.id).toBe('stunt-quick-2');
  });
});
