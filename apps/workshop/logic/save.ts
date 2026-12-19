/** Save creation, validation and repair. Input is untrusted (localStorage JSON); nothing is mutated. */
import { birthdayDayKey, createBirthdayState, normalizeBirthdayState } from './birthday';
import { normalizeBirthdayRewards } from './birthdayRewards';
import { CHALLENGE_RULES_VERSION, challengeRulesVersion, FAERY_RESET_VERSION, WS_BUDDIES, WS_RULES } from '../config';
import { STARTING_PARTS } from '../content/startingParts';
import { BUDDY_KINDS } from '../../../shared/buddies/catalog';
import type {
  Challenge, ChallengeId, CompletedInfo, Leveled, Model, PlayerSave, ReadingLevel, VariantId, VariantOverride, WorkshopCatalog,
  WorkshopId, WorkshopProgress,
} from '../core/types';
import { WORKSHOP_IDS } from '../core/types';
import { aspectIdsAt } from './aspects';
import { index } from './catalogIndex';
import { sanitizeModel } from './available';
import { affordability } from './affordability';
import { copyProgress, newProgress, refreshBoard, sortBoard } from './board';
import { normalizeBuddies } from './buddies';
import { normalizeFaeryRooms } from './roomScenes';
import { capRecentTries, validLearningEntry, validLearningId, validLearningTry } from './learning';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function savedReadingLevel(value: unknown): ReadingLevel | undefined {
  switch (value) {
    case 1: case 'starter': return 1;
    case 2: case 'easy': case 'medium': return 2;
    case 3: case 'hard': return 3;
    default: return undefined;
  }
}

/** Completed cards keep their saved copy, including the old Starter fallback. */
function normalizeCardText(raw: unknown): Leveled {
  const text = isObj(raw) ? raw : {};
  const string = (key: string): string | undefined => typeof text[key] === 'string' ? text[key] : undefined;
  return {
    1: string('1') ?? string('starter') ?? string('easy') ?? '',
    2: string('2') ?? string('medium') ?? string('easy') ?? '',
    3: string('3') ?? string('hard') ?? string('easy') ?? '',
  };
}

export function newPlayerSave(reading: ReadingLevel, buddySeed?: number): PlayerSave {
  return buddySeed === undefined ? { version: 2, reading, workshops: {} } : { version: 2, reading, workshops: {}, buddySeed };
}

function repairModel(cat: WorkshopCatalog, raw: unknown, fallback: Model): Model {
  const ix = index(cat);
  const out: Model = {};
  for (const a of cat.aspects) {
    const v = isObj(raw) ? raw[a.id] : undefined;
    out[a.id] = typeof v === 'string' && ix.variantById.get(v)?.aspect === a.id ? v : fallback[a.id];
  }
  return out;
}

function validBasicCheck(value: unknown): boolean {
  if (!isObj(value)) return false;
  switch (value.kind) {
    case 'statMin': return typeof value.stat === 'string' && isNum(value.min);
    case 'statMax': return typeof value.stat === 'string' && isNum(value.max);
    case 'tag':
    case 'noTag': return typeof value.tag === 'string';
    default: return false;
  }
}

function validCheck(value: unknown): boolean {
  if (!isObj(value) || value.kind !== 'anyOf') return validBasicCheck(value);
  return Array.isArray(value.options) && value.options.length >= 2
    && value.options.every((option) => Array.isArray(option) && option.length > 0 && option.every(validBasicCheck));
}

function validChallenge(c: unknown, id: string, workshop: WorkshopId): c is Challenge {
  if (!isObj(c) || c.id !== id || c.workshop !== workshop || !Array.isArray(c.stages) || c.stages.length === 0) return false;
  if (!isObj(c.intro) || typeof c.title !== 'string') return false;
  return (c.stages as unknown[]).every((s) => isObj(s) && typeof s.scenario === 'string' && Array.isArray(s.requirements) && s.requirements.length > 0
    && (s.requirements as unknown[]).every((r) => isObj(r) && typeof r.id === 'string' && Array.isArray(r.checks) && r.checks.length > 0 && r.checks.every(validCheck) && isObj(r.text) && isObj(r.hint)));
}

