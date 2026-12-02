import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';
import rawQuestions from '../../src/data/jbq.json';
import { gardenQuiz, type GardenQuestion } from './questions';

const questions = rawQuestions as GardenQuestion[];

describe('garden quizzes', () => {
  it('offers four distinct choices and the right answer for every question section', () => {
    for (const question of questions) {
      const sections = question.sections ?? [question.verse ?? question.a];
      for (let i = 0; i < sections.length; i++) {
        const quiz = gardenQuiz(question,i,questions,new Rng(question.id));
        expect(quiz.prefix).toBe(sections.slice(0,i).join(' '));
        expect(quiz.answer).toBe(sections[i]);
        expect(quiz.choices).toContain(quiz.answer);
        expect(new Set(quiz.choices).size).toBe(4);
      }
    }
  });

  it('starts the quotation over after its last section', () => {
    const question = questions.find(question => question.sections)!;
    const quiz = gardenQuiz(question,question.sections!.length,questions,new Rng(4));
    expect(quiz.index).toBe(0);
    expect(quiz.prefix).toBe('');
    expect(quiz.answer).toBe(question.sections![0]);
  });
});
