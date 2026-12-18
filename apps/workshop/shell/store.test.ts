import { afterEach, describe, expect, it, vi } from 'vitest';
import { engine } from '../logic';
import { challengeRulesVersion, FAERY_RESET_VERSION } from '../config';
import { WORKSHOP_IDS, type PlayerSave, type ReadingLevel } from '../core/types';
import { DEVICE_KEY, PLAYERS_KEY, SaveStore, type StorageLike } from './store';
import { createProfile, deleteProfile, listProfiles } from '../../../shared/profiles';
import { retireLocalProfile } from '../../../shared/profileManager';
import { BUDDY_KINDS } from '../../../shared/buddies/catalog';

function memStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
}

describe('SaveStore', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('round-trips a player save under workshop.players.v1', () => {
    const st = memStorage();
    const store = new SaveStore(st);
    const id = createProfile('Round Trip')!.id;
    expect(store.player(id)).toBeNull();
    store.setPlayer(id, engine.newPlayerSave(3));
    expect(JSON.parse(st.data.get(PLAYERS_KEY)!)[id].reading).toBe(3);
    expect(new SaveStore(st).player(id)?.reading).toBe(3);
    expect(store.hasPlayer('p2')).toBe(false);
  });

  it('resets a pre-reset Faery profile to a fresh start and records that it did', () => {
    const storage = memStorage();
    const id = createProfile('Faery Playtest')!.id;
    const legacy = engine.newPlayerSave(1);
    // A profile as the retired playtest hand-out left it: topped-up wallet, every station open, parts bought.
    legacy.workshops.faery = {
      ...engine.newProgress('faery', 1, 1), wallet: 309, unlockedAspects: 10, bought: ['wand.disenchant'],
    };
    delete (legacy.workshops.faery as { resetVersion?: number }).resetVersion;
    legacy.workshops.dino = { ...engine.newProgress('dino', 1, 1), wallet: 77 };
    storage.setItem(PLAYERS_KEY, JSON.stringify({ [id]: legacy }));

    const store = new SaveStore(storage);
    const progress = engine.progressOf(store.player(id)!, 'faery');
    expect(progress).toMatchObject({ wallet: 4, unlockedAspects: 4, bought: ['clothes.furCoat'] });
    // Only Faery resets; the other workshops keep whatever they had.
    expect(store.player(id)!.workshops.dino).toMatchObject({ wallet: 77 });

    // The marker has to reach storage, or the next load wipes the profile all over again.
    const stored = JSON.parse(storage.getItem(PLAYERS_KEY)!) as Record<string, { workshops: Record<string, { resetVersion?: number }> }>;
    expect(stored[id].workshops.faery.resetVersion).toBe(FAERY_RESET_VERSION);
  });

  it('leaves an already-reset profile alone, so progress since the reset survives a reload', () => {
    const storage = memStorage();
    const id = createProfile('Settled In')!.id;
    const save = engine.newPlayerSave(1);
    // Already carries the current marker, and has earned since: none of it may be thrown away.
    save.workshops.faery = { ...engine.newProgress('faery', 1, 1), wallet: 26, bought: ['wand.dazzle'] };
    storage.setItem(PLAYERS_KEY, JSON.stringify({ [id]: save }));

    expect(engine.progressOf(new SaveStore(storage).player(id)!, 'faery'))
      .toMatchObject({ wallet: 26, bought: ['wand.dazzle'] });
    // And again from a second store reading the same storage, which is where a repeat wipe would show up.
    expect(engine.progressOf(new SaveStore(storage).player(id)!, 'faery'))
      .toMatchObject({ wallet: 26, bought: ['wand.dazzle'] });
  });

  it('persists a reading-level change, carrying it onto each workshop', () => {
    const st = memStorage();
    const id = createProfile('Switch')!.id;
    const store = new SaveStore(st);
    const save = engine.newPlayerSave(1);
    for (const workshop of WORKSHOP_IDS) save.workshops[workshop] = engine.progressOf(save, workshop);
    // Each workshop's progress tracks the profile's CURRENT level so generated cards stay the right length
    // for the reader (board.ts's `maxStages`); nothing else about the workshop changes.
    const at = (reading: ReadingLevel): PlayerSave => ({
      ...save, reading,
      workshops: Object.fromEntries(WORKSHOP_IDS.map(w => [w, { ...save.workshops[w]!, reading }])),
    });
    store.setPlayer(id, save);
    // `setPlayer` writes the save verbatim, so storage still shows the workshops at their previous level...
    store.setPlayer(id, { ...save, reading: 3 });
    expect(JSON.parse(st.data.get(PLAYERS_KEY)!)[id]).toEqual({ ...save, reading: 3 });
    // ...and every read normalizes it down onto each workshop. The stored copy stays as written (the rewrite
    // in `normalizedPlayers` only triggers on the top-level level, rulesVersion or unlockedAspects), which is
    // harmless because the normalization runs on load.
    const raised = new SaveStore(st).player(id)!;
    expect(raised).toEqual(at(3));
    store.setPlayer(id, { ...raised, reading: 1 });
    expect(store.player(id)).toEqual(at(1));
  });

  it('migrates all four legacy profile levels and preserves both workshops’ progress', () => {
    const st = memStorage();
    const levels = [['starter', 1], ['easy', 2], ['medium', 2], ['hard', 3]] as const;
    const fixtures = Object.fromEntries(levels.map(([reading, level]) => {
      const save = engine.newPlayerSave(level, 17);
      const workshops = Object.fromEntries(WORKSHOP_IDS.map(id => {
        const { unlockedAspects: _count, startingAspects: _starting, pendingAspects: _pending, ...board } = engine.progressOf(save, id);
        const original = board.challenges[board.active[0]];
        const oldCard = {
          ...original, id: 'legacy-win', intro: { easy: 'Saved intro.' },
          stages: original.stages.map(stage => ({
            ...stage, requirements: stage.requirements.map(req => ({
              ...req, text: { easy: 'Saved story.', medium: 'Saved level-two story.', hard: 'Saved level-three story.' },
              hint: { ...req.hint, text: { easy: 'Saved hint.' } },
            })),
          })),
        };
        const owned = id === 'race' ? 'wheels.mud' : id === 'dino' ? 'teeth.sharp' : 'clothes.barkArmor';
        const part = engine.catalog(id).variants.find(v => v.id === owned)!;
        const model = { ...board.model, [part.aspect]: part.id };
        return [id, {
          ...board, easy: reading === 'starter' || reading === 'easy' || undefined, rulesVersion: 14,
          model, wallet: 29, bought: [part.id], overrides: { [part.id]: 'open' },
          buddies: { unlocked: BUDDY_KINDS.slice(0, 2), selected: BUDDY_KINDS[1], progress: 6 },
          lastWin: model, firstWins: 1,
          active: ['legacy-open', ...board.active.slice(1)],
          challenges: { ...board.challenges, 'legacy-win': oldCard, 'legacy-open': { ...oldCard, id: 'legacy-open' } },
          completed: { 'legacy-win': { build: model, wonAt: 42, payout: 2 } },
        }];
      }));
      return [reading, { ...save, reading, lastWorkshop: 'dino', workshops }];
    }));
    st.data.set(PLAYERS_KEY, JSON.stringify(fixtures));

    const players = new SaveStore(st).players();
    expect(JSON.parse(st.data.get(PLAYERS_KEY)!)).toEqual(players);
    for (const [legacy, level] of levels) {
      const player = players[legacy];
      expect(player).toMatchObject({ reading: level, lastWorkshop: 'dino', buddySeed: 17 });
      for (const id of WORKSHOP_IDS) {
        const progress = player.workshops[id]!;
        const old = fixtures[legacy].workshops[id];
        expect(progress).toMatchObject({
          rulesVersion: challengeRulesVersion(id), firstWins: 1, completed: old.completed, wallet: old.wallet,
          bought: old.bought, buddies: { ...old.buddies, progress: 1 }, model: old.model, lastWin: old.lastWin, overrides: old.overrides,
        });
        expect(progress.unlockedAspects).toBe(legacy === 'starter' || legacy === 'easy' ? 6 : 10);
        expect(progress).not.toHaveProperty('easy');
        expect(progress.active).toHaveLength(3);
        expect(progress.challenges).not.toHaveProperty('legacy-open');
        const saved = progress.challenges['legacy-win'];
        expect(saved.intro[1]).toBe('Saved intro.');
        expect(saved.stages[0].requirements[0].text).toEqual({ 1: 'Saved story.', 2: 'Saved level-two story.', 3: 'Saved level-three story.' });
        expect(saved.stages[0].requirements[0].hint.text[1]).toBe('Saved hint.');
      }
    }
    expect(new SaveStore(st).players()).toEqual(players);
  });
  it('reuses normalized player saves but returns detached mutable snapshots', () => {
    const st = memStorage();
    const save = engine.newPlayerSave(1);
    save.workshops.dino = engine.progressOf(save, 'dino');
    st.data.set(PLAYERS_KEY, JSON.stringify({ p1: save }));
    const normalize = vi.spyOn(engine, 'normalizeSave');
    const store = new SaveStore(st);

    const first = store.player('p1')!;
    expect(normalize).toHaveBeenCalledTimes(1);
    const second = store.player('p1')!;
    expect(normalize).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(second.workshops).not.toBe(first.workshops);

    first.workshops.dino!.wallet = 0;
    expect(store.player('p1')!.workshops.dino!.wallet).toBe(save.workshops.dino.wallet);
    expect(normalize).toHaveBeenCalledTimes(1);
  });
  it('observes external writes and invalidates normalized saves after setPlayer', () => {
    const st = memStorage();
    st.data.set(PLAYERS_KEY, JSON.stringify({ external: engine.newPlayerSave(1) }));
    const normalize = vi.spyOn(engine, 'normalizeSave');
    const store = new SaveStore(st);

    expect(store.player('external')?.reading).toBe(1);
    expect(normalize).toHaveBeenCalledTimes(1);
    st.data.set(PLAYERS_KEY, JSON.stringify({ external: engine.newPlayerSave(3) }));
    expect(store.player('external')?.reading).toBe(3);
    expect(normalize).toHaveBeenCalledTimes(2);

    const id = createProfile('Cache Test')!.id;
    store.setPlayer(id, engine.newPlayerSave(2));
    expect(store.player(id)?.reading).toBe(2);
    expect(normalize).toHaveBeenCalledTimes(4);
    store.setPlayer(id, engine.newPlayerSave(3));
    expect(store.player(id)?.reading).toBe(3);
    expect(normalize).toHaveBeenCalledTimes(6);
  });
  it('device save defaults to Admin Mode off and persists', () => {
    const st = memStorage();
    const store = new SaveStore(st);
    expect(store.device()).toEqual({ version: 1, adminMode: false });
    store.setDevice({ version: 1, adminMode: true });
    expect(JSON.parse(st.data.get(DEVICE_KEY)!).adminMode).toBe(true);
    expect(new SaveStore(st).device().adminMode).toBe(true);
  });
  it('survives corrupt data and missing storage', () => {
    const st = memStorage();
    st.data.set(PLAYERS_KEY, '{not json');
    expect(new SaveStore(st).players()).toEqual({});
    const mem = new SaveStore(null);
    const id = createProfile('Memory Save')!.id;
    mem.setPlayer(id, engine.newPlayerSave(1));
    expect(mem.player(id)?.reading).toBe(1);
  });
  it('survives a storage that throws', () => {
    const bad: StorageLike = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const store = new SaveStore(bad);
    store.setDevice({ version: 1, adminMode: true });
    expect(store.device().adminMode).toBe(true);
  });
  it('ignores a late write after the shared profile has been deleted', () => {
    const st = memStorage();
    const store = new SaveStore(st);
    const id = createProfile('Late Write')!.id;
    deleteProfile(id);
    store.setPlayer(id, engine.newPlayerSave(3));
    expect(st.data.has(PLAYERS_KEY)).toBe(false);
  });
  it('does not redirect a retired pane save over the merged target save', () => {
    const shared = memStorage();
    vi.stubGlobal('localStorage', shared);
    const st = memStorage();
    const store = new SaveStore(st);
    const source = createProfile('Old Player')!.id;
    const target = createProfile('Kept Player')!.id;
    shared.setItem('hub.profiles', JSON.stringify(listProfiles()));
    const combined = engine.newPlayerSave(3);
    store.setPlayer(target, combined);
    expect(retireLocalProfile(source, target)).toBe(true);
    store.setPlayer(source, engine.newPlayerSave(1));
    expect(store.player(target)?.reading).toBe(3);
    expect(store.player(source)).toBeNull();
  });
});
