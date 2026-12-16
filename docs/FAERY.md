# Faery Tale — Mix-Up Maker variant spec

A third `WorkshopCatalog` alongside Race Shop and Dino Lab. Same engine, no new engine concepts: the kid builds a
faery out of 10 stations, a challenge names a problem, the kid picks parts that satisfy the checks, the run plays out.

Read `docs/WORKSHOP.md` first for the engine. This doc is the content contract for Faery Tale: ids, stats, tags,
missions and the art rules. **Ids and names in this doc are frozen** — art, phrases and tests all key on them.
Propose changes in your final report rather than renaming in place.

## Character art handoff

- **Future art** — add hair color choices for the front and profile heads.

For the current build and next playtest, see the [Faery Tale playtest handoff](FAERY_PLAYTEST_HANDOFF.md).
The [art pipeline handoff](FAERY_ART_HANDOFF.md) records the earlier paint and preview batches.
The builder art checkpoint is `art/faery-face-test`. The standing faery has supplied front and profile heads,
all 38 wearable and carried catalog choices, and 56 Cartoon ComfyUI-painted PNG layers in the Workshop manifest. The wand
points forward from the left hand, the lantern hangs from the right, and headwear fits over the supplied hair.

- `workshop.html?dev=FaeryLineup&catalog=1` browses individual choices. Add `&gear=lantern.moonBeam&motion=1`
  to see the tether swing on the stationary faery.
- `workshop.html?dev=FaeryPoseStudy` compares Stand, Step, and Hover with Winter Dress / Moon Beam
  and Ball Gown / Dragonfly Wings. The study reuses the painted outfits and checks the profile leg shapes,
  wing rotation around the back, and hand anchors. Its step and hover use bare legs and feet.
- **Play the builder** — run `npm run dev`, open `workshop.html`, select a profile, and choose
  **Faery Tale**. The room uses a light meadow backdrop with drifting clouds, and the station pickers use the standing
  composite for the equipped model, live part previews, and swatches. Tap **View: Front/Profile** or
  focus it and confirm. In a station, Up moves focus to the view button and Down returns to the parts.
  The selected view follows that pane between room and station.
- **Movement follow-up** — separate the front and rear profile shoes into individual layers, then
  animate foot contact and the longer skirt hem. Reuse the pose study as the comparison sheet. Friends,
  mission scenery, and scenario animation are separate jobs.

Verification used typecheck, the unit suite, and direct Phaser browser review. The builder smoke
check selected Winter Dress, switched views, equipped it, and confirmed it in the room. Touch and a
two-pane check with simulated controllers covered the view button and its pane-local state.

## Thorn Hedge run

Choose **Faery Tale** in the Workshop and test **Fly Over** or **Push Past** from the board. The run
uses the equipped faery in profile. The flight path clears increasingly tall hedges, and stronger
builds part thicker brambles. A failed attempt ends with a soft bounce and the usual build hint.
When a card asks for both, the run shows each obstacle in order and stops at the first missed check.

- `workshop.html?dev=FaeryThornHedge` previews a flight clear. Add `&level=3` for the tallest hedge.
- `workshop.html?dev=FaeryThornHedge&facet=push&level=2&split=1` previews a push in a 960 px pane.
- Add `&pass=0` to preview a bounce, or use `&facet=both` to show both checks in one run.

Use the normal board controls to launch the test. During a run, A or Space toggles fast-forward, and
B or Escape opens results. Touch players can tap **Test it!** and watch the run through to results.
## Wand runs

- **The Frozen Door** uses Fire to melt the seal into a puddle and open the wooden door. The ice gets
  thicker with the level. A failed cast leaves the doorway frozen.
- **The Mouse’s Little Door** uses Shrink to remove the wooden plug so the mouse can get home.
  An underpowered cast leaves the plug in place.

Preview Frozen Door at `workshop.html?dev=FaeryWandRuns`. Add `&scenario=mouseDoor` for the mouse.
Both previews accept `&level=2`, `&pass=0`, and `&split=1`. Frozen Door also accepts `&level=3`.
The board uses the existing Faery challenge checks and records the results. Scenarios without a
dedicated run use the generic meadow with the equipped faery.

## The Ball at the Palace

The starter card tests style. A passing faery twirls in the spotlight while the guests clap, and a
failed attempt ends with a shy curtsey. Later cards can ask the faery to fly or run through the gate
before midnight or show that the Glass Slippers fit. A card with multiple checks plays the arrival,
dance and fitting in story order up to the first failed check.

Open `workshop.html?dev=FaeryPalaceBall` for the style preview. Add `&level=3` for the highest style
check, `&facet=arrive` for the race to the gate, `&facet=arrive&route=run` for the running route, or
`&facet=slipper` for the fitting. Use `&facet=all` for the full sequence, `&pass=0` for a miss and
`&split=1` for the narrow pane.

## Design decisions (settled with the user, 2026-12-06)

- **Element seeds a stat; a later station owns the ladder.** Fire gives a little `glow` (lights your own hands,
  enough for a dark mission's level 1); the Lantern station gives the ladder (levels 2–3). Same shape for
  Water/`swim` → Flippers and the Seahorse. This keeps the four starter stations useful all game instead of
  being superseded the moment something unlocks.
- **The wand points at the world, not at the faery.** Enlarge and Shrink change *something else* — the pumpkin,
  the mouse's door. They are tags plus a `magic` ladder; they do not resize the faery. (The faery has no `size`
  stat for this reason — see Stats.)
