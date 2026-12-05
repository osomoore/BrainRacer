import type { GardenChoice, GardenPanel } from './GardenHudScene';

/**
 * A short, child-facing guide for JBQ Garden. The HUD owns rendering and input;
 * callers own page state and decide what `done` should do (onboarding can open
 * the play mode picker, while the menu button can return to the menu).
 */
export function gardenHelpPanel(
  page: number,
  goTo: (page: number) => void,
  done: () => void,
  onboarding: boolean,
): GardenPanel {
  const pages = [
    {
      title: 'Welcome to JBQ Garden',
      body: 'Grow a garden by answering Bible quiz questions. Pick a region, then choose a flower, bush, or tree question to see what you can do.',
    },
    {
      title: 'Plant and grow',
      body: 'Choose a wild plot to plant a seedling. Water it on a later day to help it grow. In Quiz mode, answer correctly to finish each task.',
    },
    {
      title: 'Care for your plants',
      body: 'Water each plant once per garden day. A plant left without care for 3 days may wilt. Tap the Wilted button to find plants that need help.',
    },
    {
      title: 'Garden days',
      body: 'A new day comes with the local calendar, or tap the clock button to advance a day. Some plants may wilt each day, so visit your garden and give them water.',
    },
    {
      title: 'Sparkles and features',
      body: 'In Settings → Config, choose Weekly Focus or Monthly Focus to make practice questions sparkle. Answer them to clear their sparkle for this visit. Fill a region with healthy plants to unlock its garden feature.',
    },
    {
      title: 'Collect and plant seeds',
      body: 'Water a mature plant on two different days to make seeds ready. Choose Collect Seeds, then use a seed on another question with the same point value. Your seeds can be planted again!',
    },
  ];
  const current = Math.max(0, Math.min(pages.length - 1, Math.floor(page)));
  const isFirst = current === 0;
  const isLast = current === pages.length - 1;
  const choices: GardenChoice[] = [];

  if (!isFirst) choices.push({ id: 'help-previous', label: 'Back a page', action: () => goTo(current - 1) });
  if (isLast) {
    choices.push({
      id: 'help-done',
      label: onboarding ? 'Choose play mode' : 'Back to menu',
      action: done,
      tone: 'accent',
    });
  } else {
    choices.push({ id: 'help-next', label: 'Next', action: () => goTo(current + 1), tone: 'accent' });
    if (isFirst) choices.push({ id: 'help-skip', label: onboarding ? 'Skip to play mode' : 'Back to menu', action: done });
  }

  return {
    id: 'garden-help',
    title: pages[current].title,
    caption: `GARDEN GUIDE  ·  ${current + 1} OF ${pages.length}`,
    body: pages[current].body,
    choices,
    onBack: isFirst ? done : () => goTo(current - 1),
  };
}
