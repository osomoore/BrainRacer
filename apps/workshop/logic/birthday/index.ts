/** Phaser-free birthday story content, feasibility rules, and per-player daily state. */
import type { BasicCheck, Check, Model, ReadingLevel, VariantId, WorkshopCatalog } from '../../core/types';
import { Rng } from '../../../../src/core/rng';
import { solve } from '../solver';
import { allPass, computeModel } from '../stats';

export interface BirthdayStage {
  id: string;
  title: string;
  text: string;
  success: string;
  checks: readonly Check[];
}

export interface BirthdayStory {
  id: string;
  title: string;
  intro: string;
  stages: readonly BirthdayStage[];
  ending: string;
  reward: {
    backgroundId: string;
    backgroundName: string;
    appearanceId: string;
    appearanceName: string;
    parentVariantId: VariantId;
  };
}

const stat = (id: string, min: number): BasicCheck => ({ kind: 'statMin', stat: id, min });
const tag = (value: string): BasicCheck => ({ kind: 'tag', tag: value });
const oneOf = (...options: BasicCheck[][]): Check => ({ kind: 'anyOf', options });
const stage = (id: string, title: string, text: string, success: string, ...checks: Check[]): BirthdayStage =>
  ({ id, title, text, success, checks });

/** Thresholds are checked as a set against one loadout, so solutions cannot swap gear between stages. */
export const BIRTHDAY_STORIES: readonly BirthdayStory[] = [
  {
    id: 'cinderella', title: 'Cinderella: A Night at the Palace',
    intro: 'Cinderella is ready for the royal ball, but she needs help getting there before the magic ends.',
    stages: [
      // magic 2, not 4: this is the cheapest story a New Reader can reach, and at 4 the `enlarge` wand needed a
      // second magic source on top, putting the whole story at 40 coins against the ~21 a player has earned by
      // their tenth win. At 2 the wand carries this stage alone and the story costs 22. The `enlarge` tag is
      // untouched - turning the pumpkin into a coach IS the scene. Measured in `birthdayPacing.test.ts`.
      stage('coach', 'A Pumpkin Coach', 'Use a wand that makes things bigger to turn the pumpkin into a carriage.', 'The pumpkin grows wheels and turns into a golden coach!', tag('enlarge'), stat('magic', 2)),
      stage('journey', 'Race to the Palace', 'Help Cinderella reach the palace in time.', 'Cinderella arrives before the clock strikes midnight.', oneOf([stat('speed', 6)], [stat('fly', 4)])),
      stage('ball', 'Join the Ball', 'Help Cinderella feel ready to dance.', 'The ballroom doors open, and the prince takes Cinderella’s hand.', stat('style', 6)),
    ],
    ending: 'Cinderella dances with the prince beneath a sky full of magical stars!',
    reward: { backgroundId: 'birthday.cinderella.palace', backgroundName: 'Royal Palace at Midnight', appearanceId: 'birthday.cinderella.gown', appearanceName: 'Midnight Ball Gown', parentVariantId: 'clothes.ballGown' },
  },
  {
    id: 'rapunzel', title: 'Rapunzel: The Tower in the Woods',
    intro: 'Rapunzel is waiting in an enchanted tower. Help her find a way out and reach the meadow.',
    stages: [
      stage('brambles', 'Through the Brambles', 'Cross the prickly garden safely.', 'The faery slips through the prickly branches.', oneOf([stat('fly', 4)], [stat('tough', 5)])),
      stage('window', 'The High Window', 'Reach Rapunzel’s high window.', 'Rapunzel waves as the faery reaches her window.', oneOf([stat('climb', 5)], [stat('fly', 6)])),
      stage('spell', 'Break the Spell', 'Open the enchanted way out.', 'The window opens, and Rapunzel can climb down at last!', tag('disenchant'), stat('magic', 4)),
    ],
    ending: 'Rapunzel steps into a sunny meadow filled with flowers!',
    reward: { backgroundId: 'birthday.rapunzel.tower', backgroundName: 'Rosevine Tower', appearanceId: 'birthday.rapunzel.wings', appearanceName: 'Rosevine Wings', parentVariantId: 'wings.butterfly' },
  },
  {
    id: 'snow-white', title: 'Snow White: The Sleeping Princess',
    intro: 'The dwarfs have found Snow White asleep beneath a spell. Help them wake her safely.',
    stages: [
      stage('cottage', 'Find the Cottage', 'Light the way through the dark woods.', 'The faery’s light shines on the cottage door.', stat('glow', 3)),
      stage('queen', 'Past the Queen', 'Hide among the leaves or move quietly past the queen.', 'The faery slips past the queen.', oneOf([stat('quiet', 6)], [tag('camo:leaf'), tag('natural')])),
      stage('spell', 'Wake Snow White', 'Break the sleeping enchantment.', 'The spell lifts, and Snow White opens her eyes.', tag('disenchant'), stat('magic', 4)),
    ],
    ending: 'Snow White wakes up, and the dwarfs cheer together!',
    reward: { backgroundId: 'birthday.snow-white.cottage', backgroundName: "Seven Dwarfs’ Woodland Cottage", appearanceId: 'birthday.snow-white.bonnet', appearanceName: 'Apple Blossom Bonnet', parentVariantId: 'head.leafBonnet' },
  },
  {
    id: 'sleeping-beauty', title: 'Sleeping Beauty: The Castle of Roses',
    intro: 'A sleeping kingdom is hidden behind a huge hedge of thorny roses. Help wake the castle.',
    stages: [
      stage('hedge', 'Across the Rose Hedge', 'Get through the hedge without getting hurt.', 'The faery makes it safely through the thorny roses.', oneOf([stat('fly', 4)], [stat('tough', 5)])),
      stage('entrance', 'The Enchanted Door', 'Break the spell on the castle entrance.', 'The enchantment breaks, and the castle gate swings open.', tag('disenchant'), stat('magic', 4)),
      stage('court', 'Wake the Court', 'Help everyone in the castle wake up.', 'The faery’s song wakes the whole castle.', tag('song:morning'), stat('song', 3)),
    ],
    ending: 'The whole castle wakes, and the thorny roses burst into bloom!',
    reward: { backgroundId: 'birthday.sleeping-beauty.castle', backgroundName: 'Castle of Sleeping Roses', appearanceId: 'birthday.sleeping-beauty.gown', appearanceName: 'Briar Rose Gown', parentVariantId: 'clothes.ballGown' },
  },
  {
    id: 'jack', title: 'Jack and the Beanstalk: The Giant’s Treasure',
    intro: 'Jack has found a giant’s castle in the clouds. Help him bring a special goose home.',
    stages: [
      stage('clouds', 'Up to the Clouds', 'Reach the kingdom above the clouds.', 'The faery reaches Jack above the clouds.', oneOf([stat('climb', 5)], [stat('fly', 6)])),
      stage('giant', 'Past the Giant', 'Sneak past the sleeping giant.', 'The sleeping giant keeps snoring while Jack slips by.', stat('quiet', 6)),
      stage('goose', 'Carry the Goose', 'Carry the goose safely back down.', 'The faery carries the goose safely back to Jack’s home.', stat('carry', 5)),
    ],
    ending: 'Jack gets home safely, and the goose lays a golden egg!',
    reward: { backgroundId: 'birthday.jack.clouds', backgroundName: 'Kingdom Above the Clouds', appearanceId: 'birthday.jack.wings', appearanceName: 'Golden Feather Wings', parentVariantId: 'wings.feathery' },
  },
  {
    id: 'hansel-gretel', title: 'Hansel and Gretel: The Gingerbread House',
    intro: 'Hansel and Gretel are trapped in a candy house. Help them find the door and escape.',
    stages: [
      stage('house', 'Find the Sweet House', 'Find the candy house in the dark woods.', 'A glow lights up the trail to the candy door.', stat('glow', 3)),
      stage('witch', 'A Sleepy Witch', 'Help the witch fall asleep.', 'The witch yawns and falls asleep.', tag('song:lullaby'), stat('song', 3)),
      stage('lock', 'The Locked Door', 'Open the lock so the children can get out.', 'The lock shrinks and drops off. The door is open!', tag('shrink'), stat('magic', 4)),
    ],
    ending: 'The children escape and follow their faery friend safely home!',
    reward: { backgroundId: 'birthday.hansel-gretel.glen', backgroundName: 'Gingerbread Glade', appearanceId: 'birthday.hansel-gretel.hat', appearanceName: 'Peppermint Pointy Hat', parentVariantId: 'head.pointyHat' },
  },
  {
    id: 'mermaid', title: 'The Little Mermaid: The Stolen Voice',
    intro: 'A sea witch has hidden the mermaid’s voice in an enchanted shell. Help get her voice back.',
    stages: [
      stage('grotto', 'To the Grotto', 'Reach the mermaid’s grotto under the sea.', 'The faery swims through the coral gate.', stat('swim', 5)),
      stage('cavern', 'Light the Cavern', 'Brighten the dark underwater cave.', 'The cavern lights up, and the enchanted shell glitters.', stat('glow', 3)),
      stage('shell', 'Open the Shell', 'Break the spell hiding the mermaid’s voice.', 'The shell opens and gives the mermaid her voice back.', tag('disenchant'), stat('magic', 4)),
      stage('song', 'Sing Together', 'Sing with the mermaid when her voice returns.', 'The mermaid and the faery sing as the fish swim closer.', stat('song', 3)),
    ],
    ending: 'The mermaid sings again as colorful fish dance around the grotto!',
    reward: { backgroundId: 'birthday.mermaid.coral-palace', backgroundName: 'Coral Palace', appearanceId: 'birthday.mermaid.dress', appearanceName: 'Pearl and Seashell Dress', parentVariantId: 'clothes.leafDress' },
  },
  {
    id: 'snow-queen', title: 'The Snow Queen: The Frozen Kingdom',
    intro: 'Gerda has reached the Snow Queen’s frozen palace. Help her bring Kai home.',
    stages: [
      stage('storm', 'Through the Snowstorm', 'Stay warm as you cross the snowy land.', 'Gerda and the faery reach the palace warm and safe.', stat('warmth', 5)),
      stage('door', 'Melt the Icy Door', 'Open the frozen entrance.', 'The ice melts away, and the door swings open.', tag('element:fire'), stat('magic', 3)),
      stage('kai', 'Remember Home', 'Remind Kai of home.', 'Kai hears the faery’s song and remembers Gerda.', tag('song:love'), stat('song', 3)),
    ],
    ending: 'Kai and Gerda hug, and spring flowers peek through the snow!',
    reward: { backgroundId: 'birthday.snow-queen.ice-palace', backgroundName: 'Aurora Ice Palace', appearanceId: 'birthday.snow-queen.dress', appearanceName: 'Aurora Winter Dress', parentVariantId: 'clothes.furCoat' },
  },
  {
    id: 'beauty-beast', title: 'Beauty and the Beast: The Enchanted Rose',
    intro: 'Belle has reached the castle just in time. Help her save the Beast before the last rose petal falls.',
    stages: [
      stage('castle', 'Reach the Castle', 'Get to the castle before time runs out.', 'Belle arrives with one petal still on the rose.', oneOf([stat('speed', 6)], [stat('fly', 4)])),
      stage('beast', 'Calm the Beast', 'Help the Beast feel calm.', 'The Beast hears the faery’s song and takes a quiet breath.', tag('song:love'), stat('song', 3)),
      stage('rose', 'Break the Rose Spell', 'Free the rose from its enchantment.', 'The rose shines as its enchantment breaks.', tag('disenchant'), stat('magic', 4)),
    ],
    ending: 'The Beast becomes a prince, and the garden fills with flowers!',
    reward: { backgroundId: 'birthday.beauty-beast.garden', backgroundName: 'Enchanted Rose Garden', appearanceId: 'birthday.beauty-beast.gown', appearanceName: 'Golden Rose Gown', parentVariantId: 'clothes.ballGown' },
  },
  {
    id: 'thumbelina', title: 'Thumbelina: The Kingdom of Flowers',
    intro: 'Thumbelina wants to visit the tiny flower people. Help her reach their celebration.',
    stages: [
      stage('lily', 'To the Lily Pad', 'Reach Thumbelina’s lily pad.', 'The faery reaches Thumbelina in the middle of the pond.', oneOf([stat('swim', 5)], [stat('fly', 4)])),
      stage('safety', 'Carry Thumbelina', 'Carry Thumbelina safely to the flowers.', 'The faery carries Thumbelina safely to the flowers.', stat('carry', 5)),
      stage('celebration', 'A Flower Celebration', 'Look your best for the flower people.', 'The flower people dance and give Thumbelina her new wings.', stat('style', 6)),
    ],
    ending: 'Thumbelina receives her own wings, and the flower kingdom celebrates!',
    reward: { backgroundId: 'birthday.thumbelina.flowers', backgroundName: 'Kingdom of Giant Flowers', appearanceId: 'birthday.thumbelina.wings', appearanceName: 'Rainbow Blossom Wings', parentVariantId: 'wings.butterfly' },
  },
];

