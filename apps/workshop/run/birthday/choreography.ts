export interface StoryChoreography {
  readonly castX: readonly [number, number];
  readonly actor2X?: number;
  readonly actor2Y?: number;
  readonly actorY?: number;
  readonly action: 'grow' | 'roll' | 'dance' | 'climb' | 'sneak' | 'wake' | 'carry' | 'lull' | 'free' | 'swim' | 'sing' | 'melt' | 'reveal' | 'bloom';
}

const plans: Record<string, Record<string, StoryChoreography>> = {
  cinderella: {
    coach: { castX: [0.53, 0.78], action: 'grow' }, journey: { castX: [0.47, 0.77], action: 'roll' }, ball: { castX: [0.55, 0.73], action: 'dance' },
  },
  rapunzel: {
    brambles: { castX: [0.52, 0.78], action: 'sneak' }, window: { castX: [0.73, 0.86], actorY: 0.47, action: 'climb' }, spell: { castX: [0.71, 0.84], actorY: 0.47, action: 'free' },
  },
  'snow-white': {
    cottage: { castX: [0.46, 0.78], action: 'sneak' }, queen: { castX: [0.65, 0.48], actor2X: 0.80, actor2Y: 0.68, action: 'sneak' }, spell: { castX: [0.55, 0.75], action: 'wake' },
  },
  'sleeping-beauty': {
    hedge: { castX: [0.50, 0.79], action: 'climb' }, entrance: { castX: [0.52, 0.78], action: 'melt' }, court: { castX: [0.52, 0.70], actor2X: 0.77, action: 'sing' },
  },
  jack: {
    clouds: { castX: [0.75, 0.82], actorY: 0.33, action: 'climb' }, giant: { castX: [0.46, 0.75], action: 'sneak' }, goose: { castX: [0.78, 0.55], action: 'carry' },
  },
  'hansel-gretel': {
    house: { castX: [0.49, 0.78], action: 'sneak' }, witch: { castX: [0.50, 0.58], action: 'lull' }, lock: { castX: [0.56, 0.71], actor2X: 0.78, action: 'free' },
  },
  mermaid: {
    grotto: { castX: [0.53, 0.76], action: 'swim' }, cavern: { castX: [0.54, 0.72], action: 'bloom' }, shell: { castX: [0.83, 0.74], action: 'free' },
  },
  'snow-queen': {
    storm: { castX: [0.48, 0.74], action: 'sneak' }, door: { castX: [0.53, 0.77], action: 'melt' }, kai: { castX: [0.53, 0.68], actor2X: 0.77, action: 'sing' },
  },
  'beauty-beast': {
    castle: { castX: [0.48, 0.76], action: 'sneak' }, beast: { castX: [0.52, 0.71], actor2X: 0.78, action: 'lull' }, rose: { castX: [0.54, 0.70], actor2X: 0.77, action: 'reveal' },
  },
  thumbelina: {
    lily: { castX: [0.52, 0.76], actor2X: 0.73, actor2Y: 0.65, action: 'swim' }, safety: { castX: [0.51, 0.72], actor2X: 0.75, actor2Y: 0.69, action: 'carry' }, celebration: { castX: [0.54, 0.67], actor2X: 0.77, action: 'dance' },
  },
};

export function birthdayChoreography(story: string, stage: string): StoryChoreography {
  return plans[story]?.[stage] ?? { castX: [0.5, 0.75], action: 'bloom' };
}
