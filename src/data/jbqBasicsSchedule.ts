/**
 * JBQ Basics study schedule, as supplied by the user (2026-12-06).
 *
 * Basics has two meets, on the first Saturdays of November and December. The
 * first meet covers 96 questions; the second introduces the remaining 48 and
 * reviews all 144. The final week before each meet covers that meet's whole
 * pool.
 *
 * Rows are inclusive local date ranges, in order and non-overlapping. Before the
 * first row a season uses that row's assignments; after the last row both the
 * weekly and monthly focus stay on the edition's full 144 questions, so the
 * garden keeps a comprehensive review once the season is over.
 */
import type { JbqRange } from './jbqSchedule';
import { JBQ_BASICS_QUESTION_RANGE, type JbqBasicsEditionId } from './jbqBasicsTopics';

export interface JbqBasicsScheduleRow {
  /** Inclusive first local date ("YYYY-MM-DD"). */
  from: string;
  /** Inclusive last local date. */
  to: string;
  week: JbqRange;
  month: JbqRange;
}

const row = (from: string, to: string, week: JbqRange, month: JbqRange): JbqBasicsScheduleRow => ({ from, to, week, month });

export const JBQ_BASICS_SCHEDULE: Record<JbqBasicsEditionId, readonly JbqBasicsScheduleRow[]> = {
  'basics-2027': [
    row('2026-12-06', '2027-10-16', [145, 176], [145, 240]),
    row('2027-10-17', '2027-10-23', [177, 208], [145, 240]),
    row('2027-10-24', '2027-10-30', [209, 240], [145, 240]),
    row('2027-10-31', '2027-11-06', [145, 240], [145, 240]),   // week before MEET 1
    row('2027-11-07', '2027-11-13', [241, 256], [145, 288]),
    row('2027-11-14', '2027-11-20', [257, 272], [145, 288]),
    row('2027-11-21', '2027-11-27', [273, 288], [145, 288]),
    row('2027-11-28', '2027-12-04', [145, 288], [145, 288]),   // week before MEET 2
  ],
  'basics-2028': [
    row('2027-12-05', '2028-10-14', [1, 32], [1, 96]),
    row('2028-10-15', '2028-10-21', [33, 64], [1, 96]),
    row('2028-10-22', '2028-10-28', [65, 96], [1, 96]),
    row('2028-10-29', '2028-11-04', [1, 96], [1, 96]),         // week before MEET 1
    row('2028-11-05', '2028-11-11', [97, 112], [1, 144]),
    row('2028-11-12', '2028-11-18', [113, 128], [1, 144]),
    row('2028-11-19', '2028-11-25', [129, 144], [1, 144]),
    row('2028-11-26', '2028-12-02', [1, 144], [1, 144]),       // week before MEET 2
  ],
};

/**
 * Weekly and monthly focus for an edition on a local date. Earlier than the
 * season uses its opening assignments; later than the season keeps every
 * question in both windows.
 */
export function jbqBasicsFocus(edition: JbqBasicsEditionId, date: string): { week: JbqRange; month: JbqRange } {
  const rows = JBQ_BASICS_SCHEDULE[edition];
  if (date < rows[0].from) return { week: rows[0].week, month: rows[0].month };
  const current = rows.find(r => date >= r.from && date <= r.to);
  if (current) return { week: current.week, month: current.month };
  const all = JBQ_BASICS_QUESTION_RANGE[edition];
  return { week: all, month: all };
}
