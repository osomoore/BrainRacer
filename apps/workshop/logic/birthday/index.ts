/** Phaser-free birthday story content, feasibility rules, and per-player daily state. */
import type { BasicCheck, Check, Model, ReadingLevel, VariantId, WorkshopCatalog } from '../../core/types';
import { solve } from '../solver';
import { allPass, computeModel, partTag } from '../stats';
import { aspectOrder } from '../aspects';
import { priceOf } from '../shop';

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
  /** Whole-story equipment direction, independent of any single stage or current loadout. */
  gearHint: string;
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
      // The Enlarge wand can grow the coach by itself, keeping the first birthday within an early player's budget.
      stage('coach', 'A Pumpkin Coach', 'Use the Enlarge wand to turn the pumpkin into a coach.', 'The pumpkin grows wheels and turns into a golden coach!', tag('enlarge')),
      stage('journey', 'Race to the Palace', 'Get there before midnight. Try quick shoes or fly with Wind and fast wings.', 'Cinderella arrives before the clock strikes midnight.', oneOf([stat('speed', 6)], [stat('fly', 4)])),
      stage('ball', 'Join the Ball', 'Dress for dancing. Try a Ball Gown or fancy wings and shoes.', 'The ballroom doors open, and the prince takes Cinderella’s hand.', stat('style', 6)),
    ],
    ending: 'Cinderella dances with the prince beneath a sky full of magical stars!',
    gearHint: 'A growing wand, quick gear, and something fancy for the ball can help.',
    reward: { backgroundId: 'birthday.cinderella.palace', backgroundName: 'Royal Palace at Midnight', appearanceId: 'birthday.cinderella.gown', appearanceName: 'Midnight Ball Gown', parentVariantId: 'clothes.ballGown' },
  },
  {
    id: 'rapunzel', title: 'Rapunzel: The Tower in the Woods',
    intro: 'Rapunzel is waiting in an enchanted tower. Help her find a way out and reach the meadow.',
    stages: [
      stage('brambles', 'Through the Brambles', 'Fly over the brambles or wear sturdy gear like Bark Armor to push through.', 'The faery slips past the prickly branches.', oneOf([stat('fly', 4)], [stat('tough', 5)])),
      stage('window', 'The High Window', 'Reach Rapunzel with Climbing Boots, or fly there with Wind and fast wings.', 'Rapunzel waves as the faery reaches her window.', oneOf([stat('climb', 5)], [tag('element:wind'), stat('fly', 5)])),
      stage('spell', 'Break the Spell', 'Light the hidden latch with a bright lantern. Bring Disenchant to open it.', 'The window opens, and Rapunzel can climb down at last!', tag('disenchant'), stat('glow', 3)),
    ],
    ending: 'Rapunzel steps into a sunny meadow filled with flowers!', gearHint: 'Find a way up the tower. Bring a light for the latch and a wand that breaks spells.',
    reward: { backgroundId: 'birthday.rapunzel.tower', backgroundName: 'Rosevine Tower', appearanceId: 'birthday.rapunzel.wings', appearanceName: 'Rosevine Wings', parentVariantId: 'wings.butterfly' },
  },
  {
    id: 'snow-white', title: 'Snow White: The Sleeping Princess',
    intro: 'The dwarfs have found Snow White asleep beneath a spell. Help them wake her safely.',
    stages: [
      stage('cottage', 'Find the Cottage', 'Bring a light for the dark woods. Try Moon Beam, or Fire and Glow Moss.', 'The faery’s light shines on the cottage door.', stat('glow', 3)),
      stage('queen', 'Sneak Past the Queen', 'Blend in with a Leaf Bonnet or try Feathery Wings and quiet footsteps.', 'The faery slips past the queen.', oneOf([stat('quiet', 6)], [tag(partTag('head.leafBonnet'))])),
      stage('spell', 'Wake Snow White', 'Use the Disenchant wand to lift Snow White’s sleeping spell.', 'The spell lifts, and Snow White opens her eyes.', tag('disenchant')),
    ],
    ending: 'Snow White wakes up, and the dwarfs cheer together!', gearHint: 'Bring a light, a way to hide or move quietly, and a wand that can break spells.',
    reward: { backgroundId: 'birthday.snow-white.cottage', backgroundName: "Seven Dwarfs’ Woodland Cottage", appearanceId: 'birthday.snow-white.bonnet', appearanceName: 'Apple Blossom Bonnet', parentVariantId: 'head.leafBonnet' },
  },
  {
    id: 'sleeping-beauty', title: 'Sleeping Beauty: The Castle of Roses',
    intro: 'A sleeping kingdom is hidden behind a huge hedge of thorny roses. Help wake the castle.',
    stages: [
      stage('hedge', 'Across the Rose Hedge', 'Fly over the roses or wear Bark Armor to get past the thorns.', 'The faery makes it safely past the thorny roses.', oneOf([stat('fly', 4)], [stat('tough', 5)])),
      stage('entrance', 'The Enchanted Door', 'Use the Disenchant wand to release the castle gate.', 'The enchantment breaks, and the castle gate swings open.', tag('disenchant')),
      stage('court', 'Wake the Court', 'Sing Morning Song to wake everyone in the castle.', 'The faery’s song wakes the whole castle.', tag('song:morning')),
    ],
    ending: 'The whole castle wakes, and the thorny roses burst into bloom!', gearHint: 'Build flight or toughness, bring a spell-breaking wand, and learn the morning song.',
    reward: { backgroundId: 'birthday.sleeping-beauty.castle', backgroundName: 'Castle of Sleeping Roses', appearanceId: 'birthday.sleeping-beauty.gown', appearanceName: 'Briar Rose Gown', parentVariantId: 'clothes.ballGown' },
  },
  {
    id: 'jack', title: 'Jack and the Beanstalk: The Giant’s Treasure',
    intro: 'Jack has found a giant’s castle in the clouds. Help him bring a special goose home.',
    stages: [
      stage('clouds', 'Up to the Clouds', 'Use Climbing Boots or bring enough lift to fly above the clouds.', 'The faery reaches Jack above the clouds.', oneOf([stat('climb', 5)], [stat('fly', 6)])),
      stage('giant', 'Past the Giant', 'Tiptoe past the giant. Feathery Wings, a Leaf Bonnet or a Shadow Cloak can help.', 'The giant keeps snoring while Jack slips by.', stat('quiet', 6)),
      stage('goose', 'Carry the Goose', 'Bring a Picnic Basket, or use Earth with Working Song to carry the goose.', 'The faery carries the goose safely back to Jack’s home.', stat('carry', 5)),
    ],
    ending: 'Jack gets home safely, and the goose lays a golden egg!', gearHint: 'Climb or fly high, wear something quiet, and bring help carrying a heavy goose.',
    reward: { backgroundId: 'birthday.jack.clouds', backgroundName: 'Kingdom Above the Clouds', appearanceId: 'birthday.jack.wings', appearanceName: 'Golden Feather Wings', parentVariantId: 'wings.feathery' },
  },
  {
    id: 'hansel-gretel', title: 'Hansel and Gretel: The Gingerbread House',
    intro: 'Hansel and Gretel need your help to escape the witch’s gingerbread house.',
    stages: [
      stage('house', 'Find the Sweet House', 'Light the trail with a bright lantern, or bring Fire and Glow Moss.', 'Your light reveals the trail to the gingerbread house.', stat('glow', 3)),
      stage('witch', 'A Sleepy Witch', 'Sing Lullaby to help the witch fall asleep.', 'The witch yawns and falls asleep.', tag('song:lullaby')),
      stage('lock', 'The Locked Door', 'Use the Shrink wand to make the lock drop off the door.', 'The lock shrinks and drops off. The door is open!', tag('shrink')),
    ],
    ending: 'The children escape and follow their faery friend safely home!', gearHint: 'Bring a light, learn a lullaby, and bring a wand that can shrink things.',
    reward: { backgroundId: 'birthday.hansel-gretel.glen', backgroundName: 'Gingerbread Glade', appearanceId: 'birthday.hansel-gretel.hat', appearanceName: 'Peppermint Pointy Hat', parentVariantId: 'head.pointyHat' },
  },
  {
    id: 'mermaid', title: 'The Little Mermaid: The Stolen Voice',
    intro: 'A sea witch has hidden the mermaid’s voice in an enchanted shell. Help get her voice back.',
    stages: [
      stage('grotto', 'To the Grotto', 'Swim down with Water and Flippers, or ride a Seahorse.', 'The faery swims through the coral gate to meet the mermaid.', stat('swim', 5)),
      stage('cavern', 'Light the Cavern', 'Bring a bright lantern like Moon Beam to reveal the shell.', 'The cavern lights up, and the enchanted shell glitters.', stat('glow', 3)),
      stage('shell', 'Free the Mermaid’s Voice', 'Open the shell with Disenchant. Bring a song like Love Song to sing together.', 'The shell opens, and the mermaid sings with the faery.', tag('disenchant'), stat('song', 3)),
    ],
    ending: 'The mermaid sings again as colorful fish dance around the grotto!', gearHint: 'Build swimming and light, bring a spell-breaking wand, and learn a song.',
    reward: { backgroundId: 'birthday.mermaid.coral-palace', backgroundName: 'Coral Palace', appearanceId: 'birthday.mermaid.dress', appearanceName: 'Pearl and Seashell Dress', parentVariantId: 'clothes.leafDress' },
  },
  {
    id: 'snow-queen', title: 'The Snow Queen: The Frozen Kingdom',
    intro: 'The Snow Queen has trapped a boy named Kai. His friend Gerda asks your faery to help bring him home.',
    stages: [
      stage('storm', 'Through the Snowstorm', 'Cross with Gerda. Stay warm in a Winter Dress or a Woolen Cap with Fire.', 'Gerda and the faery reach the palace warm and safe.', stat('warmth', 5)),
      stage('door', 'Melt the Icy Door', 'Equip Fire at the Element station to melt the ice at the entrance.', 'The ice melts away, and the door swings open.', tag('element:fire')),
      stage('kai', 'Remember Home', 'Sing Love Song so Kai remembers his friend Gerda.', 'Kai hears the faery’s song and remembers Gerda.', tag('song:love')),
    ],
    ending: 'Kai and Gerda hug, and spring flowers peek through the snow!', gearHint: 'Stay warm, bring fire magic, and learn a song about love.',
    reward: { backgroundId: 'birthday.snow-queen.ice-palace', backgroundName: 'Aurora Ice Palace', appearanceId: 'birthday.snow-queen.dress', appearanceName: 'Aurora Winter Dress', parentVariantId: 'clothes.furCoat' },
  },
  {
    id: 'beauty-beast', title: 'Beauty and the Beast: The Enchanted Rose',
    intro: 'Belle has reached the castle just in time. Help her save the Beast before the last rose petal falls.',
    stages: [
      stage('castle', 'Reach the Castle', 'Hurry before the last petal falls. Try Ruby Slippers or fast wings with Wind.', 'Belle arrives with one petal still on the rose.', oneOf([stat('speed', 6)], [stat('fly', 4)])),
      stage('beast', 'Calm the Beast', 'Sing Love Song to help the Beast feel calm.', 'The Beast hears the faery’s song and takes a quiet breath.', tag('song:love')),
      stage('rose', 'Break the Rose Spell', 'Use the Disenchant wand to lift the spell on the rose.', 'The rose shines as the Beast becomes a prince.', tag('disenchant')),
    ],
    ending: 'The Beast becomes a prince, and the garden fills with flowers!', gearHint: 'Build speed or flight, learn a song about love, and bring a spell-breaking wand.',
    reward: { backgroundId: 'birthday.beauty-beast.garden', backgroundName: 'Enchanted Rose Garden', appearanceId: 'birthday.beauty-beast.dragonfly', appearanceName: 'Gilded Rose Dragonfly Wings', parentVariantId: 'wings.dragonfly' },
  },
  {
    id: 'thumbelina', title: 'Thumbelina: The Kingdom of Flowers',
    intro: 'Thumbelina wants to visit the tiny flower people. Help her reach their celebration.',
    stages: [
      stage('lily', 'To the Lily Pad', 'Fly to the lily pad, or swim with Water and Flippers.', 'The faery reaches Thumbelina in the middle of the pond.', oneOf([stat('swim', 5)], [stat('fly', 4)])),
      stage('safety', 'Carry Thumbelina', 'Bring a Picnic Basket, or use Earth and Working Song to carry Thumbelina.', 'The faery carries Thumbelina safely to the flowers.', stat('carry', 5)),
      stage('celebration', 'A Flower Celebration', 'Dress for the flower dance or bring Morning Song to lead it.', 'The flower people dance and give Thumbelina her new wings.', oneOf([stat('style', 6)], [tag('song:morning')])),
    ],
    ending: 'Thumbelina receives her own wings, and the flower kingdom celebrates!', gearHint: 'Find a way across the pond, bring something to help carry her, and dress up or learn a song for the dance.',
    reward: { backgroundId: 'birthday.thumbelina.flowers', backgroundName: 'Kingdom of Giant Flowers', appearanceId: 'birthday.thumbelina.lily-wings', appearanceName: 'Water Lily Leaf Wings', parentVariantId: 'wings.leaf' },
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
  /** Stories whose older cosmetic appearance rewards must remain claimable after reward content changes. */
  legacyAppearanceStoryIds: string[];
}
export type BirthdayStateInput = Partial<BirthdayState> | null | undefined;