/**
 * True when this Faery profile predates `FAERY_RESET_VERSION` and must be wiped back to a fresh start. Retires
 * the old playtest hand-out: every profile carries a 300-Butterfly top-up and all ten stations opened, which hid
 * how the game really paces for a new player. Race and Dino are untouched - only Faery resets.
 */
function needsFaeryReset(cat: WorkshopCatalog, raw: Record<string, unknown>): boolean {
  const version = typeof raw.resetVersion === 'number' ? raw.resetVersion : 0;
  return cat.id === 'faery' && version < FAERY_RESET_VERSION;
}

/** A profile as if it had never been played: same shape a first visit produces in `progressOf`. */
function freshProgress(cat: WorkshopCatalog, reading?: ReadingLevel): WorkshopProgress {
  return { ...newProgress(cat, undefined, reading), bought: [...STARTING_PARTS[cat.id]] };
}

export function normalizeProgress(cat: WorkshopCatalog, raw: unknown, reading?: ReadingLevel): WorkshopProgress | null {
  if (!isObj(raw)) return null;
  // Everything saved is discarded, by design: wallet, bought parts, open stations, completed birthdays and the
  // backgrounds and outfits they earned. `newProgress` stamps the current `resetVersion`, so this runs once.
  if (needsFaeryReset(cat, raw)) return freshProgress(cat, reading);
  const ix = index(cat);
  const base = newProgress(cat, undefined, reading);
  const freeStarters = new Set(Object.values(base.model));
  const out: WorkshopProgress = { ...base, buddies: normalizeBuddies(raw.buddies) };
  out.model = repairModel(cat, raw.model, base.model);
  out.bought = Array.isArray(raw.bought)
    ? [...new Set((raw.bought as unknown[]).filter((v): v is VariantId => typeof v === 'string' && ix.variantById.has(v) && !freeStarters.has(v)))]
    : [];
  out.wallet = isNum(raw.wallet) ? Math.max(0, Math.floor(raw.wallet)) : base.wallet;
  if (cat.id === 'faery') {
    out.faeryRooms = normalizeFaeryRooms(raw.faeryRooms);
    if (raw.birthday !== undefined) out.birthday = normalizeBirthdayState(raw.birthday);
    // Outside the birthday guard on purpose: rooms are earned by ordinary wins, so a profile that has never had
    // a birthday can still have picked one, and nesting this dropped that choice on every load.
    Object.assign(out, normalizeBirthdayRewards(out.birthday, raw.faeryBirthdayLooks, raw.faeryBirthdayBackground, out.faeryRooms));
  }
  if (isObj(raw.overrides)) {
    for (const [k, v] of Object.entries(raw.overrides)) {
      if (ix.variantById.has(k) && (v === 'open' || v === 'locked')) out.overrides[k] = v as VariantOverride;
    }
  }
  if (isObj(raw.challenges)) {
    for (const [k, v] of Object.entries(raw.challenges)) {
      if (!validChallenge(v, k, cat.id)) continue;
      const challenge = JSON.parse(JSON.stringify(v)) as Challenge;
      challenge.intro = normalizeCardText(challenge.intro);
      for (const stage of challenge.stages) for (const req of stage.requirements) {
        req.text = normalizeCardText(req.text);
        req.hint.text = normalizeCardText(req.hint.text);
      }
      const color = challenge.boardColor;
      if (typeof color !== 'number' || !Number.isInteger(color) || color < 0 || color >= WS_RULES.boardSize) {
        delete challenge.boardColor;
      }
      out.challenges[k] = challenge;
    }
  }
  if (isObj(raw.completed)) {
    for (const [k, v] of Object.entries(raw.completed)) {
      if (!isObj(v) || !out.challenges[k]) continue;
      const info: CompletedInfo = {
        build: repairModel(cat, v.build, out.model),
        wonAt: isNum(v.wonAt) ? v.wonAt : 0,
        payout: isNum(v.payout) ? Math.max(0, Math.floor(v.payout)) : 0,
      };
      out.completed[k] = info;
    }
  }
  if (Array.isArray(raw.active)) {
    out.active = [...new Set((raw.active as unknown[]).filter((id): id is ChallengeId => typeof id === 'string' && !!out.challenges[id]))].slice(0, WS_RULES.boardSize);
  }
  // Older Faery saves already timestamp their ordinary wins, so today's progress can count on upgrade.
  if (cat.id === 'faery' && raw.birthday === undefined) {
    const birthday = createBirthdayState();
    const todaysWins = Object.values(out.completed).filter(({ wonAt }) => birthdayDayKey(new Date(wonAt)) === birthday.dayKey);
    if (todaysWins.length) out.birthday = { ...birthday, ordinaryWinsToday: todaysWins.length };
  }
  if (isObj(raw.fails)) {
    for (const [k, v] of Object.entries(raw.fails)) if (out.challenges[k] && isNum(v) && v > 0) out.fails[k] = Math.floor(v);
  }
  if (isObj(raw.learning)) {
    out.learning = Object.fromEntries(Object.entries(raw.learning).flatMap(([id, entry]) =>
      validLearningId(id) && validLearningEntry(entry) ? [[id, { ...entry, failedChecks: [...entry.failedChecks] }]] : []));
  }
  if (Array.isArray(raw.recentTries)) {
    out.recentTries = raw.recentTries.filter(validLearningTry).map(attempt => ({ ...attempt, build: { ...attempt.build } }));
  }
  out.failHints = {};
  if (isObj(raw.failHints)) {
    for (const [k, v] of Object.entries(raw.failHints)) {
      if (!out.challenges[k] || out.completed[k] || !Array.isArray(v)) continue;
      const notes = (v as unknown[]).flatMap((n) => isObj(n) && typeof n.req === 'string' && Array.isArray(n.parts)
        && n.parts.length > 0 && n.parts.every((id) => typeof id === 'string' && ix.variantById.has(id))
        ? [{ req: n.req, parts: [...n.parts as string[]] }] : []).slice(0, WS_RULES.failLinesMax);
      if (notes.length) out.failHints[k] = notes;
    }
  }
  out.firstWins = Math.max(Object.keys(out.completed).length, isNum(raw.firstWins) ? Math.floor(raw.firstWins) : 0);
  const count = raw.unlockedAspects;
  if (isNum(count)) {
    const visible = new Set(aspectIdsAt(cat, Math.max(0, Math.floor(count))));
    const aspects = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter(id => visible.has(id)))] : [];
    out.unlockedAspects = visible.size;
    out.startingAspects = aspects(raw.startingAspects);
    out.pendingAspects = aspects(raw.pendingAspects);
  } else {
    // The old restricted roster was the first six of today's order.
    const formerlyVisible = raw.starterOnly === true || raw.easy === true ? 6 : cat.aspects.length;
    out.unlockedAspects = Math.min(cat.aspects.length, Math.max(formerlyVisible,
      base.unlockedAspects + Math.floor(out.firstWins / WS_BUDDIES.winsPerUnlock)));
    out.pendingAspects = aspectIdsAt(cat, out.unlockedAspects).slice(formerlyVisible);
    out.nextStarter = 0; // Legacy indexes referred to a filtered list.
    if (out.buddies.unlocked.length < BUDDY_KINDS.length) out.buddies.progress = out.firstWins % WS_BUDDIES.winsPerUnlock;
  }
  out.freeParts = {};
  if (isObj(raw.freeParts)) {
    const visible = new Set(aspectIdsAt(cat, out.unlockedAspects));
    for (const [aspect, variant] of Object.entries(raw.freeParts)) {
      if (!visible.has(aspect) || typeof variant !== 'string' || ix.variantById.get(variant)?.aspect !== aspect
        || freeStarters.has(variant) || out.bought.includes(variant)) continue;
      out.freeParts[aspect] = variant;
    }
  }
  // Only the current editable model is constrained to today's availability.
  out.model = sanitizeModel(cat, out, out.model);
  out.lastWin = isObj(raw.lastWin) ? repairModel(cat, raw.lastWin, out.model) : null;
  if (isNum(count) && isNum(raw.nextStarter)) out.nextStarter = Math.min(cat.starters.length, Math.max(0, Math.floor(raw.nextStarter)));
  // genSeq must exceed every generated id in the save so ids are never reused
  let seq = isNum(raw.genSeq) ? Math.max(1, Math.floor(raw.genSeq)) : 1;
  for (const id of Object.keys(out.challenges)) {
    const m = /-g(\d+)$/.exec(id);
    if (m) seq = Math.max(seq, Number(m[1]) + 1);
  }
  out.genSeq = seq;
  sortBoard(out, affordability(cat, out));
  const currentRulesVersion = challengeRulesVersion(cat.id);
  if (raw.rulesVersion !== currentRulesVersion) {
    // Old pending stations predate the free-part grant and must not gain it retroactively.
    if (typeof raw.rulesVersion !== 'number' || raw.rulesVersion < CHALLENGE_RULES_VERSION) out.pendingAspects = [];
    return redeal(cat, out);
  }
  return out;
}

