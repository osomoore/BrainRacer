# Number Ranch profile previews

These 24 transparent profile PNGs are provisional art-pick candidates from
`art-candidates/numberranch/horses/*-profile.png` in the sibling `nr-art` worktree.
Their names, horse identities, and number bands match that worktree's
`art-candidates/numberranch/manifest.json`. They are copied for the DOM corral
preview only; `apps/numberranch/art/picks.json` remains empty and these files do
not record or imply an approved pick.

The source project draws these candidates with `scripts/art/render_number_ranch.py`
from `art-src/numberranch/horse-designs.json`. The rider logic currently stores
numbers but not horse-design IDs, so the HUD picks a stable profile candidate by
number band as a visual preview.
