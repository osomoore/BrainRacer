import { Rng } from '../../src/core/rng';

export interface GardenQuestion {
  id: number;
  points: 10 | 20 | 30;
  region: string;
  /** JBQ Basics tier picking this question's plant; absent above Q288. */
  difficulty?: string;
  type: string;
  q: string;
  a: string;
  ref?: string;
  verse?: string;
  sections?: string[];
}

export function gardenQuiz(question: GardenQuestion, rows: readonly GardenQuestion[], rng: Rng) {
  if (question.type === 'quote') return undefined;
  const answer = question.a;
  const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const seen = new Set([normalize(answer)]);
  const candidates = rng.shuffle(rows.filter((row) => row.id !== question.id && row.type !== 'quote').map((row) => ({
    text: row.a,
    rating: Math.abs(Math.log(Math.max(1, row.a.length) / answer.length))
      + Number(row.points !== question.points) * .35 + Number(row.type !== question.type) * .4,
  }))).sort((a, b) => a.rating - b.rating);
  const choices = [answer];
  for (const { text } of candidates) {
    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    choices.push(text);
    seen.add(key);
    if (choices.length === 4) break;
  }
  return { choices: rng.shuffle(choices), answer };
}
