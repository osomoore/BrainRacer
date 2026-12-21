/**
 * Pure text formatting for the HUD's one bottom line (docs/NUMBER_RANCH.md, HUD decision 20):
 * `X+Y=Z <town icon> n/capacity <coin icon> wallet`. Unfilled operand/answer slots read `?`.
 */
import type { Op } from '../logic/types';

export const TOWN_ICON = '\u{1F3E0}'; // house — stands in for "corral trip" capacity
export const COIN_ICON = '\u{1FA99}'; // coin — wallet

function opSymbol(op: Op): string {
  return op === 'add' ? '+' : op === 'subtract' ? '−' : '×';
}

function show(n: number | null): string {
  return n === null ? '?' : String(n);
}

export function formatBottomLine(
  op: Op,
  a: number | null,
  b: number | null,
  answer: number | null,
  bankedCount: number,
  capacity: number,
  wallet: number,
): string {
  return `${show(a)}${opSymbol(op)}${show(b)}=${show(answer)} ${TOWN_ICON} ${bankedCount}/${capacity} ${COIN_ICON} ${wallet}`;
}
