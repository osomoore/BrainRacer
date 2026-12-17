import Phaser from 'phaser';
import { buildRig } from '../../art';
import { preloadFaeryHeads } from '../../art/faery/composite';
import { paintedReady, preloadPaintedArt } from '../../art/paint/painted';
import { createWorkshopAudio, preloadWorkshopAudio } from '../../audio';
import { FAERY_CATALOG } from '../../content/faery/catalog';
import { engine } from '../../logic';
import { solve } from '../../logic/solver';
import { starterChallenge } from '../../logic/starters';
import { defaultModel } from '../../logic/stats';
import { playRun } from '../../run/runner';

/** Runs the production player in either pane size with an editable challenge level. */
export class FaeryRunPreview extends Phaser.Scene {
  constructor(key: string, private readonly scenarioIds: readonly string[]) { super(key); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
    preloadWorkshopAudio(this);
  }

  async create(): Promise<void> {
    await paintedReady();
    if (!this.scene.isActive()) return;
    const params = new URLSearchParams(location.search);
    const catalog = FAERY_CATALOG;
    const scenario = catalog.scenarios.find((s) => s.id === params.get('scenario') && this.scenarioIds.includes(s.id))
      ?? catalog.scenarios.find((s) => s.id === this.scenarioIds[0])!;
    const requestedFacet = params.get('facet');
    const facets = requestedFacet === 'all' || requestedFacet === 'both'
      ? scenario.facets
      : [scenario.facets.find((f) => f.id === `${scenario.id}.${requestedFacet}`) ?? scenario.facets[0]];
    const challenge = starterChallenge(catalog, {
      id: `preview-${scenario.id}`,
      stages: [{ scenario: scenario.id, facets: facets.map((f) => ({
        facet: f.id, level: f.levels.find((l) => l === Number(params.get('level') ?? 1)) ?? f.levels.at(-1)!,
      })) }],
    });
    const base = defaultModel(catalog);
    const requirements = challenge.stages[0].requirements;
    const level = requirements[0].level;
    // At advanced levels the wrong build can have the right effect and still lack strength.
    if (level > 1 && scenario.id === 'frozenDoor') base.element = 'element.fire';
    if (level > 1 && scenario.id === 'mouseDoor') base.wand = 'wand.shrink';
    if (level > 1 && requirements[0].facet === 'palaceBall.style') base.clothes = 'clothes.ballGown';
    const passing = params.get('pass') === '0' ? requirements.slice(0, -1) : requirements;
    const checks = passing.flatMap((r) => r.checks);
    const preferred = { ...base };
    for (const req of passing) {
      if (req.facet === 'thornHedge.over') preferred.wings = 'wings.dragonfly';
      if (req.facet === 'frozenDoor.melt') preferred.element = 'element.fire';
      if (req.facet === 'mouseDoor.shrink') preferred.wand = 'wand.shrink';
      if (req.facet === 'palaceBall.style') preferred.clothes = 'clothes.ballGown';
      if (req.facet === 'palaceBall.arrive') {
        if (params.get('route') === 'run') preferred.shoes = 'shoes.ruby';
        else preferred.wings = 'wings.dragonfly';
      }
      if (req.facet === 'palaceBall.slipper') preferred.shoes = 'shoes.glass';
      if (req.facet === 'thornHedge.push') {
        preferred.clothes = 'clothes.barkArmor';
        if (req.level > 1) preferred.head = 'head.helmet';
      }
    }
    const model = checks.length
      ? solve(catalog, checks, new Set(catalog.variants.map((v) => v.id)), { ref: preferred })?.build ?? preferred
      : base;
    // Visual check hook for the equipped Friend (e.g. `&friend=friend.squirrel`): the solver has no reason to
    // pick a friend for these scenarios, so without this nothing would ever show up in a preview.
    const friend = params.get('friend');
    if (friend) model.friend = friend;
    const result = engine.evaluate('faery', model, challenge);
    const w = params.get('split') === '1' ? 960 : 1920;
    this.cameras.main.setViewport((1920 - w) / 2, 0, w, 1080);
    const audio = createWorkshopAudio(this.game);
    const run = playRun({
      scene: this, origin: { x: 0, y: 0 }, size: { w, h: 1080 },
      workshop: 'faery', challenge, model, result, buildRig, audio, seed: challenge.seed,
      faeryFriend: model.friend,
    });
    this.events.once('shutdown', () => run.destroy());
  }
}
