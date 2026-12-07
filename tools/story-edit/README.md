# Faery Tale story editor

Phone-friendly editor for the whole Faery Tale wording surface: every scenario, facet, facet level and
reading level, with the checks each line has to describe.

- `dump.ts` — `npx tsx tools/story-edit/dump.ts > tools/story-edit/wording.json` regenerates the content dump
  straight from `FAERY_CATALOG`, so the editor always shows what the game actually holds.
- `words.json` — the New Reader allow/deny lists, extracted from `content/starterWords.ts`, so the page can
  flag non-decodable words while you type.
- The page itself is published as a claude.ai Artifact and keeps edits in its `db`. Claude pulls them back
  into `content/faery/{phrases,stories}.ts`; the artifact is the drafting surface, the repo stays the truth.

Re-dump and republish whenever the catalog changes, or the editor will show stale text.
