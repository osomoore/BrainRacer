import Phaser from 'phaser';
import { buildRig } from '../art';
import { preloadFaeryHeads } from '../art/faery/composite';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { createWorkshopAudio, preloadWorkshopAudio } from '../audio';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { engine } from '../logic';
import { solve } from '../logic/solver';
import { starterChallenge } from '../logic/starters';
import { defaultModel } from '../logic/stats';
import { playRun } from '../run/runner';

/** Runs the production player in either pane size with an editable challenge level. */
export default class FaeryThornHedge extends Phaser.Scene {
  constructor() { super('FaeryThornHedge'); }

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
    const scenario = catalog.scenarios.find((s) => s.id === 'thornHedge')!;
    const facets = params.get('facet') === 'both' ? scenario.facets
      : [scenario.facets[params.get('facet') === 'push' ? 1 : 0]];
    const challenge = starterChallenge(catalog, {
      id: 'preview-thorn-hedge',
      stages: [{ scenario: scenario.id, facets: facets.map((f) => ({
        facet: f.id, level: f.levels.find((l) => l === Number(params.get('level') ?? 1)) ?? f.levels.at(-1)!,
      })) }],
    });
    const base = defaultModel(catalog);
    const requirements = challenge.stages[0].requirements;
    const passing = params.get('pass') === '0' ? requirements.slice(0, -1) : requirements;
    const checks = passing.flatMap((r) => r.checks);
    const preferred = { ...base };
    for (const req of passing) {
      if (req.facet === 'thornHedge.over') preferred.wings = 'wings.dragonfly';
      if (req.facet === 'thornHedge.push') {
        preferred.clothes = 'clothes.barkArmor';
        if (req.level > 1) preferred.head = 'head.helmet';
      }
    }
    const model = checks.length
      ? solve(catalog, checks, new Set(catalog.variants.map((v) => v.id)), { ref: preferred })?.build ?? preferred
      : base;
    const result = engine.evaluate('faery', model, challenge);
    const w = params.get('split') === '1' ? 960 : 1920;
    this.cameras.main.setViewport((1920 - w) / 2, 0, w, 1080);
    const audio = createWorkshopAudio(this.game);
    const run = playRun({
      scene: this, origin: { x: 0, y: 0 }, size: { w, h: 1080 },
      workshop: 'faery', challenge, model, result, buildRig, audio, seed: challenge.seed,
    });
    this.events.once('shutdown', () => run.destroy());
  }
}