export const BIRTHDAY_STORY_IDS = BIRTHDAY_STORIES.map(({ id }) => id);
export function getBirthdayStory(id: string): BirthdayStory | undefined { return BIRTHDAY_STORIES.find((story) => story.id === id); }
export function storyChecks(story: BirthdayStory): Check[] { return story.stages.flatMap(({ checks }) => [...checks]); }
export function isBirthdayStoryAchievable(story: BirthdayStory, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>): boolean {
  return !!solve(cat, storyChecks(story), unlocked, { stopAtFirst: true });
}
export function achievableBirthdayStories(cat: WorkshopCatalog, completedIds: readonly string[], unlocked: ReadonlySet<VariantId>): BirthdayStory[] {
  const completed = new Set(completedIds);
  return BIRTHDAY_STORIES.filter((story) => !completed.has(story.id) && isBirthdayStoryAchievable(story, cat, unlocked));
}
export function birthdayStagePasses(story: BirthdayStory, stageId: string, cat: WorkshopCatalog, model: Model): boolean {
  const target = story.stages.find(({ id }) => id === stageId);
  return !!target && allPass(target.checks, computeModel(cat, model));
}
/** Run-facing alias: evaluate a stage using the one frozen loadout for the whole story. */
export function storyPassesStage(story: BirthdayStory, stageId: string, model: Model, cat: WorkshopCatalog): boolean {
  return birthdayStagePasses(story, stageId, cat, model);
}

