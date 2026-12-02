import { Rng } from '../../src/core/rng';

export interface GardenQuestion {
  id: number;
  points: 10 | 20 | 30;
  region: string;
  type: string;
  q: string;
  a: string;
  ref?: string;
  verse?: string;
  sections?: string[];
}

export function gardenQuiz(question: GardenQuestion, section: number, rows: readonly GardenQuestion[], rng: Rng) {
  const sections = question.sections ?? [question.verse ?? question.a];
  const index = Math.max(0, Math.floor(section)) % sections.length;
  const answer = sections[index];
  const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const seen = new Set([normalize(answer)]);
  // Do not offer a different part of the same quotation, or accept a duplicated choice.
  const candidates = rng.shuffle(rows.filter((row) => row.id !== question.id).flatMap((row) => {
    if (Boolean(row.verse) !== Boolean(question.verse)) return [];
    return (row.sections ?? [row.verse ?? row.a]).map((text) => ({
      text,
      rating: Math.abs(Math.log(Math.max(1, text.length) / answer.length))
        + Number(row.points !== question.points) * .35 + Number(row.type !== question.type) * .4,
    }));
  })).sort((a, b) => a.rating - b.rating);
  const choices = [answer];
  for (const { text } of candidates) {
    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    choices.push(text);
    seen.add(key);
    if (choices.length === 4) break;
  }
  return { choices: rng.shuffle(choices), answer, prefix: sections.slice(0, index).join(' '), index, total: sections.length };
}
