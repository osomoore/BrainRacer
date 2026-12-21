# Number Ranch town plan

## Goal and current baseline

Turn the depot stop into a small, readable town scene. Players ride to a place, then open its
menu: the **Corral** manages horses and training; the **Outfitter** sells tack and cosmetics.
The town stays a useful break between trips and gives collected horses a visible home.

Today `logic/ranch.ts` deposits completed equations when a rider enters the depot circle.
`ride.ts` opens that rider's DOM `TownPanel` with a button or menu input. The panel has Trip,
Stable, Collection Book, and Outfitters tabs. Progression rules live in `logic/progression.ts`
and saves are keyed by profile in `logic/progressionSave.ts`. The catalog defines horses 1–100
and their natural four stats. Preserve these paths and the per-rider ownership model while
replacing the town presentation. Keep gameplay and economy rules pure in `logic/`; town
rendering and input belong in the view layer.

The following is a design proposal, not an implementation. It assumes the existing depot remains
the arrival point, existing profiles migrate forward, and every rider gets a separate focus and
menu state. The field-fix work separately addresses stamina, dexterity/jumping, fixed endpoint,
and B release/hold behavior; this plan does not redefine those controls or stats.

## Town layout

Top-down, compact, with a broad central street so either rider can reach either stop. Buildings
and landmarks carry large labels and distinct silhouettes. The map stays visible behind menus.

```text
                         NORTH
       +--------------------------------------+
       |  CORRAL                 Stable gate  |
       |  +------------------+       ||        |
       |  | small barn       |  horses / hats |
       |  |  (stable)        |                 |
       |  +------------------+                 |
       |  fenced yard: recent horses + cowpoke |
       |  cowpoke hats mark the Corral prompt  |
       |              [enter zone]             |
       |                                        |
       |============= MAIN STREET ==============|
       |                                        |
       | [OUTFITTER]                 [DEPOT]    |
       | saloon front / hitch rail    arrival   |
       | enter zone → shop            circle   |
       +--------------------------------------+
                         SOUTH
```

The fenced Corral shows a small barn and the latest stable horses. Cowpokes' hats are visible
above the fence and act as a playful landmark. The Outfitter reads as a saloon from the street.
Avoid tiny signage: label each interaction zone at projector scale. When a rider has unprocessed
trip horses, the Corral gets a clear arrival marker so the player knows where to go.

## Interaction and focus

- Ride into the Corral yard or street space in front of the saloon. Show a high-contrast prompt
  naming the place and action. The prompt is also available to touch/mouse players as a large
  button. Inside either zone, rebind the normal lasso action (A/Space/touch **Lasso**) to open
  that place's menu: training in the Corral, shopping at the Outfitter. Keep common Back/menu
  input separate and available to close/leave the menu. Keyboard E can remain as an entry alias.
- Opening either place replaces the town view with its focused menu, while the town scene remains
  underneath. Hide the riding HUD controls while the menu is open. Common Back/menu closes the
  menu; the lasso action opens it from its interaction zone. Do not let a held gameplay action
  fire when returning to riding.
- One menu owns input at a time per rider. For two players, the other rider may continue riding
  and interact with their own town stop; one rider's modal must not steal or pause the other's
  controls. At narrow split-screen widths, keep each menu inside its rider's viewport and make
  focus/scroll local to that menu.
- Controller focus follows the visible order. Up/down moves through rows, left/right moves
  between columns or adjusts the focused control, confirm activates, and back closes. Keep a
  visible focus ring and scroll the focused row into view. Touch targets are large and do not
  depend on hover. On close, restore focus to the prompt the player used.
- Corral menu: horse picker in a scrolling thumbnail strip/list, selected horse detail, stats,
  training bars, price per next tier, and train buttons. The most recently kept horses appear
  first. A selection clearly marks the current mount. Empty-state copy points to the next ride.
- Outfitter menu: category tabs for lassos, saddle, blankets, and hats; item rows/cards
  show name, effect, level, price, owned/equipped state, and a preview on the active horse.
  Blankets and hats are explicitly cosmetic. Purchases and equip actions have clear confirmation
  feedback and never silently charge an unaffordable balance.

## Horse collection and money

This replaces the current **keep one horse per trip or skip it** rule. On a successfully banked
trip, resolve every accepted catalog horse in caught order: add each first-seen number to the
stable and convert each already-owned number to currency. There is no one-horse limit. A horse
becomes a capture only after its tug succeeds and it is accepted into the equation; ownership
or duplicate payout commits when that equation is banked at town. A failed tug, bounced answer,
or horse released from an unfinished equation is not a capture and earns no currency. Until a
trip is banked, keep its existing pending-trip behavior and grant neither stable ownership nor
duplicate currency.

First capture of each numbered catalog horse is kept in the stable without a currency payout.
On a later duplicate capture, pay its value in currency instead of creating another stable copy.
Horse value is `ceil(number / 10)`: #1–10 pay 1, #11–20 pay 2, and #21 pays 3. Keep banked
equation points regardless of horse collection; capture resolution is automatic on bank, with
the first copy going to stable and later copies paying currency.

Use a spendable **Wallet** balance and call its units coins. Lifetime **Score** stays separate.
After this change, equation awards add to Score only; duplicate captures alone add new coins to
the Wallet. Outfitters and training spend wallet currency. Preserve each profile's existing
spendable `points` balance as its opening Wallet balance during migration, once, so players do
not lose already-earned shop funds. Do not backfill coins from lifetime Score or award new coins
for equation points.