- **Defaults may have flavor, but not invisible consequences.** A default part may carry a small benefit on a stat
  its own station ladders, provided that stat's missions appear no earlier than the station does (`minTier`).
  No default may carry a penalty, because a New Reader sees only 4 of 10 stations and cannot fix what it cannot see.
- **Paper-doll art.** Flat layered shapes on named anchors — which is what the existing rig system already does.
  See Art contract.
- **Missions are classic faery tales.** A 5-year-old should recognise the situation before reading a word of it.

## Stations (aspects)

Station order is the unlock order. A New Reader sees the first 4, Learning More 5, Confident Reader 6
(`WS_START_ASPECTS = {1: 4, 2: 5, 3: 6}`); the rest unlock on wins.

| # | Aspect id | Label | Default (variant 1) | Why here |
|---|---|---|---|---|
| 1 | `clothes` | Clothes | Leaf Dress | Biggest visual change; carries `style`, `tough`, `warmth`, `quiet` |
| 2 | `wings` | Wings | Leaf Wings | The faery fantasy; owns `fly` |
| 3 | `wand` | Wand | Sparkle | The clever station: world-changing tags |
| 4 | `element` | Element | Wind | Seeds seven stats and all the element tags |
| 5 | `shoes` | Shoes | Barefoot | Owns `speed`, `climb`, `swim` ladders |
| 6 | `lantern` | Lantern | No Lantern | Owns the `glow` ladder |
| 7 | `head` | Head | Hairstyle | Obvious on the doll, modest stats |
| 8 | `song` | Song | Humming | Owns the `song` ladder |
| 9 | `extra` | Extra | Empty Handed | Odds and ends, several strong tags |
| 10 | `friend` | Friend | Just Me | Art is a small creature beside her, not a mount |

The four starter stations (Clothes, Wings, Wand, Element) give access to `fly`, `tough`, `warmth`, `style`,
`magic`, `glow`, `quiet`, `swim`, `speed`, `carry` — but **not** `climb`, `song`, or the `glow`/`swim`/`speed`
ladders. Every tier-0 starter challenge below is solvable from those four alone.

## Stats

12 stats. Kids never see the numbers; requirements check them (`stat = clamp(base + sum of parts)`, `min 0 max 14`).
Label text appears only in dev tools.

| Stat id | Base | Label | Gates |
|---|---|---|---|
| `fly` | 0 | Flying | over hedges, up towers |
| `speed` | 2 | Speed | races, dashes |
| `climb` | 1 | Climbing | towers, beanstalks |
| `swim` | 0 | Swimming | ponds, sea caves |
| `quiet` | 2 | Quietness | sneaking past |
| `glow` | 0 | Glow | dark woods, caves |
| `magic` | 0 | Magic | spell strength |
| `carry` | 1 | Carrying | hauling, lifting |
| `style` | 1 | Style | balls, parades |
| `song` | 0 | Singing | waking, calming, calling |
| `warmth` | 2 | Warmth | snow — and too hot in sun |
| `tough` | 1 | Toughness | thorns, bonks, rain |

There is deliberately **no `size` stat**: nothing in the catalog changes the faery's own size, because Enlarge and
Shrink act on the world. If a later wave adds Tiny/Giant faeries, add the stat then.

**Default build stats** (Leaf Dress, Leaf Wings, Sparkle, Wind, Barefoot, No Lantern, Hairstyle, Humming,
Empty Handed, Just Me): `fly 2 · speed 3 · climb 1 · swim 0 · quiet 3 · glow 0 · magic 1 · carry 1 · style 1 ·
song 1 · warmth 2 · tough 1`. This build must fail every starter challenge — `catalog.test.ts` enforces it.

## Variants

55 parts (Clothes 5, Wings 5, Wand 6, Element 5, Shoes 6, Lantern 5, Head 5, Song 6, Extra 6, Friend 6). Stats
below are the *additions* on top of the bases. The first variant of each aspect is the default.

### `clothes` — Clothes
| id | Name | Stats | Tags |
|---|---|---|---|
| `clothes.leafDress` | Leaf Dress | — | `natural`, `camo:leaf` |
| `clothes.ballGown` | Ball Gown | `style +5`, `quiet -1`, `speed -1`, `fly -1` | `fancy` |
| `clothes.barkArmor` | Bark Armor | `tough +5`, `speed -1`, `fly -1`, `quiet -1` | `armor`, `natural` |
| `clothes.shadowCloak` | Shadow Cloak | `quiet +4`, `glow -1`, `style -1` | `cloak` |
| `clothes.furCoat` | Winter Dress | `warmth +5`, `tough +1`, `speed -1`, `swim -2` | Icy blue with a warm quilted lining. The ID preserves saved ownership. |

### `wings` — Wings
| id | Name | Stats | Tags |
|---|---|---|---|
| `wings.leaf` | Leaf Wings | `fly +1` | `wings`, `natural`, `camo:leaf` |
| `wings.butterfly` | Butterfly Wings | `fly +3`, `style +4` | `wings`, `fancy` |
| `wings.dragonfly` | Dragonfly Wings | `fly +4`, `speed +3`, `quiet -1` | `wings` |
| `wings.feathery` | Feathery Wings | `fly +3`, `quiet +3`, `warmth +2` | `wings` |
| `wings.beetle` | Beetle Wings | `fly +2`, `tough +4`, `speed -1` | `wings`, `armor` |