export interface BirthdayState {
  dayKey: string;
  ordinaryWinsToday: number;
  assignedStoryId: string | null;
  announcementPendingStoryId: string | null;
  lastCompletedDayKey: string | null;
  completedStoryIds: string[];
}
export type BirthdayStateInput = Partial<BirthdayState> | null | undefined;

export function birthdayDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function createBirthdayState(now = new Date()): BirthdayState {
  return { dayKey: birthdayDayKey(now), ordinaryWinsToday: 0, assignedStoryId: null,
    announcementPendingStoryId: null, lastCompletedDayKey: null, completedStoryIds: [] };
}
export function normalizeBirthdayState(raw: unknown, now = new Date()): BirthdayState {
  const base = createBirthdayState(now);
  if (!raw || typeof raw !== 'object') return base;
  const value = raw as BirthdayStateInput;
  const validId = (id: unknown): id is string => typeof id === 'string' && !!getBirthdayStory(id);
  const sourceDay = typeof value?.dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.dayKey) ? value.dayKey : base.dayKey;
  const today = base.dayKey;
  return {
    dayKey: today,
    ordinaryWinsToday: sourceDay === today && Number.isFinite(value?.ordinaryWinsToday)
      ? Math.max(0, Math.floor(value!.ordinaryWinsToday!)) : 0,
    assignedStoryId: validId(value?.assignedStoryId) ? value!.assignedStoryId! : null,
    announcementPendingStoryId: validId(value?.announcementPendingStoryId)
      && value?.announcementPendingStoryId === value?.assignedStoryId ? value.announcementPendingStoryId : null,
    lastCompletedDayKey: typeof value?.lastCompletedDayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.lastCompletedDayKey)
      ? value.lastCompletedDayKey : null,
    completedStoryIds: Array.isArray(value?.completedStoryIds)
      ? [...new Set(value!.completedStoryIds!.filter(validId))] : [],
  };
}

