# Wording review

Review page for every Workshop line a kid can see, at all three reading levels.

The [Faery New Reader tables](FAERY_STARTER_WORDING.md) collect the ordinary challenges, ten birthday stories, practice prompts, and birthday menus.

- Live page (private to the owner): https://claude.ai/artifact/BSVkqcz4tYCadc2pZMrWWV
- `npm run content:review` regenerates `content.json` from the content banks (only lines the game shows).
  Republish `index.html` with `content.json` to the same artifact to update the page.
- Each line has a stable `id` and a text `hash`. A review stores the hash it saw, so a line whose wording
  changed after review shows as **Changed** with the old text.
- Reviews live in the page's database (`reviews/<id with / as ~>`: `{id, status: pass|flag, hash, text, note, at}`);
  imported reviewer answers in `suggestions/<id>`: `{id, items: [{source, verdict, note, suggestion, hash, at}]}`.
- Export (Markdown or JSON) carries reviewer instructions and the answer format; Import takes that answer back.