### `wand` — Wand
| id | Name | Stats | Tags |
|---|---|---|---|
| `wand.sparkle` | Sparkle | `magic +1` | — |
| `wand.dazzle` | Dazzle | `glow +2`, `magic +1`, `quiet -1` | `dazzle` |
| `wand.enlarge` | Enlarge | `magic +2`, `carry +1` | `enlarge` |
| `wand.shrink` | Shrink | `magic +2`, `quiet +1` | `shrink` |
| `wand.disenchant` | Disenchant | `magic +3` | `disenchant` |
| `wand.enchant` | Enchant | `magic +3`, `style +1` | `enchant` |

`Disenchant` is kept deliberately: breaking spells is core to what faeries do, and `validateCatalog` exempts part
names from the decodable-word check, so it is legal at every reading level. The New Reader wording teaches it
("Disenchant breaks a spell.").

### `element` — Element
| id | Name | Stats | Tags |
|---|---|---|---|
| `element.wind` | Wind | `fly +1`, `speed +1` | `element:wind` |
| `element.fire` | Fire | `glow +2`, `warmth +2` | `element:fire` |
| `element.ice` | Ice | `tough +1`, `warmth -2` | `element:ice` |
| `element.water` | Water | `swim +3` | `element:water` |
| `element.earth` | Earth | `carry +2`, `tough +1` | `element:earth` |

Ice's `warmth -2` is the earliest place a kid meets "this part helps here and hurts there" — and it is on a
*visible* starter station, so it is always fixable.

### `shoes` — Shoes
| id | Name | Stats | Tags |
|---|---|---|---|
| `shoes.barefoot` | Barefoot | `quiet +1` | `natural` |
| `shoes.ballet` | Ballet Shoes | `quiet +2`, `speed +1`, `style +2` | — |
| `shoes.climbing` | Climbing Boots | `climb +4`, `tough +1`, `quiet -1` | `boots` |
| `shoes.flippers` | Flippers | `swim +4`, `speed -1`, `climb -1` | `flippers` |
| `shoes.ruby` | Ruby Slippers | `speed +4`, `style +3` | `fancy` |
| `shoes.glass` | Glass Slippers | `style +5`, `speed -1`, `tough -1` | `fancy`, `glass` |

### `lantern` — Lantern
| id | Name | Stats | Tags |
|---|---|---|---|
| `lantern.none` | No Lantern | — | — |
| `lantern.glowMoss` | Glow Moss | `glow +2`, `quiet +1` | `natural` |
| `lantern.moonBeam` | Moon Beam | `glow +3`, `magic +1` | — |
| `lantern.starlight` | Starlight | `glow +3`, `magic +2`, `style +2` | `fancy` |
| `lantern.sunrise` | Sunrise Shine | `glow +4`, `warmth +2` | — |

The table's Lightning Lantern is **dropped** (user, 2026-12-06): it read storm/steampunk rather than storybook,
and its niche duplicated Sunrise Shine with a worse tradeoff. Sunrise Shine is now the brightest single part, so
the top of the `glow` ladder requires *combining* (Fire 2 + Sunrise 4 + Dazzle 2 + Pixie Dust 1 = 9, or 11–12
with the Firefly friend) — which is the behaviour level 3 wants anyway.

### `head` — Head
| id | Name | Stats | Tags |
|---|---|---|---|
| `head.hair` | Hairstyle | — | — |
| `head.leafBonnet` | Leaf Bonnet | `quiet +2` | `natural`, `camo:leaf` |
| `head.woolenCap` | Woolen Cap | `warmth +3` | `furry` |
| `head.pointyHat` | Pointy Hat | `magic +2`, `style +2` | — |
| `head.helmet` | Helmet | `tough +4`, `quiet -1`, `style -1` | `armor` |

### `song` — Song
| id | Name | Stats | Tags |
|---|---|---|---|
| `song.humming` | Humming | `song +1` | — |
| `song.love` | Love Song | `song +3`, `style +2` | `song:love` |
| `song.lullaby` | Lullaby | `song +3`, `quiet +2` | `song:lullaby` |
| `song.morning` | Morning Song | `song +3`, `glow +1` | `song:morning` |
| `song.working` | Working Song | `song +3`, `carry +2` | `song:working` |
| `song.wish` | Wish Song | `song +4`, `magic +2` | `song:wish` |

### `extra` — Extra
| id | Name | Stats | Tags |
|---|---|---|---|
| `extra.none` | Empty Handed | — | — |
| `extra.bell` | Bell | `song +2` | `bell` |
| `extra.loveNote` | Love Note | `style +1` | `loveNote` |
| `extra.umbrella` | Umbrella | `tough +2`, `warmth +1`, `fly +1` | `umbrella` |
| `extra.pixieDust` | Pixie Dust | `magic +3`, `fly +2`, `glow +1` | `pixieDust` |
| `extra.basket` | Picnic Basket | `carry +4`, `fly -1`, `quiet -1` | `basket` |

`Umbrella` rather than Parasol: it is a common teaching word for "U".

### `friend` — Friend
| id | Name | Stats | Tags |
|---|---|---|---|
| `friend.onFoot` | Just Me | — | — |
| `friend.firefly` | Fire Fly | `fly +2`, `glow +3`, `speed +1` | `friend`, `friend:air` |
| `friend.squirrel` | Squirrel | `climb +4`, `speed +2`, `carry +1` | `friend`, `friend:ground` |
| `friend.frog` | Frog | `swim +3`, `climb +1`, `carry +1` | `friend`, `friend:water` |
| `friend.bumblebee` | Bumblebee | `fly +3`, `speed +2`, `carry +1` | `friend`, `friend:air` |
| `friend.seahorse` | Seahorse | `swim +5`, `carry +1` | `friend`, `friend:water` |