export function birthdayDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function createBirthdayState(now = new Date()): BirthdayState {
  return { dayKey: birthdayDayKey(now), ordinaryWinsToday: 0, assignedStoryId: null,
    announcementPendingStoryId: null, lastCompletedDayKey: null, completedStoryIds: [], legacyAppearanceStoryIds: [] };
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
    legacyAppearanceStoryIds: Array.isArray(value?.legacyAppearanceStoryIds)
      ? [...new Set(value.legacyAppearanceStoryIds.filter((id): id is string => id === 'beauty-beast' || id === 'thumbelina'))]
      : (Array.isArray(value?.completedStoryIds) ? [...new Set(value.completedStoryIds.filter((id): id is string => id === 'beauty-beast' || id === 'thumbelina'))] : []),
  };
}

/** Reconcile two copies of a profile without losing a completed story or restoring its assignment. */
export function mergeBirthdayStates(older: BirthdayState, newer: BirthdayState): BirthdayState {
  const completedStoryIds = [...new Set([...newer.completedStoryIds, ...older.completedStoryIds])];
  const legacyOf = (state: BirthdayState) => state.legacyAppearanceStoryIds
    ?? state.completedStoryIds.filter((id) => id === 'beauty-beast' || id === 'thumbelina');
  const legacyAppearanceStoryIds = [...new Set([...legacyOf(newer), ...legacyOf(older)])];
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
    legacyAppearanceStoryIds,
  };
}

