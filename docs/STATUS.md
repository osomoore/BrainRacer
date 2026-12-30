# BrainRacer — Status (as of 2026-11-22)

**Sixteen maps are playable:** City, Factory, Beach & Harbor, Mine, Farm, Sky City, Dark Forest, Underwater, and the eight worlds below.

Next work is planned in **[docs/NEXT.md](NEXT.md)**. The original design is in [docs/PLAN.md](PLAN.md), which this file supersedes where they differ.

## Faery Tale Birthday Tests

Win three ordinary Faery Tale challenges on the same local day. The room announces the closest of the remaining Birthday Tests, even if you still need to open a station or get some gear. The same story stays in the room until you finish it, including after a date change or reload. Once you finish, a new Birthday Test can be announced after three ordinary wins on a later day.

Open **Birthday** to see the three story goals. If a stage fails, the card at the bottom names the goal and gives its gear clue. Choose the wand, element, song, and outfit in the room before starting. Your faery keeps that build through the whole story. A win earns an illustrated room background and an appearance for an existing item. The ending opens the appearance picker when you own the base item. Otherwise it tells you which item you need. Choose **Home** in the room for backgrounds or **Appearance** while previewing the base item at its station. Both menus include the original look and save your choice to your profile.

New Readers see shorter goals and can open **Help me pick** before a run. It shows changes for one build that clears the whole story, including the next purchase or how many tests are left before a station opens. A retry names the next gear change for the missed step. New Readers use **Look** at an item's station to preview its earned looks. See the [Faery New Reader wording tables](content-review/FAERY_STARTER_WORDING.md).

In **Admin Mode**, the Faery room immediately offers the first story. Each successful test makes the next story available in order, with no daily wait. You can also try the earned cosmetics. Leaving Admin Mode ends the preview and restores the player's saved progress.

On touch, open Workshop’s **Grown-up settings** with the gear on the title or profile picker and answer the multiplication question. Tap **Admin Mode**, use **Previous** or **Next** to choose a value, and tap **Apply**. Use **Cancel** to discard the edit or **Close** after applying to return to play.

