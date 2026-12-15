# Faery Tale playtest handoff

The live playtest checkout is `.worktrees/faery-playtest` on `feature/faery-playtest` at `8ba1184`. Start a fresh worktree and task branch from `docs/faery-playtest-handoff` to carry forward this handoff and the updated delegation guidance. Read [AGENTS.md](../AGENTS.md), [CLAUDE.md](../CLAUDE.md), [STATUS.md](STATUS.md), and [NEXT.md](NEXT.md) before editing.

## Restart the local playtest

From the BrainRacer workspace root on the Windows host:

```powershell
Set-Location .worktrees/faery-playtest
$env:VITE_ALLOW_QUESTIONS_OFF = '1'
npm run dev -- --configLoader runner --host 127.0.0.1 --port 5330 --strictPort
```

Open [Adventure Workshop](http://127.0.0.1:5330/workshop.html), select a profile, and choose **Faery Tale**. Keep the exact origin `http://127.0.0.1:5330` for that browser's existing local profiles and saves. If the link stops loading, check port 5330 and restart it from the playtest checkout. A different port or hostname uses different browser storage. These links run on the Windows host.

| Check | Preview |
| --- | --- |
| Big Bridge, the Frog Pond card | [Success](http://127.0.0.1:5330/workshop.html?dev=FaeryWandRuns&scenario=frogPond&split=1), [retry](http://127.0.0.1:5330/workshop.html?dev=FaeryWandRuns&scenario=frogPond&pass=0&split=1) |
| Big Hill, the Thorn Hedge fly-over card | [Level 3 bounce](http://127.0.0.1:5330/workshop.html?dev=FaeryThornHedge&facet=over&level=3&pass=0&split=1) |
| Wardrobe motion | [Stand, Step, Hover](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&shoes=climbing), [Ballet Shoes](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&shoes=ballet) |
| Animal motion | [Sunny Meadow](http://127.0.0.1:5330/workshop.html?dev=FaeryBuddyArt&frog=hop&split=1) |
| Supplied scene art | [Troll steps aside](http://127.0.0.1:5330/workshop.html?dev=FaeryNewScenes&set=troll&state=after&split=1), [Pumpkin Stagecoach and pony](http://127.0.0.1:5330/workshop.html?dev=FaeryNewScenes&set=stagecoach&state=after&split=1) |

## Current behavior

- The Faery room uses a light meadow with drifting clouds, a single roaming buddy, and ten open gear stations with distinct icons. Wings sit 13 design pixels higher and flutter at idle. The Faery room has no World button or World shortcut.
- Faery prices, rewards, and the wallet use Butterflies. On a profile's first Faery playtest setup, its balance is raised to at least 100. The saved `faeryPlaytestFunded` marker prevents a refill after spending. On the live build, the Shadow Cloak purchase equipped the item and took the balance from 100 to 96. The temporary setup lives in `apps/workshop/logic/save.ts` and `apps/workshop/config.ts`.
- Big Bridge has painted Frog Pond scenery and success and retry beats. Big Hill lets the faery advance to the curved bramble edge before the rebound. These labels map to `frogPond.spell` and `thornHedge.over` in the story editor.
- All 59 art review jobs are resolved. The installed selection and supplied replacements are on the playtest branch. The coach pony is option 4, seed `3662419204`. The original picker worktrees still hold their votes and local candidate PNGs. The earlier session handoff on `docs/faery-session-handoff` at `cecb034` lists their ports and storage paths. Its vote counts are historical.
- Dedicated playable scenarios currently cover Thorn Hedge, Frozen Door, Mouse’s Little Door, Palace Ball, and Frog Pond. The remaining cards use the shared fallback unless they have a dedicated player in `apps/workshop/run/faery/`. Stagecoach and Troll Bridge have art previews.

## Continue from here

1. Playtest the Faery room and dedicated runs on touch and controller, solo and in split-screen. Check front/profile switching, buying and equipping from the open stations, both outcomes on Big Bridge, and the Big Hill bounce at each level.
2. Bring the user's wording edits into [phrases.ts](../apps/workshop/content/faery/phrases.ts) and [stories.ts](../apps/workshop/content/faery/stories.ts). The [story editor README](../tools/story-edit/README.md) records the export workflow. Match each reading tier and level to the action and keep template placeholders such as `{parts}`. For wording changes, bump the challenge rules version so unfinished cards redeal on load and completed cards and purchases are retained. Update checks and staging together if the wording changes the required action.
3. Build dedicated staging for Caught in the Rain, Big Bad Wind, Hot Sunny Field, Dark Wood, Tall Tower, Troll’s Bridge, Beanstalk, Mice Follow the Tune, Pumpkin Coach, and Straw to Gold as their wording is settled. Caught in the Rain has an approved shelter and a [scene preview](http://127.0.0.1:5330/workshop.html?dev=FaeryRainyWalk&outfit=umbrella). Hair color choices are a later art task. The new story art studies still need catalog requirements and outcomes before becoming playable cards.
4. Revisit the temporary wallet and station setup before release. Keep existing save data intact when changing the playtest defaults.

## Verification and delegation

At `8ba1184`, typecheck, 2,264 unit tests, and the four focused Faery browser tests passed. The browser run built the production bundle. The broader Playwright suite had an existing discovery failure reading `import.meta.env.MODE` in `apps/workshop/platform/target.ts`.

```powershell
npm run typecheck
npm test -- --maxWorkers=4
$env:BRAINRACER_E2E_PORT = '5338'
npm run e2e -- faeryPalaceBall faeryWandRuns faeryThornHedge --workers=1
```

Use GPT-6 Luna by default for bounded work outside art and system architecture. The driver owns art, architecture, and final integration. Give each writer an exclusive worktree and assign separate preview and E2E ports. The user asked to apply this delegation preference in ordinary Codex-led sessions as well as Claude-delegated jobs.