/** Reconcile two copies of a profile without losing a completed story or restoring its assignment. */
export function mergeBirthdayStates(older: BirthdayState, newer: BirthdayState): BirthdayState {
  const completedStoryIds = [...new Set([...newer.completedStoryIds, ...older.completedStoryIds])];
  const completed = new Set(completedStoryIds);
  const candidate = newer.assignedStoryId ?? older.assignedStoryId;
  const assignedStoryId = candidate && !completed.has(candidate) ? candidate : null;
  const pending = newer.assignedStoryId ? newer.announcementPendingStoryId : older.announcementPendingStoryId;
  const daily = older.dayKey > newer.dayKey ? older : newer;
  const ordinaryWinsToday = older.dayKey === newer.dayKey
    ? Math.max(older.ordinaryWinsToday, newer.ordinaryWinsToday) : daily.ordinaryWinsToday;
  const latestCompletion = (older.lastCompletedDayKey ?? '') > (newer.lastCompletedDayKey ?? '')
    ? older.lastCompletedDayKey : newer.lastCompletedDayKey;
  return {
    dayKey: daily.dayKey,
    ordinaryWinsToday,
    assignedStoryId,
    announcementPendingStoryId: pending === assignedStoryId ? pending : null,
    lastCompletedDayKey: latestCompletion,
    completedStoryIds,
  };
}

export type BirthdayPicker = (candidateCount: number) => number;
const defaultPicker: BirthdayPicker = (count) => new Rng(Date.now() >>> 0).int(0, count - 1);

