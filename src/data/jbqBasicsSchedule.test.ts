import { describe, expect, it } from 'vitest';
import { JBQ_BASICS_SCHEDULE, jbqBasicsFocus } from './jbqBasicsSchedule';
import { JBQ_BASICS_EDITION_IDS, JBQ_BASICS_QUESTION_RANGE } from './jbqBasicsTopics';

const nextDay = (date: string) => {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
};

describe('JBQ Basics schedule shape', () => {
  it.each(JBQ_BASICS_EDITION_IDS)('%s has eight rows that run back to back', edition => {
    const rows = JBQ_BASICS_SCHEDULE[edition];
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(row.from <= row.to).toBe(true);
    for (let i = 1; i < rows.length; i++) expect(rows[i].from).toBe(nextDay(rows[i - 1].to));
  });

  it.each(JBQ_BASICS_EDITION_IDS)('%s keeps every range inside the edition', edition => {
    const [from, to] = JBQ_BASICS_QUESTION_RANGE[edition];
    for (const row of JBQ_BASICS_SCHEDULE[edition]) {
      for (const [lo, hi] of [row.week, row.month]) {
        expect(lo).toBeGreaterThanOrEqual(from);
        expect(hi).toBeLessThanOrEqual(to);
        expect(lo).toBeLessThanOrEqual(hi);
      }
      // The weekly focus is always inside the month it belongs to.
      expect(row.week[0]).toBeGreaterThanOrEqual(row.month[0]);
      expect(row.week[1]).toBeLessThanOrEqual(row.month[1]);
    }
  });

  it('2028 picks up the day after 2027 ends', () => {
    const last = JBQ_BASICS_SCHEDULE['basics-2027'].at(-1)!;
    expect(JBQ_BASICS_SCHEDULE['basics-2028'][0].from).toBe(nextDay(last.to));
  });
});

describe('jbqBasicsFocus', () => {
  // The supplied tables, verified at the first and last date of every row.
  const TABLE_2027: Array<[string, string, [number, number], [number, number]]> = [
    ['2026-12-06', '2027-10-16', [145, 176], [145, 240]],
    ['2027-10-17', '2027-10-23', [177, 208], [145, 240]],
    ['2027-10-24', '2027-10-30', [209, 240], [145, 240]],
    ['2027-10-31', '2027-11-06', [145, 240], [145, 240]],
    ['2027-11-07', '2027-11-13', [241, 256], [145, 288]],
    ['2027-11-14', '2027-11-20', [257, 272], [145, 288]],
    ['2027-11-21', '2027-11-27', [273, 288], [145, 288]],
    ['2027-11-28', '2027-12-04', [145, 288], [145, 288]],
  ];
  const TABLE_2028: Array<[string, string, [number, number], [number, number]]> = [
    ['2027-12-05', '2028-10-14', [1, 32], [1, 96]],
    ['2028-10-15', '2028-10-21', [33, 64], [1, 96]],
    ['2028-10-22', '2028-10-28', [65, 96], [1, 96]],
    ['2028-10-29', '2028-11-04', [1, 96], [1, 96]],
    ['2028-11-05', '2028-11-11', [97, 112], [1, 144]],
    ['2028-11-12', '2028-11-18', [113, 128], [1, 144]],
    ['2028-11-19', '2028-11-25', [129, 144], [1, 144]],
    ['2028-11-26', '2028-12-02', [1, 144], [1, 144]],
  ];

  it.each(TABLE_2027)('2027 %s-%s', (from, to, week, month) => {
    expect(jbqBasicsFocus('basics-2027', from)).toEqual({ week, month });
    expect(jbqBasicsFocus('basics-2027', to)).toEqual({ week, month });
  });

  it.each(TABLE_2028)('2028 %s-%s', (from, to, week, month) => {
    expect(jbqBasicsFocus('basics-2028', from)).toEqual({ week, month });
    expect(jbqBasicsFocus('basics-2028', to)).toEqual({ week, month });
  });

  it('uses the opening assignments before a season starts', () => {
    expect(jbqBasicsFocus('basics-2027', '2026-01-01')).toEqual({ week: [145, 176], month: [145, 240] });
    expect(jbqBasicsFocus('basics-2028', '2026-12-06')).toEqual({ week: [1, 32], month: [1, 96] });
  });

  it('keeps a comprehensive review after the final meet', () => {
    expect(jbqBasicsFocus('basics-2027', '2027-12-05')).toEqual({ week: [145, 288], month: [145, 288] });
    expect(jbqBasicsFocus('basics-2027', '2030-05-01')).toEqual({ week: [145, 288], month: [145, 288] });
    expect(jbqBasicsFocus('basics-2028', '2028-12-03')).toEqual({ week: [1, 144], month: [1, 144] });
  });

  it('moves the weekly focus across a row boundary', () => {
    expect(jbqBasicsFocus('basics-2027', '2027-11-06').week).toEqual([145, 240]);
    expect(jbqBasicsFocus('basics-2027', '2027-11-07').week).toEqual([241, 256]);
    expect(jbqBasicsFocus('basics-2027', '2027-11-06').month).toEqual([145, 240]);
    expect(jbqBasicsFocus('basics-2027', '2027-11-07').month).toEqual([145, 288]);
  });
});