function mostAchievableStory(cat: WorkshopCatalog, state: BirthdayState, unlocked: ReadonlySet<VariantId>, openAspectIds?: readonly string[], startingAspectIds?: readonly string[]): BirthdayStory | undefined {
  const completed = new Set(state.completedStoryIds);
  const pool = BIRTHDAY_STORIES.filter((story) => !completed.has(story.id));
  if (!pool.length) return undefined;
  const owned = unlocked;
  const order = aspectOrder(cat);
  const startingAspects = startingAspectIds ?? order.slice(0, 4);
  // Older API callers omit station visibility; use the initial four stations as a stable fallback.
  const openAspects = new Set(openAspectIds ?? order.slice(0, 4));
  const ownedFeasible = pool.filter((s) => solve(cat, storyChecks(s), owned, { stopAtFirst: true }));
  if (ownedFeasible.length) return ownedFeasible[0];
  const candidateAt = (aspects: ReadonlySet<string>) => {
    const parts = new Set(cat.variants.filter((v) => aspects.has(v.aspect) || owned.has(v.id)).map(({ id }) => id));
    return { parts, stories: pool.filter((story) => solve(cat, storyChecks(story), parts, { stopAtFirst: true })) };
  };
  const rankByCost = (stories: BirthdayStory[], parts: ReadonlySet<VariantId>) => {
    const pricing = { startingAspects: [...startingAspects] };
    const prices = cat.variants.map(({ id }) => ({ id, price: priceOf(cat, id, pricing) }));
    // A purchase count must outweigh every possible difference in coins.
    const purchaseWeight = 1 + prices.reduce((sum, { price }) => sum + price, 0);
    const costs = new Map(prices.map(({ id, price }) => [id, owned.has(id) ? 0 : purchaseWeight + price]));
    return stories.map((story) => ({ story, cost: solve(cat, storyChecks(story), parts, { variantCosts: costs })?.cost ?? Infinity }))
      .sort((a, b) => a.cost - b.cost || BIRTHDAY_STORIES.indexOf(a.story) - BIRTHDAY_STORIES.indexOf(b.story))[0]?.story;
  };
  const buyable = candidateAt(openAspects);
  if (buyable.stories.length) return rankByCost(buyable.stories, buyable.parts);
  const prefix = new Set(openAspects);
  for (const aspect of order) {
    if (prefix.has(aspect)) continue;
    prefix.add(aspect);
    const candidates = candidateAt(prefix);
    if (candidates.stories.length) return rankByCost(candidates.stories, candidates.parts);
  }
  return pool[0];
}

