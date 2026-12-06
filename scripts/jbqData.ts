/** Builds src/data/jbq.json from data/jbq/Junior_Bible_Quiz_2016_MASTER_fixed.csv:  npm run jbq:data */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jbqGardenRegion } from '../src/data/jbqGardenTopics';
import { jbqBasicsDifficulties, type JbqDifficulty } from '../src/data/jbqBasicsTopics';

/** `difficulty` is set on the 10-point questions only: it picks the plant a JBQ
 * Basics island grows for that question. Regular JBQ uses the point value. */
export interface JbqRow { id: number; points: 10 | 20 | 30; region: string; difficulty?: JbqDifficulty; type: string; q: string; a: string; ref?: string; verse?: string; sections?: string[] }

/** Minimal RFC-4180 CSV parser (quotes, doubled quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

/** "Acts 2:4 All of them..." -> ref + verse. Handles "1 John 4:8", "Psalm 119:105", "John 3:16-17", "Galatians 5:22,23". */
const REF_RE = /^((?:[1-3] )?[A-Z][a-z]+(?: of [A-Z][a-z]+)?) (\d+:\d+(?:[-,]\d+)*)\s+(\S[\s\S]*)$/;
export function splitRef(answer: string): { ref: string; verse: string } | null {
  const m = REF_RE.exec(answer.trim());
  return m ? { ref: `${m[1]} ${m[2]}`, verse: m[3].trim() } : null;
}

export function pointsFor(id: number): 10 | 20 | 30 { return id <= 288 ? 10 : id <= 480 ? 20 : 30; }

/** Split long verse text at sentence boundaries, then strong clause boundaries.
 * Joining the returned trimmed sections with spaces preserves the verse wording. */
export function splitVerseSections(verse: string): string[] | undefined {
  if (verse.length <= 160) return undefined;
  const sentenceParts = verse.split(/(?<=[.!?])\s+(?=[A-Z“"(])/u).map((part) => part.trim()).filter(Boolean);
  const sections: string[] = [];
  for (const sentence of sentenceParts) {
    if (sentence.length <= 155) { sections.push(sentence); continue; }
    const clauses = sentence.split(/(?<=;|:)\s+|(?<=,)\s+(?=(?:and|but|for|nor|or|so|yet|who|which|that|when|where|while|because|if|though|although|lest|unless)\b)/iu);
    let current = '';
    for (const clause of clauses) {
      if (!current) current = clause.trim();
      else if (current.length + 1 + clause.trim().length <= 155) current += ` ${clause.trim()}`;
      else { sections.push(current); current = clause.trim(); }
    }
    if (current) sections.push(current);
  }
  const clean = sections.filter(Boolean);
  // Avoid bad splits that strand a tiny fragment or fail to retain the source.
  if (clean.length < 2 || clean.some((part) => part.length < 16) || clean.join(' ') !== verse.replace(/\s+/g, ' ').trim()) return undefined;
  return clean;
}

export function buildRows(csv: string): JbqRow[] {
  const rows = parseCsv(csv).slice(1).filter((r) => r.length >= 5 && r[0].trim() !== '').map((r) => {
    const id = Number(r[0]);
    const split = splitRef(r[4]);
    const base: JbqRow = { id, points: pointsFor(id), region: jbqGardenRegion(id), type: r[2].trim(), q: r[3].trim(), a: r[4].trim() };
    if (!split) return base;
    const sections = splitVerseSections(split.verse);
    return { ...base, ref: split.ref, verse: split.verse, ...(sections ? { sections } : {}) };
  });
  // Tiers need the whole set: a region's tree may be its longest answer.
  const difficulties = jbqBasicsDifficulties(rows);
  return rows.map(({ id, points, region, type, q, a, ...rest }) => {
    const difficulty = difficulties.get(id);
    return { id, points, region, ...(difficulty ? { difficulty } : {}), type, q, a, ...rest };
  });
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const rows = buildRows(readFileSync(resolve(here, '../data/jbq/Junior_Bible_Quiz_2016_MASTER_fixed.csv'), 'utf8'));
  writeFileSync(resolve(here, '../src/data/jbq.json'), JSON.stringify(rows, null, 1) + '\n', 'utf8');
  console.log(`wrote ${rows.length} JBQ questions`);
}