/** Throw away the unfinished cards and deal a fresh board from the current rules. Wallet, bought parts and wins stay. */
function redeal(cat: WorkshopCatalog, p: WorkshopProgress): WorkshopProgress {
  const out = copyProgress(p);
  for (const id of Object.keys(out.challenges)) if (!out.completed[id]) delete out.challenges[id];
  out.active = [];
  out.fails = {};
  out.failHints = {};
  out.rulesVersion = challengeRulesVersion(cat.id);
  // The build and the last win keep only parts the level can use (hidden aspects fall back to their first starter).
  out.model = sanitizeModel(cat, out, out.model);
  if (out.lastWin) out.lastWin = sanitizeModel(cat, out, out.lastWin);
  return refreshBoard(cat, out);
}

export function normalizeSave(catalogs: Readonly<Record<WorkshopId, WorkshopCatalog>>, raw: unknown): PlayerSave | null {
  if (!isObj(raw) || raw.version !== 2) return null;
  const reading = savedReadingLevel(raw.reading) ?? 2;
  const save = newPlayerSave(reading, isNum(raw.buddySeed) ? raw.buddySeed : undefined);
  if (raw.welcomeSeen === true) save.welcomeSeen = true;
  if (isObj(raw.workshops)) {
    for (const id of WORKSHOP_IDS) {
      const p = normalizeProgress(catalogs[id], raw.workshops[id], reading);
      if (p) save.workshops[id] = p;
    }
  }
  if (typeof raw.lastWorkshop === 'string' && (WORKSHOP_IDS as readonly string[]).includes(raw.lastWorkshop)) {
    save.lastWorkshop = raw.lastWorkshop as WorkshopId;
  }
  return capRecentTries(save);
}

export function progressOf(cat: WorkshopCatalog, save: PlayerSave): WorkshopProgress {
  const saved = save.workshops[cat.id];
  if (!saved) {
    // A player's first visit to a workshop: it starts owning its starting parts (not equipped).
    const fresh = newProgress(cat, save.buddySeed, save.reading);
    return refreshBoard(cat, { ...fresh, bought: [...STARTING_PARTS[cat.id]] });
  }
  // The profile's reading level lives on the save, not the workshop, so re-stamp it here: this is the
  // accessor every screen goes through, and generated card length reads it (board.ts's `maxStages`).
  // The pre-reset wipe deliberately does NOT live here: this accessor's result is not always written back, so
  // resetting here would re-wipe a profile on every load. It belongs in `normalizeProgress`, which persists.
  const progress = { ...saved, reading: save.reading };
  return refreshBoard(cat, progress);
}
