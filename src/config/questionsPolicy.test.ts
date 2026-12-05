import { describe, expect, it } from 'vitest';
import type { PlayerSettings } from '../core/types';
import { normalizeJbq, normalizeQuestionTypes, resolveChallengeMode as r, resolveRaceQuestions } from './questionsPolicy';

describe('resolveChallengeMode', () => {
  it('keeps the saved mode with no overrides', () => expect(r('math', null, undefined, false)).toBe('math'));
  it('ignores off (url, env, saved) when not allowed', () => {
    expect(r('words', 'off', undefined, false)).toBe('words');
    expect(r('words', null, 'off', false)).toBe('words');
    expect(r('off', null, undefined, false)).toBe('words');
  });
  it('allows off when enabled', () => expect(r('words', 'off', undefined, true)).toBe('off'));
  it('url beats env default beats saved', () => {
    expect(r('words', 'math', 'off', true)).toBe('math');
    expect(r('words', null, 'off', true)).toBe('off');
  });
  it('ignores garbage values', () => expect(r('mixed', 'banana', 'nope', true)).toBe('mixed'));
});

describe('per-player question settings', () => {
  const player: PlayerSettings = {
    device: { type: 'keyboard', layout: 'left' },
    difficulty: 'easy',
    car: 'dino',
  };
  const jbq = { math: false, reading: false, jbq: true };
  const spelling = { math: false, reading: true, jbq: false };
  const addition = { math: true, reading: false, jbq: false };

  it('migrates the old presets when player choices are missing or invalid', () => {
    expect(normalizeQuestionTypes(undefined, 'words')).toEqual(spelling);
    expect(normalizeQuestionTypes(undefined, 'math')).toEqual(addition);
    expect(normalizeQuestionTypes({ reading: 'true' }, 'mixed')).toEqual({ ...addition, reading: true });
    expect(normalizeQuestionTypes({ math: false, reading: false, jbq: false })).toEqual(spelling);
  });

  it('maps the old addition/multiplication/spelling shape onto math/reading', () => {
    expect(normalizeQuestionTypes({ addition: false, multiplication: true, spelling: false })).toEqual(addition);
    expect(normalizeQuestionTypes({ addition: true, multiplication: false, spelling: true })).toEqual({ math: true, reading: true, jbq: false });
    expect(normalizeQuestionTypes({ addition: false, multiplication: false, spelling: true })).toEqual(spelling);
  });

  it('normalizes JBQ settings', () => {
    const fb = { points: 10, scope: 'week' } as const;
    expect(normalizeJbq({ points: 30, scope: 'all' }, fb)).toEqual({ points: 30, scope: 'all' });
    expect(normalizeJbq({ points: 15, scope: 'year' }, fb)).toEqual(fb);
    expect(normalizeJbq(undefined, fb)).toEqual(fb);
  });

  it('keeps each player’s selection when there is no launch override', () => {
    const saved = {
      challengeMode: 'words' as const,
      players: [{ ...player, questionTypes: addition }, { ...player, questionTypes: spelling }],
    };
    expect(resolveRaceQuestions(saved, null, undefined, false)).toEqual(saved);
    const race = resolveRaceQuestions(saved, 'math', 'off', true);
    expect(race.players.map(p => p.questionTypes)).toEqual([addition, addition]);
    expect(saved.players.map(p => p.questionTypes)).toEqual([addition, spelling]);
  });

  it('drops JBQ from saved race selections and falls back to both subjects for JBQ-only players', () => {
    const saved = {
      challengeMode: 'words' as const,
      players: [{ ...player, questionTypes: jbq }, { ...player, questionTypes: { ...spelling, jbq: true } }],
    };
    expect(resolveRaceQuestions(saved, null, undefined, false).players.map(p => p.questionTypes))
      .toEqual([{ ...addition, reading: true }, spelling]);
    expect(saved.players.map(p => p.questionTypes.jbq)).toEqual([true, true]);
  });

  it('keeps per-player choices when the build rejects the off override', () => {
    const saved = { challengeMode: 'words' as const, players: [{ ...player, questionTypes: addition }] };
    expect(resolveRaceQuestions(saved, 'off', undefined, false)).toEqual(saved);
    expect(resolveRaceQuestions(saved, 'off', undefined, true).challengeMode).toBe('off');
  });
});
