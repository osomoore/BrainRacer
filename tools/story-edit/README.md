# Faery Tale story editor

Phone-friendly editor for the whole Faery Tale wording surface: every scenario, facet, facet level and
reading level, with the checks each line has to describe.

- `dump.ts` — `npx tsx tools/story-edit/dump.ts > tools/story-edit/wording.json` regenerates the content dump
  straight from `FAERY_CATALOG`, so the editor always shows what the game actually holds.
- `words.json` — the New Reader allow/deny lists, extracted from `content/starterWords.ts`, so the page can
  flag non-decodable words while you type.
- `page.head.html` + `page.app.html` — the page's markup/styles and its script. `node tools/story-edit/build.mjs`
  assembles them with the two JSON dumps into `editor.html` (generated, git-ignored), which is what gets published.
- The page is published as a claude.ai Artifact and keeps edits in its `db` doc `faery/wording`
  (`{edits, notes, at}`). Claude pulls them back into `content/faery/{phrases,stories}.ts`; the artifact is the
  drafting surface, the repo stays the truth.

To refresh after a wording change: re-run `dump.ts`, then `build.mjs`, then republish `editor.html` to the
**same** Artifact URL. Skip it and the editor shows stale text.

The page treats the repo as the truth. On load it compares every saved draft against the current dump and
drops the ones already folded in or whose line no longer exists, so a rewrite can't leave old drafts masking
the shipped wording. Only a genuine divergence survives, flagged with a green bar and a per-line revert.
Keep the edit-key shape (`f|<facetId>|story|<step>|<reader>|<option>`) in step between `render()` and
`buildBaseline()` — they must produce the same keys or drafts get mistaken for orphans.
