import type { GardenEdition } from './editions';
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
  edition: GardenEdition,
): GardenPanel {
  const pages = [
    {
      title: edition.basics ? `Welcome to ${edition.label} Garden` : 'Welcome to JBQ Garden',
      body: 'Grow a garden by answering Bible quiz questions. Pick a region, then choose a flower, bush, or tree question to see what you can do.',
    },
    {
      title: 'Plant and grow',
      body: 'Choose a wild plot to plant a seedling. Water it on a later day to help it grow or restore it if it has wilted. To move ahead now, press the Advance Day clock button.',
    },
    {
      title: 'Care for your plants',
      body: 'Water each plant once per garden day. Any cultivated plant can wilt when a new day starts, even if you just watered it. Tap the Wilted button to find plants that need help.',
    },
    {
      title: 'Garden days',
      body: 'A new day comes with the local calendar, or tap the clock button to advance a day. Some plants may wilt each day, so visit your garden and give them water.',
    },
    {
      title: 'Sparkles and features',
      body: edition.basics ? 'In Questions & Study, choose Week, Month, All, or None under Focus Range. Answer a question to clear its sparkle for this visit. Fill a region with healthy plants to unlock its garden feature.' : 'In Questions & Study, turn on Focus for the point levels you want to practice and choose Week, Month, All, or None. Answer a question to clear its sparkle for this visit. Fill a region with healthy plants to unlock its garden feature.',
    },
    {
      title: 'Collect and plant seeds',
      body: edition.basics ? 'Water a healthy mature plant on three different days to add a seed to your pouch. The three pips show your progress. Plant any type of seed on any question, so your favorite flowers, bushes, and trees can grow anywhere on the island.' : 'Water a healthy mature plant on three different days to add a seed to your pouch. The three pips show your progress. Plant any type of seed on any enabled question, so your favorite roses and trees can grow anywhere on the island.',
    },
  ];
  const current = Math.max(0, Math.min(pages.length - 1, Math.floor(page)));
  const choices: GardenChoice[] = [];
  if (current < pages.length - 1) {
    choices.push({ id: 'help-next', label: 'Next', action: () => goTo(current + 1), tone: 'accent' });
  }
  choices.push({ id: 'help-dismiss', label: 'Dismiss', action: done });

  return {
    id: 'garden-help',
    title: pages[current].title,
    caption: `GARDEN GUIDE  ·  ${current + 1} OF ${pages.length}`,
    body: pages[current].body,
    choices,
    hideClose: true,
    onBack: done,
  };
}
