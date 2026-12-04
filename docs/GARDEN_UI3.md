# JBQ Garden — UI pass 3 (jobs GU1–GU4)

The user specified a reworked garden UI. The work is split into four jobs that run **one at a time in
this worktree** (`.worktrees/garden-ui3`, branch `pkg/garden-ui3`), because they all touch
`apps/garden/GardenHudScene.ts`. Each job commits explicit paths when it is done.

Read the current code before changing anything. These specs describe intent; `apps/garden/*` is the
truth. Rules that still apply: `CLAUDE.md` / `AGENTS.md`, `docs/GARDEN_JOBS.md` (job launch
protocol), tunables in config not magic numbers, pure logic Phaser-free with Vitest tests next to the
source, `npm run typecheck && npm test` green before finishing.

Vocabulary: a **zone** is what the code calls a region (a JBQ topic's group of hexes). A **plant**
lives on one question hex. The **dock** is the right-hand side panel.

---

## GU1 — Zone panel and plant panel

Replace the current single stack of panel rows with two clearly distinct panel modes in the dock.

**Zone navigation (unchanged in behaviour, confirm it still holds):** opening a zone pans to it,
applies region ghosting, and opens the dock on the zone panel. Plant selection and question answering
happen at that same camera position with the zone still ghosted — nothing re-pans. Closing the zone
restores the open-world view (ghosting cleared, camera back to the open-world framing).

**Zone panel contents, top to bottom:**
- The gardening name of the zone (e.g. "Meadow") and, under or beside it, the JBQ topic name.
- An X button in the upper right of the dock. It closes the zone (back to open world).
- A progress summary for the zone plus the plant counts that are shown today.
- Large artwork: three hexes side by side carrying this zone's **mature** flower, bush and tree
  (the 256 px panel-tier art already loaded for the zone's species). This is the hero element of the
  panel — give it the largest share of the vertical space.
- The line "Select a plant to tend it."

**Plant panel contents, top to bottom:**
- A category heading; on a second row the plant name, its maturity and its point value.
- An X button in the same screen position as the zone panel's. It returns to the **zone** panel (it
  does not close the zone).
- Enlarged plant artwork filling the central area, with the plant's status information.
- Bottom left: **Replant**, always enabled, behind a confirmation.
- Bottom right: the one contextual action that applies — Cultivate, Water or Collect Seeds. If none
  applies, the slot stays empty (do not shuffle Replant across).
- In dev mode only: per-plant advance-stage / decrease-stage controls next to the action buttons.

**Layout rules (apply to both panels, and to GU2/GU3):**
- Size type, artwork and buttons primarily off the available **screen height**, not width.
- The dock width and the X / action-button positions must be identical in both modes, so switching
  between them never moves a control.
- Priorities, in order: large artwork, readable text, comfortable touch targets, world visibility.
- Screen is 1920×1080 logical and also runs on projectors — keep gameplay text large and
  high-contrast, per `CLAUDE.md` rule 10.
- Put the layout arithmetic in a Phaser-free module with Vitest tests (the existing
  `gardenDockWidth` is the pattern); the scene only draws from it.

Action buttons keep their current pixel-art-less look in this job; GU4 adds the tool icons.

---

## GU2 — Question interface

Today a question is drawn inside the dock. Move it into the world area.

- The question text runs across the **top of the world area** (the part of the screen left of the
  dock), with the four answers in a **2×2 grid** below it.
- Allocate space between question and answers according to their actual text lengths — a short
  question with long answers must not waste the top band, and vice versa.
- The plant panel stays visible for as much of the dock as the question layout allows; it is the
  world area that the question takes over, not the dock.
- The plant panel's X dismisses the question and returns to the zone panel.
- Answering returns to the selected plant (the plant panel, with the result applied).
- Keyboard/gamepad focus movement must work on the 2×2 grid, not as a flat list.

---

## GU3 — World controls

- Upper **left** of the screen: a square hamburger menu button and, immediately next to it, an
  **Advance Day** button drawn as a clock. Both sized off screen height, both comfortable touch
  targets.
- Advance Day asks for confirmation first, and the confirmation text explains what it does: plants
  that were not watered may wilt, and watering becomes available again.
- Seeds are reached through the main (hamburger) menu — not a separate on-screen button.
- In dev mode only: the global grow / decrease controls sit at the **bottom right** of the screen.
- Nothing else lives on the world area chrome.

---

## GU4 — Tool icons, pixel-exact scaling, and the watering effect

**Pixel-exact scaling.** There is no 256 px panel-tier art in the repo; the panel art is the 64 px
atlas art scaled up, which the user has confirmed is the intended source. `pixelArt: true` is already
set on the game, so the filtering is nearest-neighbour — but GU1 scales the panel and hero images by a
fractional factor, which makes some source pixels land 3 screen pixels wide and others 4. Scale plant
and hero artwork by an **integer** factor (the largest integer that fits the slot, minimum 1), so
upscaled pixel art stays even. That is layout arithmetic: put it in `gardenDockLayout.ts` with a test.


- Draw pixel-art tool icons for the plant-panel actions (Cultivate, Water, Collect Seeds, Replant)
  and use them on those buttons. Procedural pixel art in `apps/garden/art.ts` is the existing
  approach; keep them legible at the final on-screen size and consistent with the garden's palette.
- A successful watering plays a pixel-art **sprinkle** effect over the enlarged plant artwork in the
  plant panel. As the effect finishes it transitions to the updated plant image (the new stage's
  art), so the player sees the plant change under the water. Honour
  `prefers-reduced-motion: reduce` as the rest of the HUD does.