Horse training is purchased per stat and tier, independently for each horse/stat, up to the
existing per-stat cap of `floor(number / 10) + 1` bonus points. Let `x = ceil(horse number / 10)`.
Tier `t` costs `2tx`: for #21, `x=3`, so Speed tier 1 costs 6, tier 2 costs 12, and tier 3
costs 18. Disable the current distance-earned credit source for new progress; preserve already
earned credits in legacy saves as credits that can be applied to future training before coins
are charged. The UI shows current/max, filled progress, the next tier cost, and a disabled/maxed
state. Training cannot exceed the existing cap.

## Gear and stats

The Outfitter sells lasso variants. Starter proposal: one equipped lasso slot, with variants
upgraded by rope tier; each variant shows four independently explained scaling meters: **larger
loop**, **faster throw**, **longer throw**, and **better tugging**. Leave exact strengths and
prices for balancing. Use the existing gear slot/equip pattern where possible. Saddle improves
dexterity through the existing **Turning** stat/handling; this is not a fifth catalog stat and
does not change jump behavior. Blankets and hats change looks only and must not alter stats or
lasso behavior.

Keep the four catalog horse stats visible: Speed, Acceleration, Turning (the underlying
dexterity/turning stat), and Stamina. Present saddle dexterity as better turning handling, not a
fifth horse stat. The separate field-fix's jump behavior stays separate from saddle turning.

## Save and progression behavior

Continue to persist town state by stable profile ID through `loadTownProgress` and
`updateTownProgress`. Bank equation points, duplicate payout, newly owned horses, and pending
queue removal atomically so reload cannot pay twice or lose a horse. Before banking, pending
horses cannot be spent as currency or mounted. Opening/closing a menu does not alter progress.
Purchases, training, equip, and mount selection save immediately. Restore each profile's town
and active mount on reload. Preserve existing horse IDs and `mountId`; migration must not
renumber mounts or strand the active mount. Preserve gear, score, and pending horses when adding
currency/training fields. If an old save contains duplicate catalog numbers, preserve the oldest
or active copy and its training, convert later copies to currency once, and record migration so
it cannot pay repeatedly. Pending legacy trips resolve under the new rule when banked.

Catalog overflow answers (0 or above 100) remain valid arithmetic horses but do not count as
catalog ownership and do not pay duplicate currency. Keep the current behavior that only
catalog horses 1–100 enter `trips`; preserve any legacy out-of-range stable/pending data without
converting it into a catalog duplicate.

Stable selection remains independent per rider. If the stable already contains #21, capturing
another #21 and banking it credits 3 currency and leaves the existing horse and training intact.

## Examples

- Rider catches #21 for the first time and banks the equation: bank its points, add #21
  to that rider's stable, and give no duplicate currency. The horse's natural catalog stats are
  displayed with empty training bars.
- Rider later catches #21 again: bank the equation's points and add 3 currency; do not replace,
  reset, or duplicate the trained stable #21.
- Rider captures #21 twice in one trip: when the relevant equations bank, the first accepted
  copy creates the stable entry and the second pays 3 currency. A failed tug or released,
  unfinished catch gives neither ownership nor payout.
- Correct answer horse #101 completes an equation: award the equation normally, with no catalog
  stable entry or duplicate payout for that answer.
- The rider trains #21's Speed: tier 1 costs 6. The next Speed tier costs 12. Training Turning
  has its own tier counter and its own next cost.
- Two riders arrive together. Player 1 opens Corral and selects a horse while Player 2 keeps
  riding or opens Outfitter. Player 1's focus and menu do not move or close Player 2's menu.

## Acceptance criteria

1. Town is a readable top-down area with a fenced Corral, small barn, visible stable horses,
   cowpoke hats, and saloon-like Outfitter frontage.
2. Entering each interaction zone exposes a clear prompt; the normal lasso action opens the
   place's menu, and common Back/menu closes it without leaking a gameplay input.
3. Corral supports controller, keyboard, and touch selection from a scrollable horse thumbnail
   list; selected horse stats, training bars, caps, and next-tier costs are legible.
4. First catalog capture enters stable with no capture currency. Duplicate capture pays
   `ceil(number / 10)` currency and leaves the existing mount untouched. #21 is worth 3.
5. Training follows `2tx` for tier `t` and `x=ceil(number/10)`, independently per horse and stat;
   each stat is capped at `floor(number/10)+1` bonus points; unaffordable and maxed training
   cannot mutate saves.
6. Outfitter offers purchasable lasso variants with visible scaling meters for all four effects,
   saddle turning/dexterity improvement, and cosmetic-only blankets/hats. Previews and equipped
   state are clear.
7. Two players can use separate town menus/focus without affecting the other's riding or saved
   state. Menus remain within their player's view at split-screen sizes.
8. Save and reload preserves each profile's wallet, stable, trained stats, mount, gear, and
   pending trip. Existing saves migrate without losing those values.
9. Town interactions are reachable and understandable on a projector and on touch/controller;
   text and focus targets meet Number Ranch's readability and input conventions.

## Decisions to settle before implementation

- What are the exact prices and stat scaling for lasso variants and Outfitter items? Keep these
  balance values open until the effects can be tuned in play.
