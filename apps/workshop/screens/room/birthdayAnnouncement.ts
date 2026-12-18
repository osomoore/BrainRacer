import type { PaneContext } from '../../core/runtime';
import { consumeBirthdayAnnouncement } from '../../logic/birthday';
import { Confirm } from '../../ui/Confirm';

export function openBirthdayAnnouncement(ctx: PaneContext, onClose: () => void): Confirm | undefined {
  if (ctx.workshop !== 'faery' || ctx.adminMode) return undefined;
  const save = ctx.save();
  const progress = save.workshops.faery;
  if (!progress?.birthday) return undefined;
  const { state, storyId } = consumeBirthdayAnnouncement(progress.birthday);
  if (!storyId) return undefined;
  ctx.commit({ ...save, workshops: { ...save.workshops, faery: { ...progress, birthday: state } } });
  ctx.audio.sting('unlock');
  ctx.audio.sfx('cheer');
  const { w, h } = ctx.size;
  return new Confirm(ctx.scene, {
    cx: w / 2, cy: h / 2, w: Math.min(940, w - 70),
    text: 'Happy Birthday!\nA Birthday Test is ready in your room.',
    yes: 'Hooray!', single: true, audio: ctx.audio, touch: ctx.input.touch, depth: 800, onYes: onClose,
  });
}
