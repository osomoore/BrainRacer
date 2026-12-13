import type { FacetId, ScenarioId } from '../../core/types';

export interface FaerySceneNote {
  scene: string;
  success: Record<FacetId, string>;
  failure: Record<FacetId, string>;
}

const note = (scene: string, facet: string, success: string, failure: string): FaerySceneNote => ({
  scene, success: { [facet]: success }, failure: { [facet]: failure },
});

/** Temporary art and animation directions for all Faery Tale run scenes. */
export const FAERY_SCENE_NOTES: Readonly<Record<ScenarioId, FaerySceneNote>> = {
  thornHedge: {
    scene: 'Side view. A green path runs through a friendly thorn hedge; the gap rises with each level.',
    success: { 'thornHedge.over': 'The faery floats over the hedge in a soft sparkle.', 'thornHedge.push': 'The faery pushes through and lands safely.' },
    failure: { 'thornHedge.over': 'The faery taps the hedge and bounces back gently.', 'thornHedge.push': 'The faery bumps the hedge and lands softly.' },
  },
  frozenDoor: note('Side view. A little wooden door is sealed in blue ice.', 'frozenDoor.melt', 'Warm light melts the ice into a small puddle.', 'The wand sparkles, but the ice stays in place.'),
  palaceBall: {
    scene: 'Side view. A clock overlooks the palace entrance. An amber spotlight warms the ballroom floor.',
    success: {
      'palaceBall.arrive': 'The faery runs or flies through the gate before midnight.',
      'palaceBall.style': 'The faery twirls as guests clap along.',
      'palaceBall.slipper': 'Light sparkles around the faery’s glass slippers and the matching display.',
    },
    failure: {
      'palaceBall.arrive': 'The clock strikes midnight with the faery still outside the gate.',
      'palaceBall.style': 'The faery gives the guests a shy curtsey.',
      'palaceBall.slipper': 'The faery tries a step, but the display slipper does not match.',
    },
  },
  mouseDoor: note('Side view. A mouse waits beside a tiny round door in a tree.', 'mouseDoor.shrink', 'The mouse slips through the door and waves.', 'The mouse tries the door, then gives a puzzled look.'),
  rainyWalk: {
    scene: 'Side view. A path crosses a green meadow in a gentle rain.',
    success: { 'rainyWalk.warm': 'The faery walks on, warm and smiling.', 'rainyWalk.dry': 'The faery keeps walking under the rain.' },
    failure: { 'rainyWalk.warm': 'The faery shivers a little and hurries to a leafy nook.', 'rainyWalk.dry': 'The faery pauses as rain falls on the path.' },
  },
  bigBadWind: note('Side view. A breezy hill has flowers and round clouds.', 'bigBadWind.calm', 'The gust fades and the flowers stand up again.', 'The faery leans into the breeze and slides back a step.'),
  sunnyMeadow: note('Side view. A sunny meadow glows with flowers and a little shade tree.', 'sunnyMeadow.cool', 'The faery rests in the shade and smiles.', 'The faery fans herself and takes a short rest.'),
  darkWood: note('Side view. A safe forest path winds between tall trees at dusk.', 'darkWood.light', 'A soft glow lights the path and fireflies dance.', 'The faery pauses until the path is easier to see.'),
  frogPond: note('Side view. A cheerful frog sits on a lily pad beside a calm pond.', 'frogPond.spell', 'The frog gives a happy hop into the pond.', 'The frog blinks, then waits by the lily pad.'),
  tallTower: note('Side view. A tall round tower has a window near the roof.', 'tallTower.up', 'The faery reaches the window and waves.', 'The faery tries the wall, then lands softly on the grass.'),
  trollBridge: note('Side view. A small friendly troll guards a wooden bridge over a stream.', 'trollBridge.past', 'The troll smiles and lets the faery cross.', 'The troll asks for one more song or a quieter step.'),
  beanstalk: note('Side view. A green beanstalk winds up past soft clouds.', 'beanstalk.grow', 'The beanstalk grows and the faery climbs safely.', 'The beanstalk gives a little wiggle, then waits.'),
  piedPiper: note('Side view. Mice peek out of cozy doors along a village lane.', 'piedPiper.tune', 'The mice follow the tune in a neat little line.', 'The mice listen, then peek out again.'),
  pumpkinCoach: note('Side view. A round pumpkin rests beside a village road.', 'pumpkinCoach.grow', 'The pumpkin grows into a bright coach with wheels.', 'The pumpkin glows but stays small for now.'),
  strawToGold: note('Side view. A bundle of straw sits beside a spinning wheel.', 'strawToGold.spin', 'The straw turns into a pile of shining gold.', 'The wheel spins, but the straw stays straw.'),
};
