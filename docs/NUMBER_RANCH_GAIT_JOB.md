# Codex job: fix the Quaternius trot gait, evaluate it as the default model

Self-contained handoff so this can be started by hand. Claude set the worktree up but did not run
the job — Codex hit its usage limit on the first attempt and wrote nothing.

## Launch it

The worktree is **already created and ready**, branched from `feature/nr-ui-lasso` at `78d3ef73`,
with the `node_modules` junction linked and `npm run assets` already run:

```
C:/Users/osomo/orca/workspaces/BrainRacer/nr-gait      branch: pkg/nr-gait
```

From a shell **inside that directory**:

```
cd C:/Users/osomo/orca/workspaces/BrainRacer/nr-gait
codex --write --model gpt-6.1-terra --effort high
```

Then paste everything under "The task" below as the prompt.

Why those flags: `--write` or it runs read-only and returns findings having changed nothing (this
has bitten us before); `--model` explicitly, because the config default is Sol and an unpinned job
silently runs at the ceiling. Terra suits this — real investigation, but a bounded one.

If the quota is gone again, the fallback is a Claude Sonnet sub-agent with the same prompt; the job
is well-specified enough not to need the stronger model.

---

## The task

### Context

You are in the BrainRacer repo, in the git worktree
`C:/Users/osomo/orca/workspaces/BrainRacer/nr-gait` on branch `pkg/nr-gait`. Work only inside that
worktree, with absolute paths. Read `CLAUDE.md` and `AGENTS.md` there first.

**Rules.** Never run `git stash` — the stash is shared across worktrees and will eat another
agent's work. Never delete or replace the `node_modules` junction; it links to the real one and
removing it wipes the main `node_modules`. Never switch branches, never push, never merge. Make
exactly ONE commit on `pkg/nr-gait` when done, staging by explicit path (never `git add -A`). If
`git commit` fails with an `index.lock` permission error, retry once; if it still fails, say so
plainly in your report and leave the work uncommitted rather than stopping silently. The shell is
PowerShell on Windows: `&&` is a parse error, use `;`. Run unit tests with
`npm test -- shared/horse-renderer apps/numberranch` — **not** `npx vitest`, and **not**
`node scripts/vitest.mjs run <path>`, because the wrapper injects `run` itself and a path there
silently filters to a subset of the suite.

### The bug

Horses render in 3D from a baked pose atlas. Four gaits: `stand`, `walk`, `trot`, `gallop`. On the
**Quaternius** model the user reports:

> "The 2nd speed movement (canter?) that's one before gallop has an issue where the feet tips
> don't move with their legs, but otherwise it looks good."

"One before gallop" is **trot**. The other three gaits look right.

### Diagnosis to verify — do not assume it is correct

In `shared/horse-renderer/horseAssets.ts`:

- `clipForGait` (~line 119) is typed `Exclude<Gait, 'trot'>` and maps only `stand`→Idle,
  `walk`→Walk, `gallop`→Gallop. **The Quaternius GLB appears to have no trot clip.**
- In the bake callback (~line 195), `if (source === 'quaternius' && gait !== 'trot')` plays the
  real GLB clip; otherwise it falls through to the procedural `poseJoints`. So Quaternius trot —
  and only trot — is procedurally posed while every other gait plays authored animation. That
  matches "only this one gait is wrong".
- `poseJoints` in `shared/horse-renderer/poses.ts` only rotates joints whose name ends in `Hip` or
  `Knee`. `QUATERNIUS_JOINT_NAMES` maps two bones per leg (`FrontUpperLeg.L`, `FrontLowerLeg.L`,
  …) and **no hoof or fetlock bone**.
- `mixer.stopAllAction()` does not restore bones to bind pose. So during the trot bake, any bone
  outside the joint map — including hooves — plausibly keeps whatever rotation the *previously
  baked* gait left it at (gaits bake in order stand, walk, trot, gallop, so trot would inherit
  walk's final frame), frozen while the mapped leg bones animate. That reads exactly as "feet tips
  don't move with their legs".

**Verify before fixing.** Dump the actual animation clip names in
`shared/horse-renderer/assets/quaternius.glb`, and its full bone hierarchy and bone names. There
may well be a usable clip (`Trot`, `Run`, `Canter`) that was simply never wired up — if so, wiring
it up is a far better fix than improving the procedural fallback. A throwaway Node script to
introspect the GLB is fine; delete it before committing, or keep it and say why.

### Deliverables

1. **Fix the trot gait for Quaternius** so the feet move correctly with the legs. Pick the best fix
   for what you actually find:
   - a suitable authored clip exists in the GLB → use it (best outcome);
   - otherwise make the procedural path correct: reset the skeleton to bind pose before
     `poseJoints` so no stale rotation leaks between gaits, and/or map the hoof/fetlock bones and
     give them motion in `poseJoints`.

   Explain in your report why you chose what you chose, and what you found in the GLB.

2. **Check whether KernelCAD has the same latent bug.** It always uses `poseJoints`, for every
   gait, so a stale-bone or unmapped-hoof root cause may affect it too. Report what you find; fix
   it if it is the same cause and the fix is safe.

3. **Evaluate Quaternius as the default model.** The current default is
   `INITIAL_GRAPHICS.model: 'kernelcad'` in `apps/numberranch/config.ts`. Compare the two on
   triangle count, baked atlas bytes and load time (`BakedHorse` already reports `triangles` and
   `bytes`; `shared/horse-renderer/metrics.ts` exists for render metrics).
   **Report a recommendation with the numbers — do NOT change the default yourself**, that line is
   owned by another job and would conflict. Context: the target device is an ONN TV box with a
   Mali-G310 GPU, recently measured holding 60 FPS at KernelCAD with full render resolution, 30 Hz
   animation and two players. There is headroom, but it is a weak GPU.

### Scope

You own `shared/horse-renderer/**` and `apps/horse-sandbox/**`. Do **not** edit
`apps/numberranch/**` (parallel jobs own it, including `config.ts`), `src/**`, or any contract file
listed in CLAUDE.md rule 1.

### Done criteria

- `npm run typecheck` exits 0.
- `npm test -- shared/horse-renderer apps/numberranch` passes.
- Vitest tests next to the source for any pure logic touched. A regression test that every gait
  produces distinct, non-stale hoof positions in the baked atlas is especially valuable — this bug
  is invisible without one.
- One commit on `pkg/nr-gait`.

### Report back

Root cause (what you actually found in the GLB, versus the diagnosis above — say plainly if it was
wrong) · the fix and why · whether KernelCAD shared the bug · Quaternius-vs-KernelCAD numbers and
your default-model recommendation · files changed · tests added · what a human should check by
hand. The user does visual checks themselves, so skip screenshots.

---

## After it finishes

```
cd C:/Users/osomo/orca/workspaces/BrainRacer/nr-gait
git log -1 --stat
npm run typecheck
npm test -- shared/horse-renderer apps/numberranch
```

Then merge into the integration branch and clean up:

```
cd C:/Users/osomo/orca/workspaces/BrainRacer/nr-ui
git merge --no-ff pkg/nr-gait
cmd /c rmdir C:\Users\osomo\orca\workspaces\BrainRacer\nr-gait\node_modules
git worktree remove --force C:/Users/osomo/orca/workspaces/BrainRacer/nr-gait
git branch -D pkg/nr-gait
```

**Unlink the junction before removing the worktree**, or the real `node_modules` goes with it.

If the recommendation is to switch, the default model lives at `INITIAL_GRAPHICS.model` in
`apps/numberranch/config.ts` — change it on the integration branch after merging, not in the job.
