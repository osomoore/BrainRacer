# Workshop progression rework (agreed with the user 2026-11-28)

Status: **design agreed, prices chosen (2026-11-29), implementation starting.** The E1 economy simulation tooling is on
branch codex/e1 (not merged).

## Reading levels
- Internally levels **1, 2, 3**. Display names come from one lookup (rename later without rework):
  1 = "New Reader" (today's Starter wording), 2 = "Learning More" (today's Medium), 3 = "Confident Reader" (today's Hard).
- **Easy is retired.** Save migration: starter → 1, easy → 2, medium → 2, hard → 3.
- Starter wording currently falls back to Easy text where a line is missing. Audit every facet for missing
  level-1 wording; the user and Claude (Opus) write the missing lines together (see the Starter wording rules).

## Level-1 wording audit

- **Race Shop:** No authored facet or line uses the Easy fallback.
- **Dino Lab:** No authored facet or line uses the Easy fallback.
- The audit covered each facet's requirement alternatives, hints, stories, failure templates, named and quality success lines (including per-level overrides), plus scenario intros, practice copy, and clever-win lines. Every bank with Easy copy already has Starter copy.
- Older completed cards can have saved text with no Starter entry. The loader carries the saved Easy intro, requirement, or hint into level 1 where the old text used that fallback. This preserves player-specific history.

## Aspects
- Start with **4 aspects (level 1), 5 (level 2), 6 (level 3)**, per workshop.
- Every **set of 10 first wins** in a workshop unlocks the next buddy (as today) **and the next aspect** of that workshop.
- Fixed unlock order:
  - Race Shop: wheels, engine, paint, size, springs, body, gears, bumpers, shape, extra
  - Dino Lab: color, teeth, body, size, claws, tail, head, legs, move, extra
- A newly unlocked aspect gives **one free variant** (its first starter). Every other variant must be bought.
- **Prices (chosen 2026-11-29 after the E1 simulation):**
  - Aspects the level starts with: each aspect's buyable variants cost **2, 4, 8, 12, 16 …** (+4 after the 8).
  - Aspects unlocked later: first variant free, the rest cost **8, 12, 16 …**.
- **A newly unlocked aspect is featured in the next challenge dealt** (same mechanism as featured starter parts),
  so the kid uses it right away (decided 2026-11-29; the sim showed 50–100 wins before first use otherwise).
  The board rule still applies: a ready card comes first when the board has none.
- The Starter/Easy price bump (WS_STARTER_PRICE_ASPECTS) goes away; gating replaces it.
- **The starting count is fixed when the workshop starts** (from the reading level at that moment). Changing the
  reading level afterwards (decided 2026-11-29) changes wording and challenge difficulty only. It never adds aspects
  (raising the level opens nothing) and never removes any (lowering it keeps everything). After that, only sets of
  ten open new aspects.
- An aspect keeps the price curve assigned when it first became visible: the workshop's starting aspects use
  starting prices, aspects earned in sets of ten use later prices. A level change never changes prices.
- Existing saves keep the larger of their visible roster and their current starting allowance plus completed sets,
  up to the workshop's full roster. The current starting allowance gets starting prices. Other preserved aspects
  get later prices. The upgrade re-deals open cards and features any aspects newly opened by completed sets.

## Stars
- Every win = **1 star** and 1 step toward the next set of 10. Clever wins no longer count double.
- The "Clever fix!" message stays.

## Changing reading level
- **Grown-ups only**, in the admin menu behind the gate question (decided 2026-11-29). Kids cannot change it;
  there is no pause-menu row.

## Grown-up (admin) menu in store builds
- Gate question: multiplication with both factors from {7, 8, 9, 12}.
- Keep: Progress report, Reading level per player, Regenerate challenges (escape hatch when a set looks
  unsolvable or hits a bug), Profiles rename, Profiles delete (the grown-up must type `DELETE`).
- Add: sound settings (music / effects volume), About page (version, privacy: no data leaves the device).
- Remove from store builds (web/family build keeps them): add coins/Bio Juice, per-part Open/Locked overrides,
  reset workshop progress, reset player, Admin Mode sandbox, profile merge.

## Order of work
1. E1 economy simulation (report only, no game changes) → choose prices with the user.
2. Levels 1/2/3 + lookup + migration + Starter-wording audit.
3. Aspect gating + set unlocks + free variant + single stars (after 2; same progression code).
4. ~~Pause-menu reading level row~~ dropped (grown-ups only). Instead: a level change after starting opens no aspects.
5. Store admin trim + DELETE confirm + gate factors (parallel).
6. Missing New Reader wording (Opus with the user).
