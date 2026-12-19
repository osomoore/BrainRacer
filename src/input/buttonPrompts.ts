import { useFireTvRemote } from '../config/quizCruisers';
import type { AnswerSlot } from '../core/types';
import { KEY_TABLES, type KeyLayout } from './keyboardMap';
/** Controller identification and face-letter mapping are shared with the other apps (Adventure Workshop etc.). */
export { ANSWER_POSITIONS, faceButton, faceLetter, identifyController, xboxFaceLetter, type FacePosition } from '../../shared/ui/menu/promptMapping';
const KEY_SYMBOLS: Readonly<Record<string, string>> = { Comma: ',', Period: '.', Slash: '/' };

export function keyboardAnswerLabel(layout: KeyLayout, slot: AnswerSlot): string {
  if (useFireTvRemote && layout === 'right') return ['?', '?', '?', '?'][slot];
  const code = KEY_TABLES[layout].answers[slot];
  return KEY_SYMBOLS[code] ?? code.replace(/^(?:Digit|Key)/, '');
}

/** Key-cap label of the vehicle-switch / ride-the-boss key (same action as pad B and the touch action button). */
export function keyboardTransferLabel(layout: KeyLayout): string {
  if (useFireTvRemote && layout === 'right') return 'OK';
  const code = KEY_TABLES[layout].transfer;
  return KEY_SYMBOLS[code] ?? code.replace(/^(?:Digit|Key)/, '');
}
