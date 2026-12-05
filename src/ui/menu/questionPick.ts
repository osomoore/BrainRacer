/** Phaser-free rules for the Questions submenu. */
import type { QuestionTypes } from '../../core/types';
import { toggleQuestionType } from './newRacerLogic';

export const ROW_RACER = 0, ROW_CAR = 1, ROW_GUIDE = 2, ROW_QUESTIONS = 3, ROW_DONE = 4;

export const CHIP_KEYS = ['math', 'reading'] as const satisfies readonly (keyof QuestionTypes)[];
export const CHIP_LABEL = { math: 'Math', reading: 'Reading' };

/** Left/right moves the focused chip (wraps). */
export const moveChip = (chip: number, dir: 1 | -1): number => (chip + dir + CHIP_KEYS.length) % CHIP_KEYS.length;

/** Toggles the focused chip, keeping at least one on. */
export const toggleChip = (types: QuestionTypes, chip: number): QuestionTypes => toggleQuestionType(types, CHIP_KEYS[chip]);