function tryAssign(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now: Date, pick: BirthdayPicker): BirthdayState {
  const dayKey = birthdayDayKey(now);
  const normalized = normalizeBirthdayState(state, now);
  if (normalized.assignedStoryId || normalized.ordinaryWinsToday < 3 || normalized.lastCompletedDayKey === dayKey) return normalized;
  const candidates = achievableBirthdayStories(cat, normalized.completedStoryIds, unlocked);
  if (!candidates.length) return normalized;
  const n = Math.max(0, Math.min(candidates.length - 1, Math.floor(pick(candidates.length))));
  const storyId = candidates[n].id;
  return { ...normalized, assignedStoryId: storyId, announcementPendingStoryId: storyId };
}

/** Count one successful ordinary challenge and assign a birthday if eligible and feasible. */
export function recordOrdinaryWin(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now = new Date(), pick: BirthdayPicker = defaultPicker): BirthdayState {
  const normalized = normalizeBirthdayState(state, now);
  const next = { ...normalized, ordinaryWinsToday: normalized.ordinaryWinsToday + 1 };
  return tryAssign(next, cat, unlocked, now, pick);
}
/** Recheck after new equipment is unlocked. No win is added. */
export function reevaluateBirthday(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now = new Date(), pick: BirthdayPicker = defaultPicker): BirthdayState {
  return tryAssign(state, cat, unlocked, now, pick);
}
/** Admin Mode opens all gear, so its review sequence can use catalog order without a daily gate. */
export function queueAdminBirthday(state: BirthdayState): BirthdayState {
  if (state.assignedStoryId) return state;
  const story = BIRTHDAY_STORIES.find(({ id }) => !state.completedStoryIds.includes(id));
  return story ? { ...state, assignedStoryId: story.id, announcementPendingStoryId: story.id } : state;
}

export type BirthdayWaitReason = 'soon' | 'doneToday' | 'allDone';

/**
 * Why there is no Birthday Test to play right now. The button is always shown, so tapping it has to explain
 * itself rather than doing nothing - a child cannot tell "not yet" from "broken".
 */
export function birthdayWaitReason(state: BirthdayState, now = new Date()): BirthdayWaitReason {
  if (state.completedStoryIds.length >= BIRTHDAY_STORIES.length) return 'allDone';
  return state.lastCompletedDayKey === birthdayDayKey(now) ? 'doneToday' : 'soon';
}

/**
 * Wording per reading level (1 = New Reader). Short sentences and common words at level 1; level 3 carries the
 * fuller phrasing. Shown in a single-button panel, so each line stands alone with no surrounding context.
 */
export const BIRTHDAY_WAIT_TEXT: Readonly<Record<BirthdayWaitReason, Readonly<Record<ReadingLevel, string>>>> = {
  soon: {
    1: 'Your birthday is coming!\nPass tests. Buy station things.',
    2: 'Pass more tests and buy more\nthings at the stations.',
    3: 'Pass more tests and buy things at the stations.\nA birthday opens when your gear can finish a story.',
  },
  doneToday: {
    1: 'You had your birthday today.\nCome back tomorrow!',
    2: 'Your birthday already happened today.\nCome back tomorrow!',
    3: 'Your birthday already happened today.\nCome back tomorrow for the next one!',
  },
  allDone: {
    1: 'You did every birthday!\nGreat work.',
    2: 'You finished every birthday story!',
    3: 'You have finished every birthday story. Well done!',
  },
};

export function birthdayWaitMessage(state: BirthdayState, reading: ReadingLevel = 2, now = new Date()): string {
  return BIRTHDAY_WAIT_TEXT[birthdayWaitReason(state, now)][reading];
}

export function consumeBirthdayAnnouncement(state: BirthdayState): { state: BirthdayState; storyId: string | null } {
  const storyId = state.announcementPendingStoryId;
  return { state: storyId ? { ...state, announcementPendingStoryId: null } : state, storyId };
}
/** A failed run leaves all state unchanged. A matching successful assignment grants both reward IDs once. */
export function completeBirthday(state: BirthdayState, storyId: string, now = new Date()): { state: BirthdayState; rewardIds: string[] } {
  if (state.assignedStoryId !== storyId) return { state, rewardIds: [] };
  const story = getBirthdayStory(storyId);
  if (!story) return { state, rewardIds: [] };
  const completed = new Set(state.completedStoryIds);
  const alreadyCompleted = completed.has(storyId);
  completed.add(storyId);
  return {
    state: { ...state, assignedStoryId: null, announcementPendingStoryId: null,
      lastCompletedDayKey: birthdayDayKey(now), completedStoryIds: [...completed] },
    rewardIds: alreadyCompleted ? [] : [story.reward.backgroundId, story.reward.appearanceId],
  };
}