`Squirrel` replaces the table's Mouse (user, 2026-12-06). Only one friend can be equipped, so the Squirrel is what
lifts the `climb` ceiling to 9 (base 1 + Climbing Boots 4 + Squirrel 4) and makes the tower and beanstalk ladders
work. Nothing depended on the Mouse mechanically: mice appear in `mouseDoor` and `piedPiper` as *characters*,
not as a mount. The line-up is now two air, two water, one climber and no ground-speed friend — `speed` is already
well served by Ruby Slippers and Dragonfly Wings.

`Fire Fly` replaces the table's Lightning Bug (user, 2026-12-06): easier for a New Reader. Two words rather than
one on purpose — "Fire" and "Fly" are both decodable alone, where "Firefly" is a four-syllable blend. The id
stays `friend.firefly`.

## Missions (scenarios and facets)

15 scenarios. Each facet is a 2–3 level ladder; `table[i]` = checks for level `i+1`. `hintAspect` must be a station
the kid can actually see when the facet can appear.

### Starter tier (`minTier 0`) — solvable from Clothes / Wings / Wand / Element alone

| Scenario | Tale | Facet | Levels | Hint |
|---|---|---|---|---|
| `thornHedge` The Thorn Hedge | Sleeping Beauty | `thornHedge.over` | `fly ≥4` / `≥6` / `≥8` | `wings` |
| | | `thornHedge.push` | `tough ≥5` / `≥7` | `clothes` |
| `frozenDoor` The Frozen Door | — | `frozenDoor.melt` | `element:fire` / `+ magic ≥4` / `+ magic ≥7` | `element` |
| `palaceBall` The Ball at the Palace | Cinderella | `palaceBall.style` | `style ≥5` / `≥8` / `≥11` | `clothes` |
| | | `palaceBall.arrive` (`minTier 2`) | any of [`fly ≥4`] [`speed ≥6`] | `wings` |
| | | `palaceBall.slipper` (`minTier 4`) | `glass` | `shoes` |
| `mouseDoor` The Mouse's Little Door | Thumbelina | `mouseDoor.shrink` | `shrink` / `+ magic ≥5` | `wand` |
| `rainyWalk` Caught in the Rain | — | `rainyWalk.warm` | `warmth ≥4` / `≥6` | `clothes` |
| | | `rainyWalk.dry` (`minTier 2`) | `tough ≥3` / `≥6` | `extra` |
| `bigBadWind` The Big Bad Wind | Three Little Pigs | `bigBadWind.calm` | `element:wind` / `+ tough ≥4` | `element` |

### Later tier

| Scenario | Tale | `minTier` | Facet | Levels | Hint |
|---|---|---|---|---|---|
| `sunnyMeadow` The Hot Sunny Meadow | — | 1 | `sunnyMeadow.cool` | `warmth ≤1` / `≤0` | `clothes` |
| `darkWood` Crumbs in the Dark Wood | Hansel & Gretel | 1 | `darkWood.light` | `glow ≥3` / `≥6` / `≥9` | `lantern` |
| `frogPond` The Frog by the Pond | The Frog Prince | 1 | `frogPond.spell` | any of [`disenchant`] [`swim ≥6`] | `wand` |
| `tallTower` The Tall Tower | Rapunzel | 2 | `tallTower.up` | any of [`climb ≥5`] [`fly ≥6`] / any of [`climb ≥8`] [`fly ≥9`] | `shoes` |
| `trollBridge` The Troll's Bridge | Billy Goats Gruff | 2 | `trollBridge.past` | any of [`quiet ≥7`] [`song:working` + `song ≥5`] | `shoes` |
| `beanstalk` The Beanstalk | Jack | 2 | `beanstalk.grow` | `element:earth` / `+ climb ≥4` / `+ climb ≥7` | `element` |
| `piedPiper` The Mice Follow the Tune | Pied Piper | 3 | `piedPiper.tune` | `song ≥4` / `≥6` | `song` |
| `pumpkinCoach` The Pumpkin Coach | Cinderella | 3 | `pumpkinCoach.grow` | `enlarge` + `carry ≥5` | `wand` |
| `strawToGold` Straw into Gold | Rumpelstiltskin | 3 | `strawToGold.spin` | `enchant` + `magic ≥7` | `wand` |

`sunnyMeadow` is the lesson mission: the Winter Dress that kept you warm in `rainyWalk` is too warm now.
Ice or a lighter outfit helps. It mirrors the Dino Lab desert.

## Starters array (per aspect)

`validateCatalog` enforces a strict partition: **`unlockOrder` must list exactly the non-starter variants, each
once, and no starter.** So each aspect's `starters` and the unlock order are two halves of one list — change one
and you must change the other. Every aspect gets exactly two starters: the default, plus the second below.
That is 20 starter parts, leaving 35 for the unlock order.

| Aspect | starters |
|---|---|
| `clothes` | `clothes.leafDress`, `clothes.furCoat` |
| `wings` | `wings.leaf`, `wings.dragonfly` |
| `wand` | `wand.sparkle`, `wand.shrink` |
| `element` | `element.wind`, `element.fire` |
| `shoes` | `shoes.barefoot`, `shoes.climbing` |
| `lantern` | `lantern.none`, `lantern.glowMoss` |
| `head` | `head.hair`, `head.woolenCap` |
| `song` | `song.humming`, `song.lullaby` |
| `extra` | `extra.none`, `extra.umbrella` |
| `friend` | `friend.onFoot`, `friend.squirrel` |

