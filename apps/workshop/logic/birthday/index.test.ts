import { describe, expect, it } from 'vitest';
import { READING_LEVELS } from '../../core/types';
import { FAERY_CATALOG } from '../../content/faery/catalog';
import { starterWordProblems } from '../../content/starterWords';
import { available } from '../available';
import { newProgress } from '../board';
import { solve } from '../solver';
import { STORY_WORD_LIMIT, wordCount } from '../wording';
import { birthdayGearDirection, birthdayGearHelp, birthdayRetryPicks } from './gearHelp';
import { STARTER_BIRTHDAY_STORIES } from './starter';
import {
  achievableBirthdayStories, BIRTHDAY_STORIES, BIRTHDAY_WAIT_TEXT, birthdayDayKey, birthdayWaitMessage,
  birthdayWaitReason, completeBirthday,
  consumeBirthdayAnnouncement, createBirthdayState, getBirthdayStory,
  isBirthdayStoryAchievable, mergeBirthdayStates, normalizeBirthdayState, recordOrdinaryWin,
  queueAdminBirthday, reevaluateBirthday, storyChecks, storyPassesStage,
} from './index';

const day = (date: string) => new Date(`${date}T12:00:00`);
const allUnlocked = new Set(FAERY_CATALOG.variants.map(({ id }) => id));

describe('New Reader birthday wording and gear help', () => {
  it('covers every stage with short story copy and checks its vocabulary', () => {
    // Keep the recognizable names and a small set of story words that the art shows in context.
    const names = /\b(?:Cinderella|Rapunzel|Snow White|Sleeping Beauty|Jack|Hansel|Gretel|The Little Mermaid|The Snow Queen|Gerda|Kai|Beauty|Belle|Beast|Thumbelina)\b/g;
    const birthdayWords = new Set(('bloom break by calm castle cheer egg eyes feel flowers friends gate giant give goose '
      + 'he her home house hug join knows lays lily mermaid new opens pad prince reach rose roses save she upset voice window witch').split(' '));
    expect(Object.keys(STARTER_BIRTHDAY_STORIES).sort()).toEqual(BIRTHDAY_STORIES.map(({ id }) => id).sort());
    for (const story of BIRTHDAY_STORIES) {
      const copy = STARTER_BIRTHDAY_STORIES[story.id];
      expect(Object.keys(copy.stages)).toEqual(story.stages.map(({ id }) => id));
      const lines = [copy.title, copy.intro, copy.ending, ...Object.values(copy.stages).flatMap(Object.values)];
      for (const line of lines) {
        expect(wordCount(line), line).toBeGreaterThan(0);
        expect(wordCount(line), line).toBeLessThanOrEqual(STORY_WORD_LIMIT[1]);
        expect(starterWordProblems(FAERY_CATALOG, line.replace(names, '#')).filter((word) => !birthdayWords.has(word)), line)
          .toEqual([]);
      }
    }
  });

  it('offers an attainable single build for every story, including future stations', () => {
    const progress = newProgress(FAERY_CATALOG, undefined, 1);
    for (const story of BIRTHDAY_STORIES) {
      const plan = birthdayGearHelp(story, FAERY_CATALOG, progress)!;
      expect(plan, story.id).toBeTruthy();
      for (const stage of story.stages) {
        expect(storyPassesStage(story, stage.id, plan.build, FAERY_CATALOG), `${story.id}/${stage.id}`).toBe(true);
        const retryModel = { ...progress.model };
        for (const pick of birthdayRetryPicks(story, stage.id, FAERY_CATALOG, progress.model, plan)) {
          retryModel[pick.aspect] = pick.variant;
        }
        expect(storyPassesStage(story, stage.id, retryModel, FAERY_CATALOG), `${story.id}/${stage.id} retry`).toBe(true);
      }
    }
  });

  it('keeps the first birthday in the starting rooms and shows what to buy first', () => {
    const progress = newProgress(FAERY_CATALOG, undefined, 1);
    const story = getBirthdayStory('cinderella')!;
    const plan = birthdayGearHelp(story, FAERY_CATALOG, progress)!;
    expect(plan.picks.every((pick) => pick.winsToOpen === 0)).toBe(true);
    const wand = plan.picks.find(({ aspect }) => aspect === 'wand')!;
    expect(wand.variant).toBe('wand.enlarge');
    expect(birthdayGearDirection(wand)).toBe('At Wand, get Shrink first.');
    const withWand = { ...progress, bought: [...progress.bought, 'wand.enlarge'] };
    const ownedPlan = birthdayGearHelp(story, FAERY_CATALOG, withWand)!;
    const retry = birthdayRetryPicks(story, 'coach', FAERY_CATALOG, withWand.model, ownedPlan);
    expect(retry.map(birthdayGearDirection)).toEqual(['Pick Enlarge at Wand.']);
    const future = birthdayGearHelp(getBirthdayStory('snow-queen')!, FAERY_CATALOG, { ...progress, firstWins: 3 })!;
    expect(future.picks.map(birthdayGearDirection)).toContain('Win 17 more tests to open Song.');
  });
});

