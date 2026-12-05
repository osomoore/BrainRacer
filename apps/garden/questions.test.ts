import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';
import rawQuestions from '../../src/data/jbq.json';
import { gardenQuiz, type GardenQuestion } from './questions';

const questions = rawQuestions as GardenQuestion[];

describe('garden quizzes', () => {
  it('offers four distinct choices and the full answer for every non-quotation question', () => {
    const verses = new Set(questions.filter(question => question.type === 'quote').flatMap(question =>
      [question.a, question.verse, ...(question.sections ?? [])]));
    for (const question of questions.filter(question => question.type !== 'quote')) {
      const quiz = gardenQuiz(question,questions,new Rng(question.id))!;
      expect(quiz.answer).toBe(question.a);
      expect(quiz.choices).toContain(quiz.answer);
      expect(new Set(quiz.choices).size).toBe(4);
      expect(quiz.choices.some(answer => verses.has(answer))).toBe(false);
    }
  });

  it('never generates quiz choices for quotation questions', () => {
    for (const question of questions.filter(question => question.type === 'quote')) {
      expect(gardenQuiz(question,questions,new Rng(question.id))).toBeUndefined();
    }
  });
});
