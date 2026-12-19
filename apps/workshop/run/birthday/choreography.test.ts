import { describe, expect, it } from 'vitest';
import { birthdayChoreography } from './choreography';

describe('birthday storyboards', () => {
  it.each([
    ['cinderella', 'coach', 'grow'], ['cinderella', 'journey', 'roll'], ['cinderella', 'ball', 'dance'],
    ['rapunzel', 'brambles', 'sneak'], ['rapunzel', 'window', 'climb'], ['rapunzel', 'spell', 'free'],
    ['snow-white', 'cottage', 'sneak'], ['snow-white', 'queen', 'sneak'], ['snow-white', 'spell', 'wake'],
    ['sleeping-beauty', 'hedge', 'climb'], ['sleeping-beauty', 'entrance', 'melt'], ['sleeping-beauty', 'court', 'sing'],
    ['jack', 'clouds', 'climb'], ['jack', 'giant', 'sneak'], ['jack', 'goose', 'carry'],
    ['hansel-gretel', 'house', 'sneak'], ['hansel-gretel', 'witch', 'lull'], ['hansel-gretel', 'lock', 'free'],
    ['mermaid', 'grotto', 'swim'], ['mermaid', 'cavern', 'bloom'], ['mermaid', 'shell', 'free'],
    ['snow-queen', 'storm', 'sneak'], ['snow-queen', 'door', 'melt'], ['snow-queen', 'kai', 'sing'],
    ['beauty-beast', 'castle', 'sneak'], ['beauty-beast', 'beast', 'lull'], ['beauty-beast', 'rose', 'reveal'],
    ['thumbelina', 'lily', 'swim'], ['thumbelina', 'safety', 'carry'], ['thumbelina', 'celebration', 'dance'],
  ] as const)('%s / %s choreographs %s', (story, stage, action) => {
    expect(birthdayChoreography(story, stage).action).toBe(action);
  });
});