describe('birthday stories and one-loadout feasibility', () => {
  it('contains the ten requested story ids with multiple sequential stages and two rewards each', () => {
    expect(BIRTHDAY_STORIES.map(({ id }) => id)).toEqual([
      'cinderella', 'rapunzel', 'snow-white', 'sleeping-beauty', 'jack',
      'hansel-gretel', 'mermaid', 'snow-queen', 'beauty-beast', 'thumbelina',
    ]);
    for (const story of BIRTHDAY_STORIES) {
      expect(story.stages).toHaveLength(3);
      expect(story.gearHint.trim(), story.id).toBeTruthy();
      expect(story.reward.backgroundId).toBeTruthy();
      expect(story.reward.appearanceId).toBeTruthy();
      expect(FAERY_CATALOG.variants.some(({ id }) => id === story.reward.parentVariantId)).toBe(true);
    }
  });

  it('has a legal single full-catalog loadout for every complete story', () => {
    for (const story of BIRTHDAY_STORIES) {
      const solution = solve(FAERY_CATALOG, storyChecks(story), allUnlocked, { stopAtFirst: true });
      expect(solution, story.id).not.toBeNull();
      for (const part of story.stages) {
        expect(storyPassesStage(story, part.id, solution!.build, FAERY_CATALOG), `${story.id}/${part.id}`).toBe(true);
      }
      expect(isBirthdayStoryAchievable(story, FAERY_CATALOG, allUnlocked)).toBe(true);
    }
  });

  it('uses only currently unlocked equipment and excludes completed stories', () => {
    const fresh = newProgress(FAERY_CATALOG);
    const unlocked = available(FAERY_CATALOG, fresh);
    // A fresh profile owns only the first starter at each station; none of the authored stories
    // should be offered until ordinary progress unlocks equipment for a complete adventure.
    expect(achievableBirthdayStories(FAERY_CATALOG, [], unlocked)).toEqual([]);
    expect(achievableBirthdayStories(FAERY_CATALOG, [], allUnlocked).length).toBeGreaterThan(0);
    expect(achievableBirthdayStories(FAERY_CATALOG, BIRTHDAY_STORIES.map(({ id }) => id), allUnlocked)).toEqual([]);
  });

  it('requires the same build to pass every stage instead of combining incompatible gear', () => {
    const incompatible = {
      id: 'future', title: 'Impossible', intro: '', ending: '', gearHint: 'A wand that grows things.',
      stages: [
        { id: 'one', title: '', text: '', success: '', checks: [{ kind: 'tag', tag: 'variant:wand.enlarge' }] as const },
        { id: 'two', title: '', text: '', success: '', checks: [{ kind: 'tag', tag: 'variant:wand.disenchant' }] as const },
      ],
      reward: { backgroundId: 'x', backgroundName: 'x', appearanceId: 'y', appearanceName: 'y', parentVariantId: 'clothes.leafDress' },
    };
    expect(isBirthdayStoryAchievable(incompatible, FAERY_CATALOG, allUnlocked)).toBe(false);
  });
});