The Ball Gown is deliberately **not** a starter (user, 2026-12-06): the fanciest dress in the game has to be
earned, not owned on day one. `STARTING_PARTS.faery` is `['clothes.furCoat']`.

## Starters

One-fix, one-facet challenges for a brand-new save. The default build fails all seven. A fix that is not a
second starter needs a `shopPart` so it is purchasable.

| id | Scenario / facet | Fix | How reached |
|---|---|---|---|
| `faery-start-fly` | `thornHedge` / `thornHedge.over` | `wings.dragonfly` | second starter |
| `faery-start-tough` | `thornHedge` / `thornHedge.push` | `clothes.barkArmor` | `shopPart` |
| `faery-start-fire` | `frozenDoor` / `frozenDoor.melt` | `element.fire` | second starter |
| `faery-start-gown` | `palaceBall` / `palaceBall.style` | `clothes.ballGown` | `shopPart` |
| `faery-start-shrink` | `mouseDoor` / `mouseDoor.shrink` | `wand.shrink` | second starter |
| `faery-start-rain` | `rainyWalk` / `rainyWalk.warm` | `clothes.furCoat` | second starter |
| `faery-start-cool` | `sunnyMeadow` / `sunnyMeadow.cool` | `element.ice` | `shopPart` |

## Unlock order

Exactly 35 entries — the 55 parts minus the 20 starters. Gentle ramp: a useful basic at each new station first,
the showy and fancy parts last.

```
element.water, wand.dazzle, shoes.flippers, wand.enlarge, element.ice,
wings.feathery, clothes.shadowCloak, lantern.moonBeam, head.leafBonnet,
song.working, shoes.ballet, element.earth, wand.disenchant, head.helmet,
clothes.barkArmor, wings.beetle, lantern.sunrise, extra.basket, friend.frog, song.morning,
shoes.ruby, extra.bell, friend.firefly, song.love, wand.enchant,
friend.bumblebee, head.pointyHat, wings.butterfly, clothes.ballGown, song.wish,
extra.pixieDust, extra.loveNote, friend.seahorse, lantern.starlight, shoes.glass
```

`wand.dazzle` sits at position 2 on purpose: Dazzle (`glow +2`) plus Fire (`glow +2`) is how a kid clears Dark
Wood level 1 (`glow ≥3`) before the Lantern station exists. It was missing from the first draft of this list,
which is why that draft had 44 entries instead of 45 non-default parts.

## Art contract

**The look is not a choice.** Faery Tale uses the existing workshop art pipeline unchanged — see
`docs/WORKSHOP_ART_PIPELINE.md`. Code owns geometry, ComfyUI owns the painting: each part is drawn in code as a
shape layer (silhouette, navy `#1b1b3a` outline, flat base + accent colors, correct proportions, both views), and
`npm run art:paint` paints over it with ControlNet + img2img, cutting the result back to the shape's own alpha.
The house style is locked in `art/paint/jobs.ts` (`HOUSE_STYLE`: cute cartoon sticker, thick navy outline, bold
flat colors, soft cel shading, glossy highlight). Faery Tale **must** match it, or the three variants stop
reading as one game.

So "paper doll" describes the *substrate*, not the style: flat layered shapes on named anchors, which is what the
rig needs and what ControlNet paints over. With 10 stations it also keeps part composition additive instead of
combinatorial. Anything not yet painted shows its code shape, so the game always works.

- The standing faery composite in `art/faery/composite.ts` uses front and profile layers on shared
  attachment points. Mission-specific movement and mounted poses will build on the standing artwork.
- **Anchors**: `head`, `hair`, `torso`, `armL`, `armR`, `legL`, `legR`, `footL`, `footR`, `wingL`, `wingR`,
  `handItem` (wand), `hangItem` (lantern), `beside` (friend).
- **Z-order, back to front**: friend · wings · legs/shoes · torso/clothes · arms · head · hair · headwear ·
  held wand · hung lantern · extra.
- **Element palette** keyed to the five elements, driving a tint on the faery's glow, wand tip and wing edges —
  not on her clothes, so Clothes stays readable as its own station.
- **Friend** is drawn beside the faery in profile in the builder (simplified, cheaper), and animated by motion
  when ridden in run scenes. Agreed with the user.
- All magic effects are **light, never impact**: glow, motes, soft rings. Keeps rule 11 (nothing scary) and
  rule 14 (no word popups).
- Bake to textures; never draw paths in a live `Graphics` (rule 15).
- Painted wearables have a shape job in `art/paint/jobs.ts` with a key, prompt, and texture size. The
  supplied heads, empty slots, bare feet, and simple wand variants are handled directly by the rig.

### Approved look (2026-12-07)

The original character study establishes costume and palette. The matching front and profile heads supplied
later are the sprite sources for the lineup and should be placed directly at the neck anchors.

| What | Where | Seed |
|---|---|---|
| **Character reference** | `docs/art/faery-reference.png` | `ws:study:faery` 2047291103 |
| **Workshop backdrop** | `public/art/workshop/ws_bg_faery.png` | `ws:bg:faery` 1773926660 |