Run **npm run art:pick** and open **[Faery birthdays](http://127.0.0.1:5203/birthdays/)** in the existing art picker. Use its Zoom menu or open a render at full size in a new tab. Each wearable vote selects both views. Votes save to the project and apply when Workshop reloads or rebuilds.

## JBQ Garden

Open **JBQ Garden** from the invisible tile in the bottom-left corner of the web launcher (a strip along the bottom edge on a portrait phone), or go directly to `/garden.html`. With a keyboard or controller, move down from the left column of games. Tap a region to bring its hexes into view, then select a plant. Tapping the plant artwork in its sidebar starts its contextual action. Select a garden feature to see its artwork and unlock status.

Drag to pan and pinch to zoom. Use the bottom-left bucket (or **Space** on a keyboard) to find the next plant ready for care. Press it again to tend that plant. In Questions & Study, **Sequential Cycling** follows question numbers across the island. **Regional Cycling** works through eligible questions in the current region before moving on. Both orders apply to regular, Focus, and Wilted cycling. The **#** button jumps by point value and decade. In Study, tap anywhere to reveal the answer, then tap again to return to the plant. Turn on **Wilted Plants** or **Focus Sparkle** to alternate between finding a plant and starting its question with the can. Wilted plants come first when both toggles are on, and **Wilted Plants** switches off once every plant is restored. Choose **Week**, **Month**, **All**, or **None** under Focus Range in Questions & Study. **None** pauses sparkles and Focus cycling while keeping your point selections. A focus tile stops sparkling after you submit an answer and can sparkle again in a new session. The Garden menu shows the current wilted count and the remaining sparkle questions out of the total in the active focus range.

Seven harp pieces play in rotation while tending the garden. In Configure, set **Music** and **Sound effects** separately. Drag a slider or use Left and Right when it is focused. Zero mutes that channel.

**Configure > Advanced > Debug** can show a live **Ghost alpha** or **Outline vibrancy** slider. These settings save per profile. Use the world menu to switch profiles. Garden progress saves by profile and travels through Family Sync when set up.

Correct answers let you cultivate, water, restore or replant. One successful watering advances each healthy growth stage. Wilted plants can retry a failed watering question immediately. At each day change, randomly selected healthy plants can wilt, including those just watered. The target is 20% of cultivated plants in enabled categories, rounded up and bounded from 5 to 30. Only healthy cultivated plants can become newly wilted, so the actual count can be lower. The garden advances on local calendar days or with the **Advance day** clock.

Water a healthy mature plant on three separate garden days to add a reusable seed to the pouch automatically. The pips between Water and Replant show progress. Complete a region's enabled questions with healthy plants to unlock its feature. For a different study date, open `/garden.html?jbqDate=2027-02-14`.

## New worlds

| World | Quick-launch map | Boss | Race features | Music |
| --- | --- | --- | --- | --- |
| Brickworks | `brickworks` | Puff Golem | Block-built quarry, minecart loop, drifting dust | Studs and Steam |
| Mushroom Island | `mushroom` | Spore Queen | Shore boardwalk, glowing spore garden, tram loop, lifting bridge | Bloomquake |
| Frozen Tundra | `tundra` | Yeti | Tire tracks in snow, slippery ice, skiers, traveling blizzards | First Snow, Last Run |
| Volcano | `volcano` | Lava Monster | Lit tunnel, traveling ash, eruption that temporarily blocks a shortcut | Magma Switchback |
| Candyland | `candy` | Killer Cone | Sweet shops, looping candy carts, candy gate | The Taffy Trot |
| Castle | `castle` | Wooden Horse | Trotting knights, drawbridge | Banner Parade |
| Airport | `airport` | Giant Helicopter | Baggage train, low-flying plane, runway barrier | Runway Lights |
| In My House | `house` | House Cat | Oversize furniture, toy train, pet flap | Under the Sofa Express |

Each world adds five cars and one companion to the shared collection. Brickworks adds Puff Cub and Frozen Tundra adds Square Snowman. Complete Underwater to unlock Brickworks. Completing three destination objectives in a race unlocks the next world in the order shown above.

Factory, Mine, Dark Forest, Brickworks, Mushroom Island, Candyland, Airport, and In My House have closed rail loops. Their cars use the same Matter collision and derailment rules. Crossing lights warn before the train arrives, and the roads offer detours.

Mushroom Island and Castle both have two-leaf bridges that rise and lower on a timer.

For a quick check, use `/?race=2&map=brickworks&seed=3&feature=now&dino=now` in dev. Set `map` from the table to preview any world. `feature=now` brings the first shortcut warning forward to one second of driving. The route closes for six seconds after the warning if the crossing is clear. Each world has an open alternate route. The shortcuts and movers pause during Stop & Answer breaks.

## Race music (2026-11-22)

The final music pack revises City, Factory, Beach & Harbor, Farm, Underwater, Brickworks, Mushroom Island, Frozen Tundra, Volcano, Castle, Airport, and Results. Mushroom Island plays **Bloomquake**, a 128-beat loop at 140 BPM. The game uses Dino for every world boss and restores the world track when the boss is defeated or leaves.

Every world plays at full configured music gain through the dry signal path while driving, including turbo and the final stretch. Question breaks and pauses fade over 300 ms to 70% gain through a 3 kHz low-pass filter.

Music normalization targets −17.5 dBFS RMS and smoothly limits peaks below −2.5 dBFS (tanh soft limiter) before Opus encoding. Live uses the per-track gain from `src/audio/musicGains.json` and the same limiter curve; pre-render applies the same rule to its runtime buffers.

FFmpeg `volumedetect` measured the shipped Opus files. All music, including the Dino boss track, spans **−17.7 to −17.5 dBFS mean (0.2 dB)**. The Results duration includes its ring-out.

### Per-track playback style (2026-11-23)

Each track picks how its score is played in `src/audio/music/trackStyles.json` (typed in `trackStyles.ts`, attached to the track data by `resolveTrack` so the renderer, pre-render and live synthesis share one code path, `prepareLayerNotes` in `musicTheory.ts`). Fields, all optional:

- `durationUnit`: `"seconds"` (default; the original behaviour, note `d` is played as seconds even though the validator reads it as beats) or `"beats"` (`d` converted at the track BPM).
- `sustain`: `true` stretches pitched notes (not percussion) by up to 40% but never past the next onset in the same layer. Default `false`.
- `lowpassHz`: a 2-pole lowpass on the whole track inside the synth chain (Tone.Filter). Default none.

Chosen by listening (A/B kit, 2026-11-23): seconds: race, underwater, dino (their scores were restored from commit 77dff13, the pre-music-pack versions, so underwater and Mine/underground are the short 32-beat loops again), candy, house, title. Beats without sustain: airport, castle, farm, underground (also 77dff13 score), brickworks (plus `lowpassHz` 5600, about the old always-on in-race filter). Beats with sustain: forest, harbor, industrial, mushroom, results, sky, tundra, volcano. To change a track edit its entry and run `npm run audio:render`; the source-hash test then passes. A track with no entry behaves as before this feature (seconds, no sustain, no filter). The Adventure Workshop has its own synth (`apps/workshop/audio`) and is unaffected.

| Track | Mean (dBFS) | Peak (dBFS) | Duration (s) | Beats | Notes/min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dino boss (dino) | −17.5 | −4.6 | 49.2 | 128 | 1,768 |
| In My House (house) | −17.5 | −2.8 | 60.0 | 120 | 781 |
| City (race) | −17.5 | −4.5 | 49.2 | 128 | 1,012 |
| Title (title) | −17.5 | −4.7 | 29.5 | 64 | 1,072 |
| Brickworks (brickworks) | −17.5 | −3.3 | 53.3 | 112 | 639 |
| Castle (castle) | −17.7 | −3.8 | 51.4 | 108 | 684 |
| Farm (farm) | −17.6 | −2.1 | 58.2 | 128 | 690 |
| Dark Forest (forest) | −17.7 | −2.3 | 45.7 | 96 | 550 |
| Beach & Harbor (harbor) | −17.6 | −2.4 | 50.9 | 112 | 846 |
| Factory (industrial) | −17.6 | −4.8 | 46.5 | 96 | 736 |
| Mushroom Island (mushroom) | −17.6 | −4.6 | 54.9 | 128 | 661 |
| Results (results) | −17.5 | −4.2 | 9.4 | 16 | 612 |
| Frozen Tundra (tundra) | −17.5 | −2.5 | 57.9 | 112 | 319 |
| Underwater (underwater) | −17.6 | −2.6 | 16.6 | 32 | 460 |
| Volcano (volcano) | −17.5 | −3.5 | 51.2 | 128 | 1,055 |
| Airport (airport) | −17.6 | −4.2 | 53.3 | 128 | 712 |
| Sky City (sky) | −17.6 | −5.1 | 41.7 | 96 | 878 |
| Mine (underground) | −17.6 | −2.3 | 14.5 | 32 | 971 |
| Candyland (candy) | −17.6 | −2.1 | 48.7 | 112 | 844 |

In dev, open `/?dev=AudioTest` to audition every track at the default game volume. The engine preview starts off. Use `/?race=1&map=tundra&questions=math&every=5` to hear the mix transition in a race. Change the map to `city` or `volcano` to compare.

## Question types: Math and Reading

- On the **Join screen**, each player picks a racer, car, and buddy. The **Questions** button opens that racer's submenu. Left/right moves between the **Math** and **Reading** chips, and confirm toggles the focused chip. At least one stays on. **Done** or Back returns to the same signup choices. Changes save to the racer profile right away.
- **Math** is addition on Easy, Easy+, and Normal, and multiplication on Hard. **Reading** is the picture/word spelling questions (place-word questions are Reading only). Older saves carry forward: Addition or Multiplication becomes Math, and Spelling becomes Reading.
- Saved JBQ-only selections fall back to Math and Reading. Existing Math or Reading selections carry forward.
- **Wrong answer reveal (all question types):** after the short wrong shake, the correct answer turns green and grows to fill the answer area for `CHALLENGE.wrongRevealSec` (2 s), then the next question comes.
- **While Driving is retired:** the Answer mode row is gone and a saved "drive" style loads as Stop & Answer. The drive code still compiles but is unused.

## Up to four players (2026-11-21)

Plan and decisions: [docs/FOUR_PLAYERS.md](FOUR_PLAYERS.md).

- **Menus:** Title ("Press (A) to play") → **Join** (`SetupScene`, four panels; any pad or keyboard layout claims the next panel with confirm, picks a unique racer, car and buddy, then confirms **Ready**. A Ready panel is locked until B un-readies it. Only P1 can press Next, once everyone joined is Ready) → **Track select** (`TrackSelectScene`, P1 picks the world and starts) → race. 1–2 players use the same screens.
- **Screen:** 1–2 players unchanged. 3–4 players: 2×2 quadrants (`CameraMode 'quad'`, `CAMERA.quadZoom`, `quadCarScreenY`), each view facing up. 4 players: centre score badge. 3 players: team panel in the bottom-right quadrant.
- **Players 3–4:** P3 blue, P4 amber; gamepads only (keyboard has two layouts). Default racer per slot: the one that slot used last, else the n-th profile. P3/P4 start one row behind (`WORLD.spawnRowGapPx`). Sound pans P1/P3 left, P2/P4 right.
- **Co-op rules:** goal = everyone arrives or the wait timer ends; boss TEAM hit = hits by two different players within `DINO.teamWindowSec`; the crystal stays until everyone boarded or time runs out.
- **Quick test:** `?race=3` / `?race=4` (P1/P2 keyboard, P3/P4 gamepads 0/1, idle if missing).
- **Profiling:** Admin Settings → **Perf overlay** shows FPS, 1% low, frame ms and the costliest sections (`cars`, `physics`, `render`, `sys:<name>`) from `src/core/perfProbe.ts`. Off = one boolean check per hook. Admin → **Performance test** runs an auto-driven 30 s race with 2 or 4 players and freezes the numbers on screen (`src/scenes/dev/FourViewPerf.ts`).

## Racer presets, question panel, boost FX (2026-11-20)

- **Setup** has one **Racer** row per player instead of Difficulty plus question toggles; the racers are the **shared profiles** (see Shared profiles below). Each profile has its own level, question types and race time (a new profile gets its level and race time from its **age band**: 0–5 Easy ★, 6–7 Easy+ ★½, 8–9 Medium ★★ (internal id `normal`), 10+ Hard ★★★; 10+ also gets the 3 min race, the others 5 min. `src/core/ageBands.ts`; the profile still stores `difficulty` + `roundSec`, the band is derived from difficulty. JBQ runs on its own level, unaffected). A player defaults to the profile their slot used last if it still exists, else the n-th profile, else **New Profile** ("Make your racer!"); two players can't pick the same racer. **Race length** = `?round=` if given, else Admin Mode's 60 s, else the longer of the racers' times (`teamRoundSec`). The pick is `PlayerSettings.profile` (a shared profile id); `applyRacerProfile` (`src/core/racerProfiles.ts`) copies the settings into `difficulty`/`questionTypes` for ChallengeSystem. New-profile defaults: `NEW_RACER` / `NEW_RACER_DEFAULTS` in gameConfig.
- **Admin Settings → Racer Profiles** lists every profile, 2 per page with a Page row at the top. Each block: **Age** (cycles the 4 bands and sets level AND race time), Addition, Multiplication, Spelling, Race time (still adjustable after Age; one question type always stays on), **Rename** (on-screen LetterPicker; duplicate names rejected case-insensitively) and **Delete** (confirm, defaults to No; removes the shared profile for every app, its saved unlocks, and any player slot pointing at it). Rename and delete go through `shared/profiles.ts`; the game settings are in `Settings.racerProfiles`, keyed by profile id. **Racer Unlocks** cycles all racers. Reset to defaults leaves profiles and their settings alone. Paging math: `src/ui/menu/paging.ts`.
- **Question panel:** the question area is tinted and separated from the answers by a divider bar with a "PICK ONE" pill. **Xbox** face buttons show colors only (no letters); Switch keeps its letters.
- **Scoreboard** shows a flag and **n/3** world-completion goals for this race (green at 3/3, stays there).
- **Picture signs on place buildings are gone** (WorldBuilder `addSign` removed); the guide buddy and goal ring mark destinations.
- **Per-racer unlocks** (`src/core/racerProgress.ts`, storage `brainracer.racers.v1`): each profile has its own worlds, cars/buddies (earned order) and admin overrides, keyed by shared profile id. A new profile has no entry: City plus the starter cars (Dino, red kart) and buddies (`STARTER_CARS`, `STARTER_GUIDES`) only; nothing leaks from other profiles or Admin overrides (unit-tested). Setup shows each player only their racer's cars/buddies; the Map row lists any world **either** racer has (finishing it unlocks it for both).
- **World rewards:** every world has its own cars and one buddy (`WORLD_REWARDS` in `src/config/collectibles.ts`; a test enforces full coverage). Three goals give every racer in the race the next world plus one item from the world just played, different between the two players when possible; once a racer owns all of a world's items they get none there. The world's buddy comes after at most 2 cars in a row (`BUDDY_EVERY_REWARDS`). Results reveals the world once, then a named reel per racer ("<NAME> GOT …").
- **Admin Settings → Racer Unlocks** (was Content Locks): pick a racer, then Worlds pages or a page per world (cars + buddy), each Auto / Open / Locked for that racer only.
- **Boost FX:** during turbo the guide buddy goes calm (`GUIDE.boostTrailEverySec`, `boostSparkles`, `boostTwinkle`), and turbo flames/lines/aura are tunable (`REWARDS.turboFlamesPerSec` 50, `turboLinesPerSec` 24, `turboAuraScale` 10). A rough 2x-throttle check still showed a large fps drop during turbo in both old and new builds, so the main boost cost is probably elsewhere (boost jump, camera, flavor reward); not yet profiled.

## New Profile in Setup
- The Racer row cycles every racer (`racerIds`) then **New Profile** (hidden at `NEW_RACER.maxCustomRacers`). Setup keeps this as a local `isNew` flag per column; nothing special is saved. New Profile shows "Make a new racer!" and only starter cars/guides. Both players may pick it; real racers stay unique.
- START RACE with New Profile opens `NewRacerPanel` (`src/ui/menu/NewRacerPanel.ts`, logic in `newRacerLogic.ts`) for P1 then P2, driven only by that player's input: name (LetterPicker; duplicate names refused; Back on empty cancels to Setup) -> "How old are you?" with four big choices (0–5 · Easy ★ / 6–7 · Easy+ ★½ / 8–9 · Medium ★★ / 10+ · Hard ★★★), which sets level and race time and creates the racer (no separate Level step). Question types and JBQ choices are no longer asked here: the racer can edit them in the Questions submenu after creation. Back steps back.
- **Flow (newprofile-flow):** while a player's Racer row is on New Profile their Join card shows only that row, "Make your racer!" and "= make racer" (questions, JBQ, car, buddy are hidden and unreachable). Confirm opens `NewRacerPanel`; Back returns to New Profile with nothing created. On finish the new racer is selected, the panel is **not ready**, and the cursor sits on Car so the player can pick a loadout, open Questions, or confirm to be Ready. (Before, `updateNewPanel` readied the panel, so a solo player hit NEXT at once.) `SetupScene.inputBlockedUntil` swallows input for `NEXT_GRACE_MS` after the panel closes so the finishing press cannot ready or advance. Phone: after creation tap NEXT.
- On GO: `createRacer`, settings saved immediately, player switched to the new id, then the next new player or the race starts. Test: `tests/e2e/menus.spec.ts`.

## Map progression and bosses

- The campaign starts in City and advances through Factory, Beach, Mine, Farm, Sky City, Dark Forest, and Underwater before reaching Brickworks. Complete three shared destination objectives in one race to unlock the next world. Results shows the new world's poster first, then a slowing reel lands on the earned collectible. Confirm advances to an available successor or plays the current world again. **Setup** returns to world and loadout selection.
- Each player chooses a car and companion from their racer's own collection (see "Per-racer unlocks" above). All racers can equip the two starter cars and two starter companions. A three-objective race can award one of the world's cars or its companion, from a catalog of 75 unlockable vehicles and 16 companions. Existing Comet unlocks and equipped selections carry over to Bomb Buddy.
- Open hidden **Admin Settings** with F9 or hold LT+RT and press Start. **Racer Unlocks** sets each world, vehicle, and companion to Auto, Open, or Locked per racer. Auto follows earned progress. **Admin Mode** opens the full catalog for play, defaults rounds to 60 seconds, and grants no completion unlocks. Switching it off restores normal access and the racers' own race times. Explicit time overrides still apply.
- **Bosses by map** are Dino in City, Rock Monster in Mine, Octopus in Beach & Harbor, Robot in Factory, Giant Chicken on Farm, Thundercloud in Sky-city, Walking Tree in Dark Forest, and Landshark Underwater. All use the same twin-beam, ram, and boarding rules. After three qualifying hits, press the right face button nearby to control the boss for 20 seconds of driving. A police swarm drives toward the ridden boss. Remaining cruisers drive away when the ride ends. Use `&dino=now&laser=now` to check any boss.
- The striped Harbor lighthouse stands beside the northeast waterfront road. The tower stays upright per camera and its stronger beam sweeps from the lantern. Factory headlights are aligned to the chassis, and the player cruiser siren plays at half its previous gain with the same bright tone.
- The Mine track “Crystal Switchback” has a fuller and faster 132 BPM arrangement, with its new Opus file bundled in the game.

## Game launcher and multi-page layout
- The site root (`index.html`) is a game selection page (`apps/launcher/`, plain DOM, no Phaser/Tone). Six games sit in a 3 by 2 grid (2 by 3 on a portrait phone): Quiz Cruiser, Mix-Up Maker, Adventure World, Math Stunt Racer, Number Ranch, Dinosaur Escape. Left/right/up/down (any pad, keyboard) moves the highlight without wrapping, the highlighted tile shows an **A Play** badge, A / Enter opens, click and tap work too. The last opened game is pre-selected (the first game if that was the hidden garden).
- JBQ Garden is a working but invisible tile in the bottom-left corner. Down from the bottom row goes to **Build info**, except from the left column, where it goes to the garden. Left from Build info and right from the garden swap between the two; up returns to the grid. The movement rules are pure functions in `apps/launcher/logic.ts`.
- **Dinosaur Escape** is a finished build of a separate project, committed in `public/dinosaur-escape/` (do not edit it). Refresh it with `node scripts/import-dinosaur-escape.mjs <path to the Dinosaur Escape checkout>`, which builds there with `GAME_HUB=../` (its **More Games** button and B on its title screen return here) and refuses a result with source maps, mail addresses or PC paths. It is cached for offline play. It has no touch controls, so on phones its tile says **Needs a controller**. Its saves use `dino-escape:save:v1` and `dino.graphics.v1` in localStorage.
- Pages sit at the root with relative paths: `index.html` (launcher), `racer.html` (Brain Racer, `src/main.ts`), `workshop.html` (Adventure Workshop, `apps/workshop/`). `vite.config.ts` lists all three in `build.rolldownOptions.input`. The games are separate apps; only `shared/` is shared code (`shared/hub.ts` game registry/navigation, `shared/storage.ts` `hub.`-prefixed localStorage, `shared/input/menuInput.ts`).
- Any query string on the root is forwarded to `racer.html`, so `/?race=1`, `/?dev=ArtGallery` etc. still work.
- Brain Racer title screen: with nobody joined, B / Backspace goes back to the launcher (hint in the top-left corner). Direct Brain Racer URL: `/racer.html`.

## How to play / test
- Full game: `play.bat`, or `npm run dev` → http://localhost:5173/racer.html (the root is the game launcher; press A / Space three times to start).
- **Debug hotkeys** (only with `&debug=1`; keys in `DEBUG_KEYS`, gameConfig.ts): `F6` cycle P1's car through all cars (restarts the race, turns on developer-mode loadouts), `F7` spawn the boss at the goal (press again to beat it into a crystal), `F8` boss fires its laser eyes now (boss must be guarding). Reward flavors have `?rewards=1` + keys 6-9.
- Skip menus: `/?race=1` or `/?race=2`, plus `&seed=N`, `&round=60` (short round), `&debug=1` (physics outlines), or `&questions=off` (disable questions for this race).
- **Launch options** (not in the Setup menu; URL params, also work with `npm run dev`, e.g. `http://localhost:5173/?round=240&every=12&music=0.5&sfx=0.7`): `round` = round length in seconds (default 300, accepted 10..3600), `every` = seconds of driving between question breaks (default 10, accepted 1..120), `music` / `sfx` = volume 0..1 (defaults 0.6 / 0.8; clamped). Invalid values fall back to the defaults; saved settings never override them. `play.bat --round 240 --every 12 --music 0.5 --sfx 0.7` (alongside `--questions-off`) turns the flags into these params. Logic + tests: `src/config/launchOptions.ts`.
- **Questions are mandatory in normal play.** Each player keeps at least one question type enabled in Setup. The `?questions=off` override requires `VITE_ALLOW_QUESTIONS_OFF=1`: `npm run dev` sets this automatically (`.env.development`) and defaults questions to off (`VITE_QUESTIONS=off`). Use `npm run dev:questions` to try the choices made in Setup. `play.bat --questions-off` enables it for a built game, and Playwright's web server sets it. For a manual build and preview, set the variable before `npm run build`. The launch presets `?questions=words|math|mixed` apply spelling, addition, or both to everyone for that race. Question settings are handled in `src/config/questionsPolicy.ts`.
- Map quick launch: `/?race=2&map=industrial&seed=3&questions=off` or `&map=farm`. Use `race=1` for solo or `map=city` to select City explicitly. Dev and Playwright builds can preview locked worlds by URL. Free farm camera: `?dev=FarmView&seed=7&zoom=0.3` (WASD pan, Q/E zoom, R/T rotate).
- Beach quick launch: `/?race=2&map=harbor&seed=3&questions=off`. Add `&harbor=now` to see the first tide and drawbridge cycle sooner, or `&bomb=now` to spawn the homing bomb after two seconds of driving on any map.
- Mine quick launch: `/?race=2&map=underground&seed=3&questions=off`.
- Test hooks: `&dino=now` (dino appears next to players in 2 s), `&laser=now` (dino fires lasers soon and often), `&train=near` (Industrial: a wagon passes P1's nearest rail point), `&dinohits=N` / `&dinoride=N` (dino hits to defeat / ride seconds; console `__dinoDefeat()`), `&heat=100` (police chase P1), `&rewards=1` (keys 6/7/8/9 = rainbow/shockwave/ghost/magnet).
- Dev scenes: `?dev=ArtGallery | DriveTest | CameraTest | WorldTest | HudTest | InputTest | AudioTest | ChallengeTest | ResultsTest`.
- F2 anywhere: raw controller input overlay. `window.__race` = live RaceContext; `window.__challenge` = challenge state hook (used by e2e).
- E2e starts a fresh production preview. If port 4173 is occupied, set `BRAINRACER_E2E_PORT` to a free port before running `npm run e2e -- --workers=2`.

## How the game plays now
- **Menus:** The bottom face button joins (up to 2 players) and confirms. In Setup, use left/right to change options and Confirm on any option to start. Moving up from the first row wraps to the last row.
  Setup includes per-player racer, question types (**Math** and **Reading**, see above), car, and companion. The map is shared. Questions are always **Stop & Answer**. Round length, question interval, and volumes also support launch options.
- **Multiplication** uses factors from 1 through 3 on Easy, 5 on Easy+, 9 on Normal, and 12 on Hard (level 4). Any combination of enabled types works in both answer modes. Older Words, Math, and Mix settings carry forward as Spelling, Addition, and both, respectively.
- **Camera:** facing-up. Each player's view rotates so their car points up (car at 52% height). 2 players = always split screen.
- **Question breaks (default "Stop & Answer"):** shared team timer. Every ~10 s of driving the world freezes for everyone, but the round clock keeps counting down. The four answer positions match the face-button diamond. Xbox shows Y/X/B/A (top/left/right/bottom), and Switch Pro shows X/Y/A/B for the same positions. Answer with face buttons, D-pad buttons, WASD/arrows, 1–4 (P1) or `, . / M` (P2). Wrong → sad sound + new question. Right → ✓ (2P waits for teammate). All right during the race → "GO!" → turbo + boost jump for everyone.
- **"While Driving" style (retired, hidden):** three answers (left, top, and right face buttons) in a panel centered below the car, a timer bar, and a slowdown after a miss. In both styles, driving freezes at zero and open questions remain answerable. Results includes those answers.
- **Right answer reward:** turbo (1.6× speed, flames), a **boost jump** over traffic/buildings (lands on drivable ground), **punch-through** (traffic/props thrown aside, speed kept), plus a random bonus (rainbow/shockwave/ghost/magnet).
- **Guide buddies:** a pink flying dino (dino-car) or a twinkling star (kart) leads directly toward the destination, including when it is off-screen. It circles the goal when near or waiting. Each player sees only their own buddy. There is no on-screen destination text: players follow their buddy, and the goal ring marks the place. The team score and timer sit at the top left in single player and at the top center in split screen.
- **Goals:** shared place destinations (bakery, school, …). Both players must arrive (20 s teammate wait). Jumping through counts. +3 points per arriving car.
- **Dinosaur:** when one player reaches the goal early (2P), the dino drops in and slowly circles the goal until the teammate arrives, sometimes sweeping laser eyes. Three qualifying hits defeat it, with a team hit counting twice when both players ram it within 1.5 s. Each player gets 2 points. A beaten boss turns into a big pulsing crystal in the boss's color for 8 s (`src/entities/BossCrystal.ts`, art `src/art/crystal.ts`). **Press the right face button once within 435 px of it** to hop on, ahead of other vehicles. Either player can board: the first to finish hopping on **claims** it (no banner; `dino:claimed` gives a `DINO_RIDE.claimPoints` bonus) and each rider gets their own boss mount (separate `Dino` per rider in `DinoSystem`, own 20 s timer). The crystal poofs when the window ends or everyone has boarded. Mounts walk over buildings, toss traffic and push each other apart. While riding, the vehicle-switch button fires that mount's laser eyes (`DINO_RIDE.laser*`: short charge, sweep straight ahead, cooldown); it zaps traffic only and never touches either car. Each rider returns to a car when their own ride ends; the timer pauses during that player's question. The ride timer pauses during questions. In solo it appears at half time at the current goal.
- **World:** seeded 48×48 city, beveled 3D buildings, picture signs on place buildings, ramps, ~25 light traffic cars/trucks, police with a gentle siren (bump only, despawn off-screen).
- **Traffic:** civilian drivers brake for cruisers, and player cruisers flash red and blue. Every 1.5 s, cleanup can recycle up to three off-screen cars. Cars qualify after five seconds in a queue or five continuous seconds yielding to police outside every player's view. Replacements favor clear lanes within the existing traffic limits. Night-map car halos follow the chassis.
- **Words:** `manifest.csv` labels → `src/data/wordAliases.json` (single simple words) → `src/data/wordMeta.json` (category, `simple`, `confusableWith`). Multi-word labels are Hard only. After edits: `npm run assets`.
- **Audio:** all synthesized (Tone.js). Music = JSON note tracks in `src/audio/music/tracks/` (optional `.mid` overrides in `src/audio/music/midi/`).

## Key tunables (all in `src/config/gameConfig.ts` unless noted)
`CAMERA` (facingUp, carScreenY, rotTau, maxAngVel, zooms) · `VEHICLE_MODEL` (pivotRate, unstick, recoil) · `CAR_SPECS` · `CHALLENGE` (wrongRetrySec, answerGuardSec, break timing) · `DIFFICULTY` · `REWARDS` (turbo, jump, miss slowdown) · `TRAFFIC` · `POLICE` · `GOALS` · `DINO` (guardSpeed, hp, damage) · `GUIDE` (buddy lead distance, orbit) · HUD layout in `src/ui/hud/hudConfig.ts`.

## Session 2 changes (2026-11-19)
- Easy: place challenges only use place words flagged `simple`; otherwise a normal challenge is asked. Normal no longer uses multi-word places.
- Held answer buttons and keys must be released and pressed again. Controller stick movement steers and navigates menus. Question breaks read fresh button and key presses (`tests/e2e/answerArming.spec.ts`).
- Break rewards (turbo, jump, bonus) wait for the panel to fade plus `CHALLENGE.rewardDelayAfterBreakSec` (0.7 s); the car glows in its player color meanwhile.
- Break panels sit below the scoreboard. The big "Drive to the …" banner is gone, and so is the destination card and goal label; a small "Waiting…" pill replaces the teammate-wait banner.
- Guide buddy hovers ~0.8 of the way from the car to its view edge (`GUIDE.edgeFrac`, `edgeMargin`, `topInset`, `seamInset`, `holdMax`).
- Tests: 272 unit + 7 e2e, all passing.

## Session 3 changes (2026-11-19)
- **Round clock** keeps running during Stop & Answer breaks (`RaceScene` break branch + `ChallengeSystem` stops on `round:end`).
- **Launch options** replace the Setup rows for round length, question interval and volumes (see How to play). Day/night row removed: Industrial = night, City = day; `Settings.nightDriving` deleted.
- **Easy+ difficulty** (`DIFFICULTY.easyPlus`): addition with answers 2..19, about half teen sums (`teenChance`), near-miss distractors with "forgot to add one" (answer − 1) often first; word targets 65% simple / 35% any single word (`simpleTargetChance`), different-category distractors; any single-word place.
- **No destination text:** the destination card and goal label are gone (`GoalIndicator` deleted); guide buddies + goal ring remain.
- **Industrial night is much darker:** world-sized dark overlay (`INDUSTRIAL_LIGHTING.nightAlpha` 0.7, `nightColor`), longer/stronger headlights, goal glow, car halos, warm pools under bridges/bays. Vehicles draw above the darkness.
- **Player police siren:** driving a cruiser loops your own siren at `POLICE.playerSirenVolume` (0.55, AI 0.22) panned to your side; AI chase siren is muted for you meanwhile. All sirens stop on pause, question breaks and round end.
- **Freight smash:** a turbo hit or a hit ≥ `FREIGHT.smashImpactSpeed` (760 px/s) breaks the train at that wagon; wagons tumble, crates spill, poof, "+2" popup (cosmetic, not scored yet). Wagons re-form after `FREIGHT.reformSec` (9 s) when the slot is clear. Dev hook `&train=near`.
- **Dino laser eyes:** while guarding and a player is within 1100 px, the dino charges (eyes glow 1.1 s) then sweeps twin pink beams over ~86° for 2.2 s, every 9–15 s. Traffic gets the comic toss; players get a harmless bounce + spin + brief slowdown (no damage). Tunables `DINO_LASER`; dev hook `&laser=now` (with `&dino=now`).
- **Building gaps:** no straight run of building tiles longer than `WORLD.maxBuildingRun` (6) in City or Industrial; cuts are one-tile sidewalk alleys (City) or yard gaps (Industrial). Seeded layouts changed (e.g. the seed-3 fountain moved).
- Tests: 304 unit + 22 e2e. The e2e "battered car smokes" test failed before this session too; under full-suite load the Industrial/dino e2e specs can time out at startup (they pass alone).

## Session 4 changes (2026-11-19)
- **Industrial:** a bit lighter (`INDUSTRIAL_LIGHTING.nightAlpha` 0.57), far busier (~220 seeded props: containers, pallets, barrels, tanks, conveyors, smoke stacks, lamp posts with warm pools, parked trucks, forklifts, pipes, fences, lit roofs; `INDUSTRIAL_PROPS`), more traffic (40 cars, 8 freight trucks), **5 canal bridges**.
- **Player police siren** louder and brighter (`POLICE.playerSirenVolume` 1.4; ≥ 1 switches to a triangle tone with an open filter).
- **Guide buddy (2P):** an arrived player who drives off while waiting for the teammate now gets the buddy back (`guideMath.nextGoalMode`, `GUIDE.leaveGoal` 600).
- **Ride the dino** (see Dinosaur above). Tunables `DINO.hitsToDefeat`, `DINO.teamHits`, `DINO_RIDE`. Events `dino:tamed`, `dino:claimed`, `dino:ridden`, `dino:rideEnded`. `ctx.dino` has `riders`, `rideLeftByPlayer`, `claimedBy`.
- **Farm map** (see below).
- Tests: 369 unit + 29 e2e; only the old "battered car smokes" e2e fails.

## Sky-city, Dark Forest, and Underwater

The original race tracks are “Cloudline Express” (Sky-city), “Lanternwood Waltz” (Dark Forest), and “Bubble Circuit” (Underwater). Each map has five boardable traffic vehicles. All 15 vehicles and the three companions are in the shared unlock collection.

- **Sky City** is a floating spaceport with hangars, launch pads, terminals, and layers of drifting clouds. Extra roads and three permanent cross-district skyways keep routes open as the center drawbridge raises for airships. Sky Taxi, Cloud Coupe, Gale Roadster, Propeller Buggy, and Courier Pod share the streets. Cloud Puff joins the companion pool. Quick launch with `/?race=2&map=sky&seed=3&questions=off&sky=now`.
- **Dark Forest** has lantern-lit streets, conifers, and large shrubs that scatter on impact and grow back offscreen. Two logging trains run half a lap apart on the eight-crossing loop. Try Leaf Racer, Twig Buggy, Acorn Coupe, Moss Rover, and Bark Wagon. Firefly joins the companion pool. Quick launch with `/?race=2&map=forest&seed=3&questions=off&train=near`.
- **Underwater** connects domed neighborhoods with glass tunnels. Look through glass road and plaza floors or out over open-water pools to see whales, giant fish, and submarines swim below the city. The central tube retracts when clear so a submarine can cross, with permanent routes north and south. The cars are Manta Racer, Bubble Sub, Coral Buggy, Stingray GT, and Nautilus Van. Jelly joins the companion pool. Quick launch with `/?race=2&map=underwater&seed=3&questions=off&underwater=now`.

## Farm

- Pick **Farm** in Setup's Map row or `?map=farm`. Fixed golden late-afternoon sun: long soft shadows toward `world.farm.shadowAngle` (0.35 rad) for every building, tree, hay bale, fence and turbine/windmill (blades cast spinning shadows); warm grade layer (`FARM_LOOK`). Bouncy country music track `farm`.
- Generator `src/world/gen/farm.ts` + `farmBuild.ts` (`FARM_GEN`): paved county loop, village crossroads (houses/shops/bakery/school), 2-wide dirt farm lanes (`Tile.Dirt` with roadMask ≠ 0), a stream with 4 bridges, 3–4 farmsteads (barn, farmhouse, silo, shed), a corn maze plus corn fields, fenced pastures (2-tile gates), duck pond, windmill hill, orchard, woods, pumpkin patch, wind-turbine row, mud on lanes, a hay-bale ramp and hill crests. 13 place words (`FARM_PLACE_WORDS`). Layout mirrored per seed.
- Renderer `src/world/farmWorld.ts` / `farmGround.ts`, light `FarmLightSystem`. Players can drive through fence sections, which scatter and reassemble outside all player views.
- **Corn & mud** (`CornSystem`, `FARM_CORN`): corn caps speed at 60%, mud at 50% with a wobble; corn flattens into a stamped track that springs back as soon as it is off every player's view (or after 30 s). Rustle and splash sounds.
- **Animals** (`AnimalSystem`, `animalAI.ts`, `ANIMALS`): cows, sheep, pigs, horses in pastures, chickens in farmyards, ducks by the pond. They wander and scurry from fast cars; a hit sends them flying cartoon-style (star-eye tumble, spin, bounce, dazed, walk home). Never hurt, never damage cars (`CollisionSystem` skips animal contacts). Dino roar scatters them.
- **Farm traffic** (`farmTraffic.ts`, `FARM_TRAFFIC`): 25 pickups, 4 slow tractors with hay wagons (`HayWagon.ts`), 2 combines. All boardable and dino-tossable. Pickups drive like normal player cars when boarded. Tractors and combines use the player truck handling.
- The traditional four-sail mill spins on the pond hill, separate from the turbine row. Hay wagons swing on a physical hitch when rammed. A dino toss detaches the wagon, and it becomes a solid, free rolling obstacle again after landing.

## Player speed, bomb, and Beach & Harbor

- Starter cars top out at 310 px/s (dino car) or 285 px/s (kart). Acceleration, reverse, turbo, punch-through, and boost-jump distance use the half-speed balance. Steering rates stay the same. Dino lasers, ride speed, guide lead, crash impacts, freight smash threshold, and police pursuit have been retuned.
- A large homing bomb first appears after 25 s of driving. Its fuse throws sparks and a fiery orange glow. It moves at half its target's top speed, then knocks the target into a spin on contact. A later bomb can spawn 35 s after it explodes. Tune in `HOMING_BOMB`.
- The bomb, its shadow, and its fuse stay upright as each player's camera rotates.
- Pick **Beach & Harbor** in Setup. Tire tracks fade in the sand. Seeded beach groups include umbrellas, towels, coolers, beach balls and sandcastles. Use the beach ramps for jumps and drive through the pennant-marked market gaps. Cars can flatten sandcastles and scatter fruit crates, fish crates, barrels and buoys. Disturbed props return after they leave both players' views.
- The waterfront has a red-and-white lighthouse, ice cream cart, market stalls, and convertible sports cars. Two beachgoer designs with varying colors jump clear. Surfers, sailboats and gulls move around the channel. The suspension bridge has towers and cables, and the drawbridge shows a water gap, flashing lights and striped barriers when the ship passes.
- On the default five-minute round, sunset begins fading at four minutes remaining and reaches full night when two minutes remain. Wind gusts roll beach balls and the tidal surge pushes cars and loose shore props inland. Timing and strength are tuned in `HARBOR`.
- **Easy word pool:** dam remains eligible. Church and city now appear at higher levels.
- Harbor update verification: the 33-test Edge suite passed. After fixing traffic spawns on the drawbridge, typecheck, all 377 unit tests, and the three focused Harbor and Bomb browser tests passed.

## Mine

- Pick **Mine** in Setup. Cyan neon strips mark the race routes through dark caverns and across three reinforced causeways over a glowing, bubbling lava river. Each neon train pulls two illuminated ore wagons. The engines and wagons collide with road vehicles, and a heavy impact can derail the wagons.
- The caves include crystal clusters, glowing mushrooms, rock formations, glowing fissures, lanterns, floodlights, mining elevators, ore chutes and bins, timber portals, steam vents, drifting embers, pools, safety barriers, chevrons, and jump ramps. The map has its own music, "Crystal Switchback".
- A crystal rock monster guards Mine goals. Ram it to tame it, then use the right face button nearby to ride it. `&dino=now` forces the encounter for a quick check.
- Five boardable vehicles drive the cave roads: Cave Buggy, Crystal Runner, Survey Rover, Ore Hauler, and Rock Crusher. They accelerate faster and have higher top speeds when driven by a player. The Rock Crusher remains the slowest and heaviest. Hit ore crates or smaller vehicles head-on while driving it to smash crates and shove traffic aside.

## Factory

- Pick **Factory** in Setup's **Map** row. City is the default for new and older saved settings. Setup remembers the map selection, and quick launch can override it for that session. Factory is always night.
- Six lit canal bridges, a canal-side bypass, and factory cross streets connect the districts. The new southernmost bridge connects the loading loop to the east factory road. The south freight yard has an eastbound ramp. Oversized freight trucks serve the loading yards.
- The train stays on a closed rail circuit. Two sets of lights warn about the approaching train. The road network offers a bypass for either occupied crossing.
- Both cars have headlights in Industrial. Its music starts at GO and resumes after the dino cue.

## Playtest follow-ups

- Night is decided by the map: Factory is always night, City always day (the old City-lighting option and `?night=` are gone).
- A strong collision adds vehicle damage. Repeated hits lead to smoke, flames, and a comic burst when the engine stops. Tap pad **B** to highlight a nearby vehicle. Tap again within half a second to hop over as the camera follows. Your old vehicle stays behind. Keyboard controls are **B** for P1 and **N** for P2. A stopped car is replaced on a clear nearby road after eight seconds if the player stays in it. Cars take twice the hits they used to before breaking down (`VEHICLE_CONDITION.wreckDamage` 200). **Press Y (pad) twice quickly (R for P1 / Y for P2 on keyboard) to reset to your own starting car** on a clear nearby road, clearing damage; ignored during questions. **A correct answer repairs your car** (damage cleared, a stopped car drives again).
- **Keyboard transfer key:** same `transfer` action as pad B / the touch act button (`KEY_TABLES`): **B** for the WASD layout, **N** for the arrows layout. A white key-cap showing that key floats over a keyboard player's car (hidden for pad and touch players) while a car or the tamed boss crystal is in reach (`VehicleConditionSystem.updateKeyHint`, tunables `VEHICLE_CONDITION.keyHint*`). Tap it once to board the boss crystal; for cars tap twice (aim, then hop). While riding the boss, the same key fires its laser. `?debug=1` keys F6-F8 do not collide.
- When you take over a sedan, it drives about as fast as a starter car. Police cruisers are faster. Trucks have a lower top speed and extra weight to push traffic aside.
- The dino and rock monster toss traffic and loose props they walk into, knock loose train cars, and scatter Farm fence sections. Wild monsters can also knock a slow player car into the air and damage it.
- Up to two police cruisers pursue each player at once.
- Completing a goal activates the next goal immediately and redirects the guide buddy. Destination-ring glow fades to full transparency at the edges.

## Touch / mobile (single player, landscape)
- **Mobile = single player, decided at load** (`shared/device.ts`, `isMobile()`): true when `matchMedia('(pointer: coarse) and (hover: none)')` matches (touchscreen laptops have a fine primary pointer and the Android TV box has no touchscreen, so both stay desktop). Test override on any page: `?mobile=1` / `?mobile=0` (`?mobile=auto` clears it), remembered in `sessionStorage` for the tab so it survives launcher to game. Effects: the touch device and overlay exist from page load (no first-tap wait); no join slots, a second device can never join (`pollJoin` returns null once someone has), `?race=2` runs as 1 player; Title shows "Tap to play!" (no "1 to 4 players"/keyboard text) and a tap anywhere starts as player 1 ("Back to games" is tappable too); Setup shows ONE centered card (no "Press A to join" cards), NEXT is always shown and tappable (a New Profile opens the name flow first; otherwise it readies and continues) and B goes back to the title; Track select worlds are tappable (picks the world) and START RACE is tappable; Results buttons are tappable. A controller still works: `InputManager.get(0)` on mobile uses whichever of touch / pad was used last (overlay hides while the pad is in use, returns on the next touch). Desktop/TV behavior is unchanged (a touchscreen PC still activates touch on the first touch).
- **Touch device** (`src/input/touch/`): a DOM overlay (`TouchOverlay`) above the canvas; pure mapping in `touchMap.ts` (tests next to it). On desktop it joins `devices()`/`isConnected()` after the first real touch (`pointerType === 'touch'`); tapping its A on the title joins like a pad. Only one touch slot exists. The overlay hides while a gamepad was used more recently than touch.
- **Layouts** (`setTouchLayout`, driven from `src/main.ts` each frame): `race` = big ◀ bottom-left and ▶ bottom-right (one thumb each), smaller brake above ▶, pause + reset-car top-right; gas is automatic (throttle 1 unless brake), steering digital. **Action button** (yellow, left of ▶, `act`, 21vh) = pad B's `transfer` edge: switch car (two taps, like B), hop onto a beaten boss, fire the boss's lasers while riding. Always visible in the race layout; its look follows the race state (`touchActionView` in `touchMap.ts`, driven from `src/main.ts` through the non-contract `InputManager.setTouchAction`): car+arrow icon normally, a pulsing green crown while the boss crystal is within `VEHICLE_CONDITION.transferReach` of P1's car, pink eyes+laser icon while riding. It does not know about nearby traffic cars (the car icon never pulses). e2e: `tests/e2e/touchAction.spec.ts` (`ACTION_SHOTS=<folder>` for screenshots). `menu` = arrow pad + green A + red B. `none` during a pause-style question break (answers are tapped on the cards via `touchAnswer`, reported as `answer` on the next poll). The Pause menu uses `menu`. On mobile (`src/main.ts`) Title, Setup (incl. the new-profile flow) and Track select use `actions` (A/B only, bottom-right, clear of the cards), Results uses `none` (its buttons are tapped); desktop keeps `menu` everywhere outside races.
- **Mobile shell** (`shared/mobile.ts`, one call per page): portrait + coarse pointer shows "Turn your phone sideways"; the first tap requests fullscreen + landscape lock (best effort, iOS has neither). Page navigation (launcher to game) can drop fullscreen.
- **Install as app.** The production service worker downloads the launcher, both games, audio, scene pictures and other assets on the first online visit (about 44 MiB). Once the worker is active and controlling the page, you can reopen any of the three pages offline. The app uses the existing `public/manifest.webmanifest` and icons in `public/icons/`. The Vite dev server skips service worker registration.
- **Build stamp.** The launcher and both game titles show the build ID and build time, e.g. `Build da71071 · Nov 25, 4:12 AM CST`. The time uses the device's zone with a short zone label. If the device zone cannot be formatted, the formatter tries Chicago (CST/CDT), then UTC. A trailing `+` on the hash marks a build from a dirty checkout.
- **Updates.** The worker fetches launcher and game HTML from the network first, with a fresh query parameter on the internal request to avoid reusing a cached HTML URL. The visible URL and its parameters, including the TV wrapper's timestamp, stay intact. After three seconds or a network failure, it can serve precached HTML. While online, the app asks the browser to check `sw.js` and its imports for updates with `updateViaCache: 'none'`. A replacement worker activates in the background while a running game continues.
- **Confirm a deployment.** When the GitHub Pages workflow finishes, reload online and compare the launcher's build ID with the deployed commit's short SHA. If the stamp is still old, give the deployment time to reach your edge and reload again. In Edge DevTools under Application → Service Workers, check that the worker is activated. Append `?nosw=1` (or `&nosw=1`) to skip registration and unregister the worker for this site. Close other game tabs and reload the opted-out URL to release the previous controller. A later visit without the parameter enables offline play again.
- **Verify offline play.** Run `npm run build` and `npx vite preview --port 5232 --strictPort`. Open `http://localhost:5232/` and wait for an active, controlling worker in Edge DevTools under Application → Service Workers. Turn on Offline, reload, and open both games from the launcher. The Edge test runs with `$env:BRAINRACER_E2E_PORT='5232'; npm run e2e -- tests/e2e/offline.spec.ts`. Stop the manual preview first so Playwright can use the port. To check a local update, change `BRAINRACER_BUILD_ID` between two `npm run build` runs while preview stays up and compare the stamp before and after a normal reload.
- Try it: `npx vite --host --port 5184`, open `http://<pc-ip>:5184/` on the phone; or desktop `?race=1&input=touch` with touch emulation. Tunables: `TOUCH_CFG` in `src/input/config.ts`.
- Gaps: name entry would need the on-screen keyboard; iOS has no fullscreen API for pages (use Add to Home Screen); no second touch player. The mobile Setup card is the normal 450 px panel centered; tablets with a near-4:3 screen may see the A/B buttons overlap the track grid corner. e2e: `tests/e2e/mobile.spec.ts` (set `SOLO_SHOTS=<folder>` for screenshots).

## Known gaps (also tracked in NEXT.md)
- Unused config keys: `WORLD.bigAirSec`. HudTest still emits a "Nice jump!" popup (ignored).
- Police bump picks the nearest cruiser to the crash point; no traffic right-of-way at junctions.
- Nothing has been checked by ear (audio) or with real Xbox pads yet; see the playtest checklist in NEXT.md.

## Admin settings

On the Join screen, click or tap the gear in the upper-right corner and answer the multiplication question to open **Admin Settings**.

Hold both triggers and press **Start** on a gamepad, or press **F9** on a keyboard. The game keeps these shortcuts hidden. Use left/right to adjust an option and Confirm from that row to accept and close. Advanced pauses every other running scene and resumes them on close. In a race the Start press also opens the pause menu underneath. Source: `src/scenes/ConfigScene.ts`.

- **Music / Sound FX volume**, **Round length**, **Time between questions**: saved in the normal settings (URL params `?round ?every ?music ?sfx` only override when actually present). Round/interval apply to the next race.
- **Audio mode** Live / Pre-render / Files (`audioMode`, default Files since 2026-11-20: it fixed the ONN box's audio clock from ~0.6x to ~1.0x). **Files** plays pre-rendered Ogg Opus files shipped in `public/audio/` (rendered once on the dev PC by `npm run audio:render`), so a weak box never synthesises or renders anything: at unlock it fetches `audio/manifest.json`, decodes the 35 sfx/loop files and the engine loop (about 0.3 s on a desktop), then decodes the 19 music tracks one after another (title first). Decoding uses a 32 kHz (music) / 44.1 kHz (sfx) `OfflineAudioContext` and each buffer is trimmed/padded to the manifest's exact sample length, so Opus padding never moves the loop points; they then go through the same buffer playback paths as Pre-render (engine Sample uses the file's loop too). Until a track is decoded its music stays silent (never live-synthesised); sfx fall back to live synthesis until their file is in. If the manifest cannot be fetched the sfx are rendered offline instead; a missing music/engine file is rendered offline too. Debug readout line 3 shows `mode files  sfx n/N  music k/M`. Pre-render details (same playback code): Pre-render renders sounds once into AudioBuffers (Tone.Offline) and plays them with plain native nodes, so the race audio graph is a few AudioBufferSourceNodes instead of live synths (for boxes whose audio render thread cannot keep up; symptom: debug `clock` well below 1.00x). Applies live: switching on starts the background render (sfx first, ~35 buffers in a few seconds on desktop; then the 19 music tracks, title first; the buffers are not persisted, every page load re-renders). Until a sound or track is ready the live version plays, and a running track swaps to its buffer at the same phase with a 0.3 s crossfade. Switching to Live stops using buffers (they stay cached). Details: sfx = mono 44.1 kHz buffers (rate 1, pan 0, trimmed) played through StereoPanner and Gain with the same TRIM/voice limits; `siren` (both loudness variants) and `skid` are seamless loop buffers; music = stereo 32 kHz, one loop (ring-out folded back onto the start) per track, rendered in 4 s windows because one big offline render is several times slower. The decoded PCM buffers total about 223 MiB once everything is cached. A `rate` option on sfx now also changes the length (it is a playbackRate), where live mode only scales pitch. Code: `src/audio/bufferUtils.ts` (pure helpers, tested), `sfx.ts`, `musicPlayer.ts`, `engineSound.ts`.
- **Re-rendering the files**: `npm run audio:render` (needs ffmpeg on PATH and Edge; takes about two minutes on the development PC). It starts vite on port 5186, runs the dev scene `src/scenes/dev/AudioRender.ts` in a muted headless Edge (same offline code as Pre-render, incl. MIDI overrides), and encodes Opus (music 96 kbps stereo, sfx/loops 64 kbps mono) into `public/audio/{sfx,music}/` plus `manifest.json` (exact sample length and rate of each source PCM, loop flag, BPM/beats/loop seconds, decoded music levels, `sourceHash`). Short loops (siren x2, skid, engine) are encoded as 3 back-to-back copies and the middle one is used. `sourceHash` covers the renderer, synth sources, loudness normalization and `src/audio/music/**` (CRLF-normalised); `scripts/audioManifest.test.ts` fails with 'audio sources changed: run npm run audio:render' when they differ. Commit the regenerated assets and live gains. The shipped audio totals about 14.4 MiB.
- **Admin Settings → Audio** groups Music, Sound FX, engine and playback settings. **Engine level** sets the engine-only gain to 25%, 50%, 75% (default), or 100%. It saves per device and applies live. A shared filter reduces low-frequency rumble in all engine modes.
- **Engine sound** Full / Lite (one saw + lowpass) / Sample / Off. Live. Sample = a 2 s idle-pitch loop (saw + square -> lowpass, no vibrato) rendered once and played as a looping buffer; playbackRate follows speed (55..170 Hz ratio), gain follows the Full curve, boost is +5% rate and +0.04 gain. Independent of Audio mode.
- **Audio buffer** Fast / Balanced / Safe = Web Audio `latencyHint` interactive / balanced / playback. Applies after reload.
- **Schedule ahead** 0.1 / 0.2 / 0.3 s Tone look-ahead. Live. Larger = more starvation tolerance, more latency.
- **Compressor** On/Off: master -> compressor -> limiter -> out, or master -> out. Live.
- **Frame-rate cap** 60 / 30 (Phaser `fps.limit`). Applies after reload.
- **Debug readout** (bottom-left, always on top): `FPS`, audio `state`, `clock` (audio-clock advance / wall-clock over the last second; ~1.00 healthy, lower = audio starving), `stalls` (1 s windows with clock < 0.5 while visible), `lat` base/output latency ms, `ahead` look-ahead s, `sfx` live sfx voices, `eng` engine mode. A third line adds `mode live|pre`, `sfxReady n/N` (pre-rendered sfx buffers incl. 3 loops), `music cached k/M` and `RENDERING` while offline jobs are queued or running.
- **Traffic** Normal / Reduced (~50%) / Minimal (~25%) (`traffic`, applies to the next race). `scaledCount(n, level)` in `deviceTuning.ts` (rounds up, never below 1 for a positive count) scales every ambient-vehicle limit in `TrafficSystem.init` (city/harbor/underground cars, industrial regulars + freight trucks, farm pickups/tractors/combines), read once at race start. Police, dino, parked and story vehicles are untouched. Spawns stay seeded; there are just fewer.
- **P1 gas / P2 gas** A button / Trigger / Auto (`gas: [p1, p2]`, gamepads only, keyboards unchanged). A = max(RT, A) as before; Trigger = only RT gives throttle (A still confirms/answers); Auto = full throttle unless LT > 0.1 (so braking/reversing still works). Why: on the ONN in TV Bro, holding a button on the second controller flips TV Bro into controller-as-mouse mode; analog triggers avoid it. Applied only in `InputManager.get(player)` (races), so `any()`, menus and the LT+RT+Start combo always see the raw pad. Logic: `gasThrottle` in `src/input/mapping.ts`.
- **Input readout** (with Debug readout on): a top-right block (clear of the bottom timer bar and the centered scoreboard) lists each connected pad as `p0 Xbox b[0,7] L.00 R.85 x.12 y-.50` (pressed button indices, LT/RT values, left stick) and `keys <last 3 key codes> + age`. It reads `navigator.getGamepads()` and `window` keydown directly (a deliberate exception to rule 8, diagnostics only).
- Audio also tries `resume()` on `statechange`, tab-visible, and any key/pointer press if the context is not running.

## Shared profiles (2026-11-22)

- **Profiles are shared data** (`shared/profiles.ts`, localStorage key `hub.profiles`): `{ id, name, createdAt }` with opaque ids (`p1`, `p2`, ...; never reused). API: `listProfiles`, `getProfile`, `createProfile`, `renameProfile`, `deleteProfile`, `validProfileName` (letters and spaces, 10 characters max, one rule for every app), `ensureProfiles`, `legacyIdMap`. The launcher, Brain Racer (`BootScene`) and Adventure Workshop call `ensureProfiles()` at startup. Names live only in the shared store; each game keeps its own per-profile data under its own keys, keyed by profile id (Brain Racer: `Settings.racerProfiles` and `brainracer.racers.v1`).
- **There are no built-in racers.** A fresh device has zero profiles; the first player in Setup lands on New Profile ("Make your racer!": name, age, level, question types). Quick races (`?race=N`) on a device without profiles run as an unnamed racer (new-profile defaults, no progress saved, no rewards); with profiles, slot n uses the n-th profile.
- **One-time migration for the family devices (temporary):** `shared/legacyProfiles.ts` (the only file allowed to hold the old names; delete it later) runs inside the first `ensureProfiles()` on a device that has Brain Racer localStorage data (settings, racers, second player, old unlocks or tuning). It creates the four old built-in racers, then the custom racers in their saved order, as profiles (saved renames kept) and stores `hub.legacyIds` (old id to new id). `src/core/legacyRacers.ts` (also temporary) then remaps Brain Racer's settings (`players[].profile`, per-racer settings, with the old per-family defaults for anyone not edited in Admin), the saved second player and the progress keys once (marker `brainracer.legacyRemap.v1`). The old shared unlocks (`brainracer.unlocks.v1` / `content.v1`) become progress for the first two old racers, as before. A device without Brain Racer data creates nothing.
- **e2e:** specs that use Setup seed profiles with `tests/e2e/profiles.ts` (`seedProfiles`: Robin, Sam, Kim, Lee as `p1`..`p4`, written to `hub.profiles` so the migration never runs).
- **Grown-up Profiles panel:** open **Profiles** in Adventure Workshop’s grown-up settings or Brain Racer’s **Admin Settings**, next to **Racer Profiles**. Both games show creation dates, progress from both games, and case-insensitive same-name markers. Use **Rename**, **Delete** (two confirmations, with **No** selected), or **Merge into…** to choose which profile to keep. The duplicate-name hint’s **Merge** action selects the oldest matching profile as the destination and asks for confirmation. Open tabs reflect profile changes even with Family sync disabled. A merge keeps the combined profile in one player slot or pane and returns any duplicate selection to the picker. Gamepad Back closes the Profiles panel and returns to the grown-up menu.

Adventure Workshop shows the upper-right gear on every device on the join screen and the 1P profile screen. Click or tap it and answer the multiplication question to open grown-up settings. The gear hides while those settings are open. F9 and LT+RT+Start also open grown-up settings.

Adventure Workshop test launches read the active card directly from the player's save. Both shops draw static
run art before registering textures, avoiding Phaser's initial pixel readback and blank upload. See the
[Workshop test launch notes](WORKSHOP.md#test-launch-c52).

## Adventure Workshop touch navigation

Tap a station part once to preview it. The selected part shows its owned status or price. Tap it again, or tap
**OK** / **Buy**, to equip it and return to the room. The room and challenge board have an upper-left **Back**
button to the Race Shop / Dino Lab picker. The mobile title has a **Back** button to the game launcher.
Pad and keyboard controls keep their previous behavior. See [Workshop touch navigation](WORKSHOP.md#touch-navigation-c53).

## Adventure Workshop progress report

Open **Grown-up settings → player name → Progress report** to see the Race Shop or Dino Lab record. Solved tests
show the win date and tries (no hint column: every failed try already names a fix). The report compares average tries across the latest two groups of ten
wins and shows the share of measured wins solved on the first try. Older wins still appear with unknown tries.
The learning record follows the profile through Family sync and duplicate-profile merges. See the
[Workshop progress report notes](WORKSHOP.md#progress-report-c55).

## Adventure Workshop Starter cards

On Starter, each player sees cards numbered **1**, **2**, **3** from left to right, with short part instructions
and the existing status badges and colors. Results identifies the test by its number at launch. Grown-ups can
see the saved titles in the Progress report. See [Starter challenge cards](WORKSHOP.md#starter-challenge-cards-c57).

## Family sync

On a build configured with `VITE_SYNC_URL`, open **Family sync** from either game's grown-up settings menu. On the first device, choose **Make a family**, then **Show code**. On another device, choose **Join a family** and enter that code, or scan the QR and confirm the join in the grown-up panel. Links with `?join=<code>` work from the launcher and either game. Keep the code and QR private. Anyone with either can access the family's profiles and saved progress.

Profiles, Brain Racer unlocks and personal settings, Adventure Workshop saves, and JBQ gardens travel together. Controls, audio, device tuning, and Workshop Admin Mode stay on the device. No names beyond the existing profile display names, accounts, or email addresses are needed. The Worker stores the shared profile data and a hash of the family code.

Play saves locally, including offline. The games check for changes when opened, when the device reconnects, and when a profile is chosen. Saves queue a background upload. For a device handoff, use **Sync now** on the second device before choosing a profile. The profile picker dot is gray when unlinked, green when connected, amber when offline, and red when sync needs attention. The grown-up panel shows pending changes, the last sync time, and any error.

If joining a family shows the same child twice, use **Profiles → Merge** or **Merge into…** after syncing each device. Both games’ earned progress is combined under the selected profile. Family sync uploads that profile before removing the duplicate on the other devices. If another device deletes the destination while a merge is pending, sync restores the combined profile. Names sync independently of game saves. See the [duplicate profile steps](FAMILY_SYNC.md#merge-duplicate-profiles-after-joining).

**Leave family on this device** clears membership here and preserves local saves. **Delete family for all devices** removes the remote family after two confirmations. Each device retains its local saves. See the [storage inventory and merge rules](FAMILY_SYNC.md) for details.

Sync is off by default. Set the `VITE_SYNC_URL` repository variable for the Pages build after deploying the Worker. In the local Vite dev server, open `/workshop.html?syncfake=1` or `/racer.html?syncfake=1` to try the panel with an in-page fake server that stays with that tab. The browser test shares a fake server across two isolated devices.
