/** Reading-level chooser shared by the newProfile and reading screens: three big buttons with a sample sentence. */
import type { PaneContext } from '../../core/runtime';
import { READING_LEVELS, type ReadingLevel } from '../../core/types';
import { READING_LABEL } from '../../content/readingLevels';
import { Button } from '../../ui/Button';
import { readingSamples } from './samples';

const COLORS_BY_LEVEL: Record<ReadingLevel, number> = { 1: 0xbfe3ff, 2: 0xffe08a, 3: 0xffb08a };

export function buildLevelPicker(ctx: PaneContext, onPick: (l: ReadingLevel) => void): Button[] {
  const { w } = ctx.size;
  const wide = ctx.layout === 'wide';
  const samples = readingSamples(ctx.profileId ? ctx.save().lastWorkshop : undefined);
  return READING_LEVELS.map((level, i) => new Button(ctx.scene, {
    x: wide ? w / 2 + (i - (READING_LEVELS.length - 1) / 2) * 560 : w / 2,
    y: wide ? 560 : 264 + i * 184,
    w: wide ? 520 : Math.min(880, w - 60),
    h: wide ? 520 : 160,
    label: READING_LABEL[level],
    sub: samples[level],
    fontSize: wide ? 72 : 58,
    color: COLORS_BY_LEVEL[level],
    onClick: () => onPick(level),
  }));
}
