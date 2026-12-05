import { describe, expect, it } from 'vitest';
import { buildRows, parseCsv, pointsFor, splitRef, splitVerseSections } from '../../scripts/jbqData';
import { JBQ_GARDEN_TOPICS, jbqGardenRegion } from './jbqGardenTopics';
import rows from './jbq.json';

type Row = { id: number; points: number; region: string; type: string; q: string; a: string; ref?: string; verse?: string; sections?: string[] };
const data = rows as Row[];

describe('jbq.json', () => {
  it('has ids 1..576, unique, in order', () => {
    expect(data.map((r) => r.id)).toEqual(Array.from({ length: 576 }, (_, i) => i + 1));
  });

  it('puts 10s in 1-288, 20s in 289-480, 30s in 481-576', () => {
    for (const r of data) expect(r.points).toBe(r.id <= 288 ? 10 : r.id <= 480 ? 20 : 30);
    expect(data.filter((r) => r.points === 10)).toHaveLength(288);
    expect(data.filter((r) => r.points === 20)).toHaveLength(192);
    expect(data.filter((r) => r.points === 30)).toHaveLength(96);
  });

  it('gives every quote-type question a reference and verse, and nobody else', () => {
    const quotes = data.filter((r) => r.type === 'quote');
    expect(quotes).toHaveLength(95);
    for (const r of quotes) {
      expect(r.ref, `Q${r.id}`).toMatch(/^(?:[1-3] )?[A-Z][a-z]+(?: of [A-Z][a-z]+)? \d+:\d+(?:[-,]\d+)*$/);
      expect(r.verse && r.verse.length > 5, `Q${r.id}`).toBe(true);
    }
    for (const r of data.filter((x) => x.type !== 'quote')) expect(r.ref).toBeUndefined();
  });

  it('has no leftover split-word junk', () => {
    for (const r of data) expect(`${r.q} ${r.a}`, `Q${r.id}`).not.toMatch(/\b(?:A cts|w ould|mo re|F irst|th at|sh ould|w alls)\b/);
    expect(data.find((r) => r.id === 385)?.ref).toBe('Matthew 7:12');
  });

  it('ships complete answers without trailing export ellipses', () => {
    for (const r of data) expect(r.a, `Q${r.id}`).not.toMatch(/(?:\.\.\.|…)$/);
  });

  it('assigns every question a known stable subject region', () => {
    const knownRegions = new Set(Object.keys(JBQ_GARDEN_TOPICS));
    expect(knownRegions.size).toBe(30);
    expect(new Set(data.map((row) => row.region))).toEqual(knownRegions);
    for (const row of data) {
      expect(Object.hasOwn(JBQ_GARDEN_TOPICS, row.region), `Q${row.id} region ${row.region}`).toBe(true);
      expect(row.region).toBe(jbqGardenRegion(row.id));
    }
  });

  it('precomputes coherent sections only for longer quote answers', () => {
    const quotes = data.filter((row) => row.type === 'quote');
    for (const row of data) {
      if (row.sections) {
        expect(row.type, `Q${row.id}`).toBe('quote');
        expect(row.sections.length, `Q${row.id}`).toBeGreaterThan(1);
        expect(row.sections.every((part) => part.length >= 16), `Q${row.id}`).toBe(true);
        expect(row.sections.join(' '), `Q${row.id}`).toBe(row.verse?.replace(/\s+/g, ' ').trim());
      }
    }
    expect(quotes.filter((row) => (row.verse?.length ?? 0) > 160 && row.sections).length).toBeGreaterThan(10);
  });
});

describe('jbqData helpers', () => {
  it('splits references', () => {
    expect(splitRef('Acts 2:4 All of them were filled')).toEqual({ ref: 'Acts 2:4', verse: 'All of them were filled' });
    expect(splitRef('1 John 4:8 Whoever does not love')).toEqual({ ref: '1 John 4:8', verse: 'Whoever does not love' });
    expect(splitRef('John 3:16-17 For God so loved')).toEqual({ ref: 'John 3:16-17', verse: 'For God so loved' });
    expect(splitRef('Psalm 117')).toBeNull();
    expect(splitRef('Old Testament and New Testament')).toBeNull();
  });

  it('parses quoted CSV cells', () => {
    expect(parseCsv('﻿a,"b, ""c""",d\r\n1,2,3\r\n')).toEqual([['a', 'b, "c"', 'd'], ['1', '2', '3']]);
    expect(buildRows('h\r\n289,20,what,"Q?, ok",Job 1:2 text,x,y,z,20pt\r\n')[0]).toMatchObject({ id: 289, points: 20, ref: "Job 1:2" });
    expect(pointsFor(288)).toBe(10);
    expect(pointsFor(481)).toBe(30);
  });

  it('splits longer quotations on complete sentence and clause boundaries', () => {
    expect(splitVerseSections('A short verse.')).toBeUndefined();
    const long = `${'A complete sentence. '.repeat(7)}And another complete sentence.`;
    expect(splitVerseSections(long)).toEqual(Array(7).fill('A complete sentence.').concat('And another complete sentence.'));
  });
});