The paired head PNGs live in `apps/workshop/art/faery/heads/`. Open
`workshop.html?dev=FaeryLineup&catalog=1` to inspect the 38 wearable and carried choices in front and
profile, or use `&gear=head.leafBonnet` to open a specific part. Add `&motion=1` with a lantern
selected to see the offhand tether swing on the standing faery. In profile, the left hand points
the wand forward and the near hand carries the lantern. The lineup uses the Workshop painted
manifest, and `&art=shapes` previews the source shapes. Plain `?dev=FaeryLineup` compares the Leaf
Dress and Winter Dress. Add `&batch=palace` for the assembled palace build.

The six wand choices share the same shaft and grip and vary in palette and tip shape. This character
wardrobe contains clothes, wings, shoes, hats, lanterns and handheld extras. Friends, song and element
effects, and mission scenery belong to their own passes.

Render individual variants with a key filter such as
`npm run art:paint -- --only "ws:faery:worn:head.leafBonnet:*"`. The reviewed initial layers use
`ws:faery:lineup:*` keys. New garment and accessory jobs use a smaller ComfyUI working size while
preserving their baked texture dimensions and alpha. PNGs and their seeds are saved in the painted manifest.

Both votes are recorded in `art/paint/picks.json`, so `npm run art:paint --only "<key>"` reproduces them exactly.
She is a **tiny grown woman**, Tinker Bell proportions — adult face (narrow chin, defined cheekbones, normal-sized
almond eyes), petite adult build, modest knee-length leaf dress, bare feet, translucent leaf wings, small wand.
Her face must not read as a child: the user rejected an earlier pass because mild adult body features under a
child's face were dissonant.

Keep the two prompt concerns separate when regenerating. Pushing against `teenager` while also saying "for kids"
collapses the model onto "child"; state adult features **positively** and keep the modesty negatives
(`FAERY_STUDY_NEGATIVE`) as a separate axis. That list is not optional — "Tinker Bell" plus SDXL drifts
somewhere unsuitable for a 5-9 audience without it.

### Two pipeline facts learned from the first run

- **txt2img will not give you orthographic views.** Eight seeds asking for a "strict side profile facing right"
  all came back front-facing three-quarters. Side and top views have to come from the code shapes; do not plan
  any art step that depends on prompting for a view.
- **Studies do not show the final finish.** Prompt jobs run with only the speed LoRA — `StickersRedmond` is
  applied to shape jobs only. So the studies are painterly and soft-outlined, where the real parts will be flat
  colour with a thick navy outline. Judge a study for face, build, costume and palette; never for finish.
- `promptJob` now honours `picks.json` the same way `shapeJob` does. Before that a vote on a backdrop had no
  effect and a re-paint would silently produce a different image.

### The face is the open art risk

**Do a one-part spike before painting the other 54.** Faery Tale is the first *humanoid* through this pipeline,
and the paint pass has a known habit of inventing faces: on a dino head it drew a second mouth on the side of the
skull. The guard is `protect: 'features'` in `jobs.ts`, which builds a feature mask from outline-navy and
near-white pixels, runs masked img2img so those pixels are never regenerated, scrubs invented strokes, and copies
the real features back from the code shape.

That guard was tuned for a dino head carrying *only* an eye, a nostril and a brow — `FACE_NEGATIVE` suppresses
"mouth, lips, teeth, smile, face, nose, eyebrows" outright. A faery's face is her whole charm, so the existing
recipe may fight the subject rather than protect it. Spike: one `head.hair` side-view job, `--candidates 4`,
through `npm run art:pick`. Decide from the results whether the faery face wants its own `protect` mode and a
`FAERY_FACE_NEGATIVE`, or whether the face should be a separate always-protected rig part drawn only in code.
Settle this before Phase 4 scales up.

## Word complexity

Three rules stack, and they are asymmetric on purpose — that asymmetry *is* the teaching ladder, so draft every
line with it in mind.

| | Level 1 (New Reader) | Levels 2-3 |
|---|---|---|
| Word count (`logic/wording.ts`) | phrase 5 · story 12 · fail 14 | phrase 8 / 12 · story 12-14 · fail 14-16 |
| Decodable-word check | **enforced** | not checked |
| May name the fix | **yes** | **no** — the reader has to infer it |

So a New Reader is handed the answer in words they can sound out; a Confident Reader gets richer prose and has to
work it out. Part names and station labels are masked before the decodable check, so a line may always name a part.

### Faery Tale vocabulary (approved 2026-12-07)

Faery Tale's natural vocabulary failed the check wholesale — 46 words in the first draft alone. The words below
were reviewed with the user and added to `content/starterWords.ts`:

- **`SOUND_OUT_FAERY`** — regular words using patterns already taught (blends, digraphs, silent e, `-ll`, `ow`,
  `ee`, `ar`, `or`). This is the bulk of it.
- **`NEEDED_WORDS` +** `faery palace lantern magic friend pixie charm` — irregular, but they name the thing in
  the scene, the same exemption `dino` already has.

The user chose the plainer word wherever one existed, and **decodability beats flavour**:

| Instead of | Use | Why |
|---|---|---|
| hedge | **bush** | `sh` digraph, one syllable |
| gown | **dress** | regular blend |
| coach | **cart** | `ar`, already a taught pattern |
| meadow | **field** | shorter, far more common |
| beanstalk | **bean stalk** | two short words, not a compound |
| mice | **mouse** | irregular plural; write around the plural instead |