describe('birthday daily state', () => {
  it('waits for the third ordinary win, then announces an achievable assignment once', () => {
    const today = day('2026-12-18');
    const cat = FAERY_CATALOG;
    let state = createBirthdayState(today);
    state = recordOrdinaryWin(state, cat, allUnlocked, today);
    state = recordOrdinaryWin(state, cat, allUnlocked, today);
    expect(state.assignedStoryId).toBeNull();
    state = recordOrdinaryWin(state, cat, allUnlocked, today);
    expect(state.assignedStoryId).toBe('cinderella');
    expect(state.announcementPendingStoryId).toBe('cinderella');
    const announcement = consumeBirthdayAnnouncement(state);
    expect(announcement.storyId).toBe('cinderella');
    expect(consumeBirthdayAnnouncement(announcement.state).storyId).toBeNull();
  });

  it('assigns the best remaining story after three wins even when no current gear can solve it', () => {
    const today = day('2026-12-18');
    const catalog = FAERY_CATALOG;
    const startingGear = available(catalog, newProgress(catalog, undefined, 1));
    let state = createBirthdayState(today);
    for (let i = 0; i < 3; i++) state = recordOrdinaryWin(state, catalog, startingGear, today);
    expect(state.ordinaryWinsToday).toBe(3);
    expect(state.assignedStoryId).toBe('cinderella');
    expect(state.announcementPendingStoryId).toBe('cinderella');
    state = reevaluateBirthday(state, FAERY_CATALOG, allUnlocked, today);
    expect(state.assignedStoryId).toBe('cinderella');
  });

  it('announces the remaining story even when its song station has not opened', () => {
    const today = day('2026-12-18');
    const catalog = FAERY_CATALOG;
    const progress = newProgress(catalog, undefined, 1);
    const gear = available(catalog, progress);
    const completedStoryIds = BIRTHDAY_STORIES.map(({ id }) => id).filter((id) => id !== 'snow-queen');
    const state = { ...createBirthdayState(today), ordinaryWinsToday: 2, completedStoryIds };
    const next = recordOrdinaryWin(state, catalog, gear, today, progress.startingAspects, progress.startingAspects);
    expect(next).toMatchObject({ assignedStoryId: 'snow-queen', announcementPendingStoryId: 'snow-queen' });
    expect(isBirthdayStoryAchievable(getBirthdayStory('snow-queen')!, catalog, gear)).toBe(false);
  });

  it('keeps an assignment over midnight, blocks another birthday on completion day, then allows a new one next day', () => {
    const today = day('2026-12-18');
    let state = createBirthdayState(today);
    for (let i = 0; i < 3; i++) state = recordOrdinaryWin(state, FAERY_CATALOG, allUnlocked, today);
    const nextDay = day('2026-12-19');
    state = normalizeBirthdayState(state, nextDay);
    expect(state.dayKey).toBe(birthdayDayKey(nextDay));
    expect(state.ordinaryWinsToday).toBe(0);
    expect(state.assignedStoryId).toBe('cinderella');
    const result = completeBirthday(state, 'cinderella', nextDay);
    expect(result.rewardIds).toEqual(['birthday.cinderella.palace', 'birthday.cinderella.gown']);
    expect(result.state.assignedStoryId).toBeNull();
    state = result.state;
    for (let i = 0; i < 3; i++) state = recordOrdinaryWin(state, FAERY_CATALOG, allUnlocked, nextDay);
    expect(state.assignedStoryId).toBeNull();
    const followingDay = day('2026-12-20');
    state = normalizeBirthdayState(state, followingDay);
    for (let i = 0; i < 3; i++) state = recordOrdinaryWin(state, FAERY_CATALOG, allUnlocked, followingDay);
    expect(state.assignedStoryId).toBe('rapunzel');
  });

  it('does not grant rewards for a mismatched completion and normalizes malformed or stale daily fields', () => {
    const state = { ...createBirthdayState(day('2026-12-18')), assignedStoryId: 'cinderella' };
    expect(completeBirthday(state, 'rapunzel', day('2026-12-18'))).toEqual({ state, rewardIds: [] });
    const migrated = normalizeBirthdayState({
      dayKey: '2020-01-01', ordinaryWinsToday: 3, assignedStoryId: 'unknown',
      announcementPendingStoryId: 'unknown', completedStoryIds: ['cinderella', 'cinderella', 'bad'],
    }, day('2026-12-18'));
    expect(migrated).toEqual({
      dayKey: '2026-12-18', ordinaryWinsToday: 0, assignedStoryId: null,
      announcementPendingStoryId: null, lastCompletedDayKey: null, completedStoryIds: ['cinderella'], legacyAppearanceStoryIds: [],
    });
    const earnedLegacy = normalizeBirthdayState({ completedStoryIds: ['beauty-beast', 'thumbelina'] }, day('2026-12-18'));
    expect(earnedLegacy.legacyAppearanceStoryIds).toEqual(['beauty-beast', 'thumbelina']);
  });

  it('merges permanent rewards when a second copy of the profile still has an older assignment', () => {
    const today = day('2026-12-18');
    const assigned = { ...createBirthdayState(today), assignedStoryId: 'cinderella', announcementPendingStoryId: 'cinderella' };
    const done = completeBirthday(assigned, 'cinderella', today).state;
    expect(mergeBirthdayStates(done, assigned)).toMatchObject({
      assignedStoryId: null, announcementPendingStoryId: null,
      completedStoryIds: ['cinderella'], lastCompletedDayKey: '2026-12-18',
    });
  });

  it('unions retained legacy appearance unlocks during sync', () => {
    const today = day('2026-12-18');
    const a = { ...createBirthdayState(today), completedStoryIds: ['beauty-beast'], legacyAppearanceStoryIds: ['beauty-beast'] };
    const b = { ...createBirthdayState(today), completedStoryIds: ['thumbelina'], legacyAppearanceStoryIds: ['thumbelina'] };
    expect(mergeBirthdayStates(a, b).legacyAppearanceStoryIds).toEqual(['thumbelina', 'beauty-beast']);
  });

  it('preserves available assignments and exposes reward data for later cosmetic selection', () => {
    expect(getBirthdayStory('snow-queen')?.reward.parentVariantId).toBe('clothes.furCoat');
    const state = { ...createBirthdayState(day('2026-12-18')), assignedStoryId: 'snow-queen' };
    const complete = completeBirthday(state, 'snow-queen', day('2026-12-18'));
    expect(complete.rewardIds).toEqual(['birthday.snow-queen.ice-palace', 'birthday.snow-queen.dress']);
    expect(complete.state.completedStoryIds).toContain('snow-queen');
  });
});

