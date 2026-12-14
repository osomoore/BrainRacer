# Faery Tale session handoff

The art review can wait until the user is back at the Windows host. The review state lives in seven
local worktrees. A fresh session can work on wording, gameplay, or another BrainRacer task in its
own checkout while the reviews stay open.

## Start the next session

> Read this handoff and the project instructions in AGENTS.md and CLAUDE.md. Keep the Faery Tale
> candidate files, saved votes, and review servers in their original worktrees. Work on the new
> task in a separate worktree and branch. I’ll tell you what to tackle next. Treat the art picks
> as pending until I return to the review.

For Faery work that needs the latest source shapes and previews, branch from `art/faery-new-batch`
at `12f5c1c`. Read [FAERY.md](FAERY.md), [FAERY_ART_HANDOFF.md](FAERY_ART_HANDOFF.md), and the
current [STATUS.md](STATUS.md) and [NEXT.md](NEXT.md) in that checkout. For unrelated work, find the
appropriate base with `git worktree list`. The main workspace checkout had local Stunt Track Builder
edits at handoff. Choose an exclusive checkout and distinct server and test ports.

## Voting links for the Windows host

The figures below are a snapshot. Each picker writes to its own `apps/workshop/art/paint/picks.json`.
The picker and preview links use localhost on the machine running the servers.

| Batch | Worktree under `.worktrees` | Saved picks / jobs | Local picker | Local preview |
| --- | --- | ---: | --- | --- |
| Caught in the Rain | `faery-rainy-walk` | 1 / 1 | [5203](http://localhost:5203/) | [Rain and Umbrella](http://localhost:5289/workshop.html?dev=FaeryRainyWalk&split=1&outfit=umbrella) |
| Animal buddies, butterflies, pendant, and Sunny Field | `faery-buddy-batch` | 8 / 8 | [5294](http://localhost:5294/) | [Meadow and butterfly wallet](http://localhost:5292/workshop.html?dev=FaeryBuddyArt&split=1&candidate=2&frog=hop) |
| Frog Pond | `faery-pond-batch` | 4 / 4 | [5298](http://localhost:5298/) | [Pond and frog hop](http://localhost:5296/workshop.html?dev=FaeryFrogPondArt&split=1&candidate=2&hop=1) |
| Dark Wood | `faery-dark-wood` | 4 / 4 | [5302](http://localhost:5302/) | [Breadcrumbs by lantern light](http://localhost:5300/workshop.html?dev=FaeryDarkWoodArt&split=1&candidate=2) |
| The Mice Follow the Tune | `faery-mice-batch` | 0 / 3 | [5306](http://localhost:5306/) | [Mouse parade](http://localhost:5304/workshop.html?dev=FaeryPiperArt&split=1&candidate=2) |
| Remaining scene art and Ballet Shoes | `faery-rest-batch` | 0 / 26 | [5310](http://localhost:5310/) | [Pumpkin Coach](http://localhost:5308/workshop.html?dev=FaeryArtFinish&set=coach&state=after&split=1&candidate=2), [Ballet Shoes](http://localhost:5308/workshop.html?dev=FaeryPoseStudy&shoes=ballet&candidate=2) |
| New story ideas and troll step-aside | `faery-new-batch` | 0 / 13 | [5314](http://localhost:5314/) | [Ice castle](http://localhost:5312/workshop.html?dev=FaeryNewScenes&set=iceCastle&state=after&split=1&candidate=2), [Troll steps aside](http://localhost:5312/workshop.html?dev=FaeryNewScenes&set=troll&state=after&split=1&candidate=2) |

**42 of 59 jobs are open** across Mice, Remaining Scene Art, and New Stories. The seven worktrees
hold **197 candidate PNGs**. Rain’s voted shelter is installed in its preview and committed as
`f40f051` on `art/faery-rainy-walk`. The 16 Buddy, Pond, and Dark Wood picks are saved as
working-tree edits in their respective `picks.json` files and await application. Keep those edits
and the ignored `art-candidates/` and `art-src/` directories with their original worktrees.
A branch or fresh clone carries the source shapes, so retain the original worktrees for voting.

For a picker that needs restarting, use a terminal in the corresponding worktree and set its
picker port from the table. In a second terminal from the same worktree, start Vite on its preview
port. For example, for New Stories:

```powershell
# From the workspace root, in each terminal
Set-Location .worktrees/faery-new-batch

# Picker terminal
$env:ART_PICK_PORT = '5314'
npm run art:pick

# Preview terminal
npm run dev -- --port 5312 --strictPort
```

Existing servers started for the handoff write logs to `art-src/server-logs/` in each worktree.
The picker reads the saved candidates from disk. Start local ComfyUI if a later task needs a new
render, following the launcher instructions in [FAERY_ART_HANDOFF.md](FAERY_ART_HANDOFF.md).

## Work that can move ahead

- **Story text.** Use the [story editor notes](../tools/story-edit/README.md) to plan a New Reader
  pass. Start with the playable cards and make the question, success, and retry hint tell the same
  story as the visible action. The editor export is a snapshot of `FAERY_CATALOG`. Refresh it
  when card content changes. The game text lives in `apps/workshop/content/faery/phrases.ts` and
  `stories.ts`.
- **Gameplay staging.** Thorn Hedge, Frozen Door, Mouse’s Little Door, and Palace Ball have
  dedicated playable runs. For an existing card that still needs one, sketch pass and fail beats
  with code shapes and keep the logic in the normal Faery catalog and run paths. Caught in the Rain
  has an approved shelter and an art preview to start from. The remaining scene views are art
  previews for layout and reuse.
- **New story design.** Tower Escape, Build an Ice Castle, Frog Prince, the pony-drawn Pumpkin
  Stagecoach, and Frozen Land have before/after art to prototype from. Settle the requirements,
  story outcomes, and tier placement before adding or changing cards. Keep the ice castle’s gate
  opening, the shared frog/prince crown, and the coach’s pumpkin silhouette recognizable.
- **Other BrainRacer work.** Start from the appropriate project branch for the requested task.
  Use a unique Vite port and `BRAINRACER_E2E_PORT` when running a second checkout.

## When the user returns to art

1. Recheck the picker API or the exact job keys in each worktree’s `picks.json`. Finish voting in
   the three open batches or resume whichever one the user chooses.
2. Apply approved votes in the original batch with `npm run art:paint -- --apply-picks`. Review the
   manifest and PNG diff for the intended keys. The command can apply any local vote with a matching
   candidate, so verify the diff before committing.
3. Once the base looks are selected, fit matching movement and level variations. The pending
   follow-through includes frog takeoff and landing, squirrel and wren alternate poses, other
   footwear and long skirt hems, and the larger hedge and ice-seal shapes. Use the Ballet Shoes
   pose study as the footwear reference. The pendant is an art sample for the proposed jewelry slot.

The latest art branch passed typecheck, 2,263 unit tests, and four focused Faery browser tests.
For gameplay changes, use Edge and isolate the focused Faery suite if the full Playwright
discovery hits the existing `import.meta.env.MODE` error. The two-pane controller checks have
timed out under concurrent paint load and passed when rerun serially.