function tryAssign(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now: Date, openAspectIds?: readonly string[], startingAspectIds?: readonly string[]): BirthdayState {
  const dayKey = birthdayDayKey(now);
  const normalized = normalizeBirthdayState(state, now);
  if (normalized.assignedStoryId || normalized.ordinaryWinsToday < 3 || normalized.lastCompletedDayKey === dayKey) return normalized;
  const candidate = mostAchievableStory(cat, normalized, unlocked, openAspectIds, startingAspectIds);
  if (!candidate) return normalized;
  const storyId = candidate.id;
  return { ...normalized, assignedStoryId: storyId, announcementPendingStoryId: storyId };
}

/** Count one successful ordinary challenge and announce the closest eligible birthday. */
export function recordOrdinaryWin(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now = new Date(), openAspectIds?: readonly string[], startingAspectIds?: readonly string[]): BirthdayState {
  const normalized = normalizeBirthdayState(state, now);
  const next = { ...normalized, ordinaryWinsToday: normalized.ordinaryWinsToday + 1 };
  return tryAssign(next, cat, unlocked, now, openAspectIds, startingAspectIds);
}
/** Recheck after new equipment is unlocked. No win is added. */
export function reevaluateBirthday(state: BirthdayState, cat: WorkshopCatalog, unlocked: ReadonlySet<VariantId>, now = new Date(), openAspectIds?: readonly string[], startingAspectIds?: readonly string[]): BirthdayState {
  return tryAssign(state, cat, unlocked, now, openAspectIds, startingAspectIds);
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
    1: 'Win {count} today.\nGet a birthday story!',
    2: 'Win three tests today to find your next birthday story.',
    3: 'Finish three ordinary tests today\nto find your next birthday story.',
  },
  doneToday: {
    1: 'You did a story today.\nCome back tomorrow!',
    2: 'Your birthday already happened today.\nCome back tomorrow!',
    3: 'Your birthday already happened today.\nCome back tomorrow for the next one!',
  },
  allDone: {
    1: 'You did all the stories!\nWell done!',
    2: 'You finished every birthday story!',
    3: 'You have finished every birthday story. Well done!',
  },
};

export function birthdayWaitMessage(state: BirthdayState, reading: ReadingLevel = 2, now = new Date()): string {
  const reason = birthdayWaitReason(state, now);
  const text = BIRTHDAY_WAIT_TEXT[reason][reading];
  if (reading !== 1 || reason !== 'soon') return text;
  const winsToday = state.dayKey === birthdayDayKey(now) ? state.ordinaryWinsToday : 0;
  const remaining = Math.max(1, 3 - winsToday);
  return text.replace('{count}', winsToday === 0 ? '3 tests' : `${remaining} more ${remaining === 1 ? 'test' : 'tests'}`);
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
