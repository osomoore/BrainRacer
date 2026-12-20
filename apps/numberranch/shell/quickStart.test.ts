import { describe, expect, it } from 'vitest';
import { parseQuickStart, quickStartPlayers } from './quickStart';

describe('parseQuickStart', () => {
  it('is null outside dev mode even with ?play=1', () => {
    expect(parseQuickStart('?play=1', false)).toBeNull();
  });
  it('is null when ?play is missing or invalid', () => {
    expect(parseQuickStart('', true)).toBeNull();
    expect(parseQuickStart('?play=3', true)).toBeNull();
  });
  it('parses 1 and 2 players', () => {
    expect(parseQuickStart('?play=1', true)).toEqual({ players: 1 });
    expect(parseQuickStart('?play=2', true)).toEqual({ players: 2 });
  });
});

describe('quickStartPlayers', () => {
  it('builds one keyboard profile per player with add/easy defaults', () => {
    const players = quickStartPlayers({ players: 2 });
    expect(players).toHaveLength(2);
    expect(players[0].device).toEqual({ kind: 'kb', layout: 1 });
    expect(players[1].device).toEqual({ kind: 'kb', layout: 2 });
    for (const p of players) expect(p.setup).toEqual({ op: 'add', difficulty: 'easy' });
  });
});
