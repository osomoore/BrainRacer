# BrainRacer — instructions for Codex (and other non-Claude agents)

Read `CLAUDE.md` first: it holds the project conventions and rules, and they apply to you too. Then `docs/STATUS.md` (current behavior, tunables, how to test) and `docs/NEXT.md` (backlog, follow-ups, playtest checklist). This file only covers what differs when Codex is the driver.

## Codex as the driver (replaces the "orchestrator + sub-agents" split)
- Treat the Phaser-first rule in `CLAUDE.md` as an architecture requirement for new games. Verify an early playable scene in the browser on touch and controller before building out the full interface.
- You are the orchestrator for this session, so the "contracts are orchestrator-owned" rule (`src/core/types.ts`, `events.ts`, `race.ts`, `services.ts`, `assetKeys.ts`) now means: you may edit them, but only deliberately and with tests/typecheck passing, since every system depends on them.
- **Use your own branch for each task** (e.g. `feature/<task>` from `dev`). Do not work directly on `dev`, and do not edit or switch branches in a checkout another agent is using. Commit and test on that task branch. Get explicit user approval before merging it into another branch; push only with separate authorization. Do not merge into `main` unless the user asks.
- Commit in small steps with clear messages. The user's CLAUDE-side sessions append a `Co-Authored-By` trailer; for Codex commits use your own trailer or none.
- Before every commit: `npm run typecheck && npm test`. Before declaring a feature done: `npm run e2e` (it does a full production build, which also catches file-encoding problems that typecheck and tests miss).
- Files must be UTF-8. On Windows PowerShell, `Set-Content`/`Out-File` can write Windows-1252 and silently break `vite build` (this happened in session 2 with a "…" character). Prefer your editor's file writes, or pass `-Encoding utf8`.

## Delegation in Codex-led sessions

- Default to lower-tier subagents for bounded work outside art and system architecture. Delegate codebase scans, UI and gameplay implementation, test runs, screenshots, and documentation. Keep art direction, art creation, system architecture, and final integration with the driver.
- From Sol, request `gpt-6-luna` explicitly with `fork_turns: "none"`. Give the agent the absolute checkout path, task context, owned files, and expected verification. Read-only agents can inspect the same checkout. Parallel writers get exclusive worktrees and distinct ports.
- Review and verify delegated results before integration. If Luna is unavailable, use an available lower-tier model or handle the work directly and report the fallback when the user requested Luna specifically.

## Token budget and sub-agents (Claude-delegated jobs)
When Claude hands you a job (e.g. a `docs/CODEX_JOBS.md` entry), the user's Codex quota is shared and limited:
- **Model choice:** Sol is for drawing art and shapes only (painted/code-drawn artwork, part silhouettes). Everything else goes to a
  lower-tier sub-agent: UI layout and screen code, moving or renaming files, import rewrites, test runs, builds, screenshots,
  searches. Keep the top model for design decisions and reviewing the helpers' work.
- **Checks:** run typecheck, `npm test` and (outside a sandboxed worktree only) at most the one e2e spec your job touches, then commit. Don't loop on screenshots or the
  full e2e suite; Claude runs those after your hand-back and sends fixes back to you. This replaces the "`npm run e2e` before
  declaring done" rule above for delegated jobs.
- **Budget:** stop at about 15% of the 5-hour window used by this job (or 90% of the whole window, whichever comes first): commit WIP
  (`WIP:` message), write a "Resume from here" note under the job, and stop.
- **Report** which sub-agents/models you used for what, in your final hand-back.
- **Worktree sandbox (Windows):** a job worktree's `node_modules` is a junction to the main checkout, so your sandbox cannot write
  into it (EPERM on `node_modules/.vite-temp`, `.vite` caches, Playwright output there). Known-good commands:
  - `npm run typecheck`, and `npm test` (the wrapper already passes `--configLoader runner`; filter with a path, e.g.
    `npm test -- apps/workshop/logic/board.test.ts`, while iterating, and run the full suite once at the end).
  - `npm run build:store` works (it uses the runner loader). The web build (`npm run build`, `npm run e2e`) does NOT work in the
    sandbox: the PWA plugin breaks under the runner loader. Do not write temporary Vite/Playwright configs to work around it;
    skip e2e and say so in your hand-back. Claude runs the e2e suite after your hand-back.
  - Don't start dev/preview servers for checks unless the job is visual; if you must, use `--configLoader runner` and a free port.

## Environment quick facts
- Windows, Node 24. Use `npm test`, not `npx vitest` (the wrapper fixes a drive-letter-case bug).
- After cloning or after adding scene images: `npm run assets` (regenerates `src/data/scenes.json` and copies PNGs to `public/scenes/`).
- Questions are mandatory unless `VITE_ALLOW_QUESTIONS_OFF=1` (see STATUS.md). `npm run dev` and e2e set it automatically and dev defaults to questions off; for a manual build/preview set it yourself.
- Dev server: `npm run dev` → http://localhost:5173 (game launcher; Brain Racer is `/racer.html`, query strings on the root forward there). Skip menus with `/?race=2&seed=3` (also `&round=60&debug=1&dino=now&heat=100&rewards=1`). Dev scenes: `?dev=<FileName>` for `src/scenes/dev/<FileName>.ts`.
- Visual checks: Playwright with Edge (`chromium.launch({ channel: 'msedge' })`) at 1920×1080. The bundled headless shell is software-rendered and very slow.
- Vite "Outdated Optimize Dep" after big changes: restart the dev server with `--force`.
- Adventure Workshop saves: when a change alters how challenges are built, worded or checked, don't migrate saved challenge cards. On load, throw away the unfinished saved challenges and deal a fresh board from the current rules. Keep the player's wallet, bought parts, model, buddies and progress, and drop only the open challenge cards.

## Parallel checkouts

- Run `git worktree list` and check the current checkout's branch and status before editing. Assign each parallel writer an exclusive checkout and branch, usually `.worktrees/<task>`. Tell agents their absolute checkout paths and owned files.
- Run builds and tests in the assigned checkout. Use a distinct Vite `--port` or `BRAINRACER_E2E_PORT` for each active checkout. Keep generated assets, caches, and test output in the checkout that owns them. Coordinate shared contracts with the driver.
- For worktree setup and cleanup, follow `docs/NEXT.md`. Use an independent `node_modules` installation for dependency or lockfile changes. Unlink any `node_modules` junction before removing its worktree so the target installation is preserved.

## State at handoff (2026-11-19)
- Branch `dev`, clean tree, HEAD at the "STATUS/NEXT: session 2 items done" commit. 272 unit tests + 7 e2e tests pass.
- Backlog items 1–6 from sessions 1–2 are done. What remains: the "Backlog" follow-ups, the playtest checklist (needs the user with real pads and a projector), the roadmap (new biomes, minimap, remapping UI, more question types, high scores, desktop wrapper), and small cleanups, all in `docs/NEXT.md`.
- Open question for the user: whether church/city/dam should stay flagged `simple` (Easy words) in `src/data/wordMeta.json`.