Scenario *labels* follow these words (`The Thorn Bush`, `The Hot Sunny Field`, `The Pumpkin Cart`). Scenario and
facet **ids stay frozen** — only the display text moved.

**Write the vocabulary before the stories.** Phase 1 produced its filler stories precisely because it wrote lines
first and met the word list afterwards. If a new story needs a word that is not on the list, add the word
deliberately with the user, or pick a different word — never quietly reword the story into mush.

**The approved list is permission, not instruction.** At level 1, prefer the plainest word that is still true:
`Plants block the path.` beats `A thorn bush blocks the path.` even though `bush` and `thorn` are both approved
now. The flavour belongs at levels 2 and 3, where there is no word check and room for 12. Reach for an approved
faery noun at level 1 only when no plain word carries the scene (`mouse`, `pond`, `faery`).

## Authored stories (set pieces) — designed 2026-12-07, not built

Two kinds of content, deliberately:

- **Ladder facets (mechanic-first)** — reusable stat ladders. Generator food; teaching and replay live here.
  This is everything the catalog has today.
- **Authored stories (flavour-first)** — hand-written set pieces with a fixed stage sequence and bespoke prose.
  Faery-tale recognisability lives here. **Start with ten**, grow over time.

Mapping rule, to keep facet count bounded: for each beat of a story, prefer an existing ladder, and only invent
a facet when the beat is a *verb the catalog cannot express*. "Arrive before midnight" is `speed`/`fly` in a
costume. "Break a spell" genuinely was not — that earned a tag. Prefer **new tags over new facets**: a tag costs
no wording, a facet costs rows x hints x stories x success phrases at three reading levels.

### Delivery cadence

`Challenge.source` gains `'authored'` (contract change, `core/types.ts`). Only a few places read `source` today
(`admin.ts`, `board.ts:126`, `learning.ts`, `text.ts`) and none of them is an exhaustive switch, so this is
additive. Note `board.ts` already uses a local named `authored` for starters — rename it to avoid confusion.

Progress gains `nextAuthored: number`, mirroring the existing `nextStarter`.

**Cadence: every 5th first-time win** (`firstWins`), offered on the next board refill. Use `firstWins`, not
"challenges offered" — offers churn, a rules-version bump re-deals open cards, and `firstWins` is already the
progression spine (it drives both tier and station unlocks). Ten stories covers wins 5 through 50.

### The solvability trap — the thing that will break this

Generated challenges are built against `avail` (what the player owns or can buy), so they are always winnable.
**An authored challenge has fixed requirements and can be dealt to a player who cannot possibly satisfy it.**
Starters dodge this with `shopPart`; authored stories have no such escape.

The numbers make this concrete, not theoretical:

| | |
|---|---|
| Authored cadence | every **5** wins |
| Station unlock (`WS_BUDDIES.winsPerUnlock`) | every **10** wins |
| New Reader starting stations (`WS_START_ASPECTS`) | **4** |
| So the 10th station is visible at | win **60** |

Story 10 lands at win 50, ten wins before the last station even appears. A set piece needing a Friend or a Lantern
would be dealt unsolvable to a New Reader.

Two defences, use both:

1. **Order the ten by what they need.** Story *N* must be winnable using only the stations a New Reader has at
   win 5*N*. Early set pieces lean on Clothes / Wings / Wand / Element; Glass Slipper and Pumpkin Cart are late.
   This is testable — assert it in `catalog.test.ts` with the existing `solvable(cat, checks, avail)`.
2. **Gate at deal time.** Walk the authored list from `nextAuthored` and offer the first story that is
   `solvable` against the player's current `avail`; if none is, deal a generated card and retry at the next
   multiple of 5. Derive the requirement from the checks via the solver rather than hand-maintaining a
   `needs:` list, which would drift.

### Story-granted parts — DEFERRED, not in the current plan

**Parked 2026-12-07 (user).** The idea below is kept for later; do not build it with the first ten authored
stories. Those stories deal and are won without granting anything, which keeps the authored-story engine to its
smallest useful shape: the `'authored'` source, `nextAuthored`, deal-time gating, and the ordering test.

The idea when it returns: each authored story grants a part obtainable no other way. It may be a pure visual
reskin of an existing part (same stats, same tags, new name and look) — a trophy, not a power creep.

**Grant on win, not on offer.** The story must be winnable *without* the part it grants; the part is the prize
for finishing it. Granting on offer would hand the player the answer to the challenge they are holding. This also
means grants **do not** relax the ordering rule above: story *N* must still be winnable with the stations a New
Reader has at win 5*N*. (An earlier note in this doc suggested grants could loosen that constraint — they cannot,
given grant-on-win.)

Three things this collides with:

1. **It breaks the catalog partition.** `validateCatalog` requires `unlockOrder` to list every non-starter
   variant exactly once, so a part that is neither a starter nor purchasable currently fails validation. Add a
   third bucket — a variant flagged as story-granted — and update the validator so the partition stays total:
   every variant is exactly one of **starter**, **unlockOrder**, or **story grant**. Assert that in
   `catalog.test.ts`; a part in none of the three is unreachable and a silent content bug.
2. **A reskin must carry every tag of the part it reskins.** `computeModel` adds a `variant:<id>` tag per part,
   so a reskin has a *different* variant id. If any requirement names a part by `variant:` tag, the reskin will
   not satisfy it — a kid earns the Queen's own slippers and then fails the slipper challenge. Gate on
   **capability tags, not variant ids**, wherever a reskin may exist. `palaceBall.slipper` already does this
   correctly: it checks `tag('glass')`, not `variant:shoes.glass`.