it('queues all ten admin birthdays in order on one day without ordinary wins', () => {
  const today = day('2026-12-18');
  let state = createBirthdayState(today);
  for (const { id } of BIRTHDAY_STORIES) {
    const ready = queueAdminBirthday(state);
    expect(ready).toMatchObject({ assignedStoryId: id, announcementPendingStoryId: id, ordinaryWinsToday: 0 });
    expect(queueAdminBirthday(ready)).toBe(ready);
    const done = completeBirthday(ready, id, today);
    expect(done.rewardIds).toHaveLength(2);
    state = done.state;
  }
  expect(state.completedStoryIds).toEqual(BIRTHDAY_STORIES.map(({ id }) => id));
  expect(queueAdminBirthday(state)).toBe(state);
});

describe('the waiting message shown when no Birthday Test is ready', () => {
  const today = day('2026-12-18');

  it('tells a New Reader how many wins remain today', () => {
    const state = createBirthdayState(today);
    expect(birthdayWaitReason(state, today)).toBe('soon');
    expect(birthdayWaitMessage(state, 1, today)).toContain('Win 3 tests today.');
    const close = { ...state, ordinaryWinsToday: 2 };
    expect(birthdayWaitMessage(close, 1, today)).toContain('Win 1 more test today.');
    expect(birthdayWaitMessage(close, 1, day('2026-12-19'))).toContain('Win 3 tests today.');
  });

  it('tells a player who already had one today to come back tomorrow', () => {
    const done = completeBirthday({ ...createBirthdayState(today), assignedStoryId: 'cinderella' }, 'cinderella', today).state;
    expect(birthdayWaitReason(done, today)).toBe('doneToday');
    expect(birthdayWaitMessage(done, 1, today)).toContain('tomorrow');
    // The block is for the day, not forever: tomorrow it reads as waiting again.
    expect(birthdayWaitReason(done, day('2026-12-19'))).toBe('soon');
  });

  it('congratulates a player who has finished every story', () => {
    const all = { ...createBirthdayState(today), completedStoryIds: BIRTHDAY_STORIES.map(({ id }) => id) };
    expect(birthdayWaitReason(all, today)).toBe('allDone');
    // Even on the day the last one was won, "come back tomorrow" would be a lie - there is nothing left.
    expect(birthdayWaitReason({ ...all, lastCompletedDayKey: birthdayDayKey(today) }, today)).toBe('allDone');
  });

  it('has wording for every reason at every reading level', () => {
    for (const reason of ['soon', 'doneToday', 'allDone'] as const) {
      for (const level of READING_LEVELS) {
        const text = BIRTHDAY_WAIT_TEXT[reason][level];
        expect(text, `${reason}/${level}`).toBeTruthy();
        // Level 1 is read by a New Reader: keep it to short lines they can get through alone.
        for (const line of text.split('\n')) expect(line.length, `${reason}/${level}: "${line}"`).toBeLessThanOrEqual(level === 1 ? 32 : 60);
      }
    }
  });
});