3. **A granted part needs a visible station.** Parts live in an aspect, and a hidden station shows nothing. Grant
   only into a station the player can already see at that point in the progression, or have the grant reveal the
   station too. Prefer the former: a surprise station is confusing.

Art cost is real: ten stories means ten more parts to draw and paint, side and top, even as reskins. Budget it
with the rig work rather than treating reskins as free.

## Future: authoring new challenges in the editor

`tools/story-edit` currently edits existing text. The obvious next step is letting it **create** a facet, because
facets are the only lever that grows the single-stage deck (37 cards today) and they are the expensive axis.

The mechanics half is a form, not a problem: a check is a stat from the twelve plus a min or max and a number,
or a tag; a facet adds a hint station, a `minTier`, and one check row per difficulty step. All of that is
pickable from fixed lists already in the dump.

The half worth building carefully is **live validation**, because that is where every hour went when writing
content by hand:

- The page already checks word limits and New Reader decodability.
- Ship the variants with their stats and tags in the dump, and the page can also compute, client-side, **which
  parts satisfy a check** — then show them while the fix line is being written. `validateCatalog` demands that a
  guideline name a helping part for every check (and for every option of an any-of), so showing the author the
  valid parts turns the most failure-prone rule into a pick-list.
- It can equally enforce the rule that Learning More and Confident Reader lines must *not* name a part.

Output should be a patch to `content/faery/{scenarios,phrases,stories,successPhrases}.ts` that Claude applies
and runs the validator over — the repo stays the source of truth, the editor stays the drafting surface.

Not scheduled. Pick it up when hand-writing the next batch of facets starts to hurt.

## Files

```
apps/workshop/content/faery/
  variants.ts      aspects + the 56 parts (ids/names frozen by this doc)
  stats.ts         the 12 stats and bases
  scenarios.ts     the 15 scenarios and their facets
  phrases.ts       facet + scenario phrase banks, three reading levels   <- Opus + user, not delegated
  stories.ts       run stories
  successPhrases.ts
  sceneNotes.ts    art notes per scene
  balance.ts       payoff builds
  catalog.ts       assembles FAERY_CATALOG
  catalog.test.ts  default fails every starter, every facet level solvable, payoff build
apps/workshop/art/faery/   paper-doll rig (see Art contract)
apps/workshop/run/faery/   per-scenario players; generic fallback until then
```

## Contract changes needed (orchestrator-owned files)

1. `apps/workshop/core/types.ts` — `WorkshopId` gains `'faery'`; `WORKSHOP_IDS` gains `'faery'`.
2. `apps/workshop/config.ts` — `WS_ASPECT_ORDER.faery = ['clothes', 'wings', 'wand', 'element', 'shoes',
   'lantern', 'head', 'song', 'extra', 'friend']`.
3. `apps/workshop/content/index.ts` — register `FAERY_CATALOG` in `CATALOGS`.
4. `CHALLENGE_RULES_VERSION` — bump when Faery Tale ships (new catalog, so open cards re-deal).

### Every site that enumerates workshops

Adding a third member to `WorkshopId` breaks every exhaustive `Record<WorkshopId, …>` and every two-way branch on
the workshop. These all needed a faery entry in Phase 1, and anything similar added later will too — the compiler
finds them better than this list can:

`art/icons.ts` (`CURRENCY_ICON_TEXTURES`) · `art/paint/jobs.ts` (`ArtGroup` — but **zero** faery art jobs) ·
`content/funRun.ts` · `content/practiceTitles.ts` · `content/startingParts.ts` · `dev/RigAnims.ts` ·
`screens/pickWorkshopScreen.ts` (the tile list, and its icon ternary — a third tile silently inherited the dino
icon until it became a per-id lookup) · `screens/runScreen.ts` · `screens/resultsScreen.ts` ·
`shell/admin/AdminScene.ts` (`WS_TITLE`) · `shared/progressReport.ts` · and the fixtures in
`logic/{buddies,engine,learning,practiceFunRun,starterAspects}.test.ts`, `shell/store.test.ts`.

Rule for all of them: add the faery case beside the existing ones. Do not refactor, and never loosen a test
assertion to accommodate a third workshop — extend its coverage instead.

## Phases

| # | Work | Who |
|---|---|---|
| 1 | Contracts + catalog skeleton: all 56 parts with stats/tags, the 7 starter-tier scenarios, placeholder art, generic run player. Playable end to end, ugly but real. | delegated |
| 2 | Remaining 8 scenarios + `catalog.test.ts` balance (default fails every starter, every level solvable, payoff build) | delegated |
| 3 | `phrases.ts` — three reading levels, two rows per level | **Opus + user** |
| 4 | Art: rig, code shapes, `jobs.ts` entries, looks, station icons — then `art:shapes` → `art:paint` → voting. **Face spike first.** | delegated, user does the visual check |
| 5 | Per-scenario run players + `sceneNotes.ts` | delegated |
| 6 | Wiring: shop prices, hub entry, e2e | delegated |

## Open items

- `wings.leaf` `fly +1` must stay below `thornHedge.over` level 1 (`fly ≥4`). It does: default `fly` is 2.

Closed:

- `climb` was capped at 6 and forced the tower and beanstalk ladders down. The Squirrel friend raised it to 9 and
  both ladders are back at their intended heights.
- Friend naming — `Fire Fly`, settled.
