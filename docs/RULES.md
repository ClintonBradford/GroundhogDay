# GroundhogDay rules spec (draft)

The aim is to capture the feel and core concepts of Leap Day (Spry Fox and Sparkypants, 2013), not to recreate every mechanic precisely.

**Sources**
- **[W]** fan wiki dump (`inspiration/wiki-pages/`, CC BY-SA). It reflects several game versions, mostly early ones.
- **[R]** recipedia archive, a more recent version. See `docs/research/recipedia-analysis.md`.
- **[P]** 2013 press coverage.
- **[D]** our own design decision.
- **[OPEN]** not yet decided.

Where sources conflict, the newer one wins.

## 1. The core loop

1. Each player clears frozen ground in a shared world by putting up maypoles, which reveals resource nodes.
2. The player lays paths and places homes. Groundhogs come out of their homes each morning and walk the paths, following a fixed rule.
3. Groundhogs pick up raw goods from nodes and carry them into workshops. A workshop turns its inputs into a more valuable good.
4. Goods delivered to the player's burrow (the original's castle) are sold. Income is measured per day and paid out continuously (§2).
5. Income buys more buildings, which cost more with each one built.
6. Deliveries to frozen altars are the world's goal: once every altar has what it wants, the world is complete (§7).
7. Players depend on each other, because each player digs up a unique gem (§6).
8. **[D] Shared credit.** Every good remembers whose resources went into it: the territory its raw goods were harvested in, and the owners of the workshops it passed through. When it is sold, *each* of those players, and the owner of the burrow it is sold at, earns its full value. Nobody's share is split, which rewards collaborating on big goods.

Feel: a cozy, readable clockwork machine. Nobody steers individual creatures; you shape the routes and watch the machine run.

## 2. Time

- **The day is the unit of play [W].** At dawn every resource node respawns and groundhogs leave their homes. At dusk they vanish, and a short night passes.
- **Length:** a day is about 90 s, then a night of about 10 s, so about 36 days per real hour [W]. **[D]** A world lasts until every altar is filled (§7), not a fixed time; the original's worlds lasted 4 real days [P]. **[D]** A world nobody plays or visits for a week is cleared, finished or not.
- **Ticks:** the simulation tick is one "hop". One day is 148 hops [W].
- **Layout changes take effect at once.** New roads are walkable immediately, and a hole built during the day puts its groundhog out straight away. Demolishing a hole sends its groundhog home. The visible day just carries on with the new layout.
- **Income comes from the reconciled day.** A day's income is the total sale value of what one *whole* day, from dawn, would sell with the layout as it stands now. It is shown as "+X per day" [W]. The partly built visible day does not set the income; it matches the reconciled day only from the next dawn.
  - It is paid out every 8 hops (about 5 s), each payment a prorated share of the full day and night cycle at the current layout's rate. A layout left unchanged for a whole cycle earns exactly one day's income. A layout finished late in the day earns only for the rest of that day.
  - Visible sales are for show and credit nothing themselves.
  - [D] Income is a pure function of the layout, so every client computes the same figure, and offline catch-up multiplies it with no simulation beyond one day.
- **[D] Days are independent.** Each dawn clears everything except what is built: walkers, workshop slots and products, and carried goods all go, and nodes restock. A day depends only on the built layout (buildings, roads and territory). Movement has no randomness, so a day with no new commands plays out exactly like the previous one, and like the reconciled day.
  - Only running totals carry over: money. Altars start again each dawn too (§7).

- **[D] Practice** is a private world for one player, whose clock can be paused or sped up. It starts with 50,000 instead of 20,000, enough to try one of everything the guide shows.

## 3. Walkers (groundhogs and trains)

- **Route rule [W]:** at each step, go straight ahead. If there is no path ahead, turn right. If right is blocked, turn left.
  - **[D] Groundhogs never turn back.** At a dead end they stop and stay put, so roads need loops to keep them moving.
- **Path speed [W]:**
  - A stone path takes 1 hop per tile; a wood path takes 2.
  - Changing between path types costs 1 extra hop.
  - Example: stone, wood, stone takes 5 hops.
- **Carrying [W]:**
  - A walker carries one good. (In the original, a later "hauler" walker carries two.)
  - **[D] Walkers act only on arriving at a tile.** A walker that is standing still (at a dead end, or waiting behind another) never picks up or puts down.
  - An empty walker picks up the first good beside it, in priority order front, then right, then left.
  - A loaded walker puts its good down as soon as a valid receiver is beside it.
  - **[D] Both on one tile.** A walker that arrives with a good drops it off first if it can. If its paws are then empty, it picks one up on the same tile. It never picks up first.
- **Crossing [W]:** when walkers meet head-on, one hops over the other, stacking at most 2 high. Walkers going the same way do not overtake; the one behind waits. `[OPEN]` The exact queueing rule.
- **Trains [W, D]:** they come out of depots each morning and follow the same route rule, but keep to rails. Groundhogs keep to roads.
  - **Speed:** a groundhog on flagstones crosses 1 tile a hop. A train and a jump train cross 2, and a fast train 4.
  - **After every tile** a train drops off and picks up as a groundhog does, so it may do so several times in a hop.
  - **[D] No harvesting:** a train passes by resources, and takes the next good beside it if there is one. Groundhogs harvest. Trains can carry raw goods that a crane gives them, and take what workshops make.
  - **Passing:** trains and fast trains wait while another train is in their way. Jump trains hop over oncoming trains, and oncoming trains can pass them, so a single track works both ways. Nobody overtakes.
  - **Order within a hop [D]:** everyone moves one tile in the order they were built, then trains move on in turns, the faster ones more often.
  - `[OPEN]` Level crossings: roads and rails can't cross yet. Cranes pass goods between them.

## 4. Map and territory

- **[D] The world is a torus:** it wraps in both x and y, so it has no edges.
  - Paths, walking, territory radii and buildings all carry on across the wrap.
  - A building's footprint may straddle the wrap, and its input and output tiles work from either side.
  - Positions are stored normalised to the map; only a footprint larger than the map is refused.
  - Shared worlds space their burrows evenly around the torus, 26 tiles apart on a 52×52 map.
- **Frozen ground:** the world starts covered in snow. Each player's heat towers (the original's fire towers) melt a radius around them. That radius is the player's territory and reveals the nodes inside it [W].
- **Abandoned land:** other players can vote to remove an abandoned player's tower; three votes are needed [W]. This frees land and altars held by players who have left.
- **Nodes [W]:**
  - Trees give wood, rocks give stone, ponds give water and bushes give food.
  - Gem veins yield one special material per player. Every gem vein inside one player's radius yields that player's type.
- **[D] Where resources grow** (`packages/sim/src/create.ts`):
  - **Regions:** a new map is divided into regions about 13 tiles across. One in four is open ground. In each of the others one kind of resource is common, and a quarter of all the resources outside home land are scattered between them.
  - **Shared out evenly:** every burrow has about as many open regions around it as the others, and a mix of rich ones. Two of each kind always grow on a player's first land, close together.
  - **Room to build:** nothing grows within 3 tiles of an altar or 2 tiles of a burrow.
  - **Enough for the goals:** every new map grows at least 5% more of each raw good in a day than all its altars want together. Usually it grows more: about 3 tiles in 100 have a resource, plus the ones at home.
- **[D] Territory is structural state.** Towers and their radii are the claim mechanism that the conflict-resolution design arbitrates.

## 5. Buildings [W, retheme D]

Costs rise linearly with each one built: the first costs C, then each next one costs Δ more. **[D]** For paths and rails, Δ is about half the original's: 3 for a dirt track, 4 for flagstones and 50 for rails. Worlds started before trains keep the original's 5 and 7.

**[D] Demolishing:**
- **Full refund at the latest price.** Removing anything (building or path) refunds what the next one would cost after the removal, which is the most recent price paid. Building and demolishing therefore always net to zero, in any order. For example, with maypoles at 4,000, 8,000 and 12,000, removing the first refunds 12,000, and the next one costs 12,000 again. Replacing a path with another kind refunds the old one.
- **Clear everything** removes everything a player has built in one go, refunding every penny. It gives a clean slate with all money earned so far.
- **Undo:** recent demolitions (single removals, drag strokes and clears) can be undone. Undoing rebuilds them at current prices, which come to what was refunded; anything whose spot has since been taken is skipped.
- **Maypoles** can come down; their ground refreezes unless another burrow or maypole holds it. Territory is recomputed from all burrows and maypoles in build order, so earlier claims keep contested tiles. Taking one down is refused while any of the player's roads or buildings stand on ground that would refreeze.
- Burrows, nodes and altars cannot be demolished.

**[D] Moving:** a player's holes, depots, workshops and cranes can be dragged to a new spot or rotated, for free. The new spot must be the player's own clear ground (it may overlap the building's old tiles). A moved workshop keeps its recipe but starts empty, a moved crane lets go of what it holds, and a moved hole's groundhog or depot's train starts again from the new spot. Maypoles cannot be moved: contested ground belongs to the oldest claim, so a moved maypole could take a neighbour's ground from under their roads and buildings. To put one elsewhere, demolish it and build again. Paths cannot be moved.

| Concept | Size | Notes |
|---|---|---|
| Maypole | 1×1 | **[D]** The original's fire tower. Built on your own ground, it melts the snow for 7 tiles around and claims any unclaimed tiles there. Costs 4,000, then 4,000 more each time. |
| Big maypole | 1×1 | **[D]** Reaches twice as far, 14 tiles, for five times the price: 20,000, then 20,000 more each time. The two kinds go up in price separately. Only in worlds started since it was added. |
| Home | 1×1 | One groundhog comes out each morning. Later variants: a home with two groundhogs, and a "hauler" who carries two goods. |
| Path, slow | 1×1 | Cheap, 2 hops per tile. |
| Path, fast | 1×1 | Costs more, 1 hop per tile. |
| Small workshop | 2×2 | 3 input slots, plus a 4th tile where the product waits for pickup. |
| Large workshop | 3×3 | 5 input slots. Needed for 5-input recipes. In the original it was unlocked after 2 games. |
| Thrifty workshop | 2×2 | Uses 2 inputs, and its output is worth ⅔ of normal. |
| Crane | 1×1 | The original's hand-off. Takes a good from a walker on one side and gives it to a walker on another: straight across, or round a corner (one kind for each direction). It holds one good and takes a hop to swing. Cannot load into or out of buildings. This is how players trade. **[D]** Its owner earns no share for it. |
| Fling pair | 2×2 | Throws a good to a matching fling pair in line with it. |
| Rails | 1×1 | For trains only (§3). |
| Depot | 1×1 | One train comes out each morning. There is one kind each for trains, jump trains and fast trains. **[D]** The last two start at 4,000 and 8,000, as the wiki doesn't give their prices. |
| Message post | 1×1 | Chat inside the world. Can be placed in another player's territory. |

- Most buildings can be rotated to four orientations.
- Advanced buildings are unlocked by progress. Placing one takes a limited inventory slot.
### Crafting [W, R]

Workshops run in **set-recipe mode**, the newer behavior:
- **Choosing a recipe:** the player sets one recipe on each workshop. The workshop accepts only goods that the recipe still needs, counting duplicates. A walker carrying anything else keeps it.
- **Crafting:** once all of the recipe's inputs are in (1–5, using as many slots as needed), they are consumed.
- **Crafting takes one hop.** The product appears on the output tile the hop after the last input lands. The walker that delivered the last input can pick it up on its very next step, if its route passes the output tile.
- **A full output tile blocks the workshop.** While a product waits on the output tile, the workshop refuses every input. It accepts inputs again once a walker picks the product up.
- **Order within a hop [D]:**
  1. Walkers move, then drop off and pick up goods.
  2. Workshops whose inputs are complete consume them, and cranes swing what they were given.
  3. Their products, and the goods the cranes hold, can be fetched from the next hop on.

### Deferred: freeform mode

The older original had no recipe selection:
- A 3-slot or 5-slot workshop accepted any good and crafted whatever its contents matched.
- Recipes could be vague, with "?" standing for any good (bread was food + ? + ?).
- When several recipes matched, the most specific one won.

The newer recipe set cannot drive this mode. Its recipes vary in length, so the inputs of a short recipe can be the start of a longer one, and the workshop cannot tell when to craft.

Freeform will return as an optional per-workshop mode **with its own prefix-free recipe tree**, designed separately. Ground rules so far:
- A workshop accepts a good only if some recipe still needs it.
- Ties between matching recipes are broken deterministically.

## 6. Recipes and value [R]

- **Value rule:** a good's value = the sum of its input values × the recipe multiplier.
- **Raw goods:** 4 common materials, plus 1 **gem** per player drawn from a pool of 8. Each player's gem veins yield that player's gem.
- **Diverse-gems rule:** a recipe that asks for N gems needs N *different* gems, so multi-gem goods need several players' input.
- **[D] Gem goods are worth more.** Anything containing a gem must be worth more than every gem-free good of the same depth. The content validator enforces this.
- **Size of the tree:** about 130 crafted goods, 2–5 inputs each, depth 1–11.
- **[D] No recipe levels in this version.** Every recipe has one fixed form. The original's levels are deferred (below).
- **[D]** GroundhogDay's tree is original groundhog-themed content tuned to these statistics.
- **Burrowpedia:** the in-game recipe browser, generated from the content data. Workshops choose their recipe from it ([GOODS.md](GOODS.md#finding-a-recipe)).

### Deferred: recipe levels and golden goods

An option for a later version, not planned work.

How the original did it [W, R]:
- Each crafted good had a level. Players raised it with skill points and with golden goods. Delivering a good gave a chance of a golden version of it or of its ingredients.
- Every level raised the price a little (the wiki shows this for one good). At levels 5, 15 and 30 the recipe itself changed. By level 30 the average multiplier had gone from 1.24 to 2.45; about a third of recipes needed fewer inputs, and a sixth needed more. Players could go back to any earlier form.
- `[OPEN]` Whether a level applied to one workshop or to all of a player's workshops. The sources don't say.

Why it may be worth adding: deep goods get cheaper as players invest in them. The original's dearest good fell from 2,256 raw goods at level 0 to 674 at level 30.

What it would need here:
- **A way to earn golden goods without chance,** because a day must play out the same every time (§2). They could come from every so many sales of a good, or from altars.
- **Levels that last.** Like money, they would carry over at dawn and be saved with the world.
- **Several forms per recipe** in the content schema.
- **A new balance pass.** Levels make goods cheaper, so the altars' wants would have to grow with them.

## 7. Goals and modifiers

- **Boss altars [W]:**
  - They start frozen and must be melted first.
  - Each asks for 4–7 specific goods, and gives guaranteed building unlocks as loot.
  - Difficulty is set by item depth, from depth 4 to 25.
  - Some need several contributing players (2 or 6 "heirs").
  - Delivering to every boss wins the world.
- **Shrines [W, newer version]:** small delivery requests that grant buffs instead of loot. For example, +40% value of food, or +3 stone harvested per rock across the world. Some buffs apply to one player, others to the whole world.
- **Minibosses [W, older version]:** small requests that gave money or totems as rewards. Superseded by shrines; not planned.
- **Totems [W]:** 1×1 placeable modifiers, each with escalating cost. They affect nearby nodes or goods, for example +1 harvest per adjacent node, +30% value of a material and its products, or a bigger tower radius. One kind suppresses nearby nodes, which is useful for path planning.

- **[D] Altars as built:**
  - Altars are placed when the world is made, in the frozen land between players (on the torus there are two such points per pair of neighbours). Which altars a world has depends on how many can play ([GOODS.md](GOODS.md#altars)).
  - An altar is melted once its centre tile is claimed, by any player's maypole. Frozen altars take nothing.
  - Groundhogs passing a melted altar leave any good it still wants, whoever they belong to. Progress is shared.
  - Deliveries follow the reconciled day: an altar shows each good on the hop the reconciled day delivers it, so with the layout as it stands it gets the same goods at the same moments every day.
  - **Altars reset daily.** An altar takes at most what it wants in a day and starts again from nothing each dawn.
  - **Finishing an altar gives its reward for the rest of that day.** On the hop an altar gets the last of everything it wants, its reward starts, and it lasts until the day ends, so finishing earlier gives more. It is earned again each day the altar is finished. Each altar's reward is set in content (`reward` on the altar):
    - `salePct`: every good sold at a burrow pays that much more, for every player. Rewards from several altars add up.
    - `restock`: every resource node gets that many more goods.
  - **Wanted deliveries pay a bonus.** Each good an altar takes pays its value plus a bonus (`altarBonusPct` in the content rules, 20% by default) to every player whose resources went into it, whether or not the altar is finished that day.
  - Some altars need goods with several players' gems (the original's "heirs").
  - **When every altar is finished in the same day, the world is complete.** It can still be visited but no longer changed, until a week passes with no visits and it is cleared (§2).
- **[D]** Shrines and totems are not built yet, and wait until after v1.0.

## 8. Multiplayer shape

- Up to 8 players share one world for 4 real days [P].
- Cooperation comes from three sources:
  - gems that only other players have;
  - shared credit for goods made together (§1);
  - shared goals: altars and world-wide shrines.
- **[D] Finding a world.** A world is private to people with its link unless its creator lists it in the lobby. Creating a world and playing in one need a Discord sign-in; watching doesn't, and neither does practice.
- **[D] Seats.**
  - A world's link only watches it, full or finished ones too. A button takes a seat.
  - A seat belongs to the player's Discord account, so it is theirs on any device, under their Discord name. An account has one seat in a world.
  - A player can leave their seat for good. Its land, buildings, money and gem stay, and go to whoever sits there next.
  - Anyone can take over a seat in the same way once its player hasn't opened the world for 3 days, since many worlds can't be finished without every player's gem.
- **[D] Seeing and talking to each other.**
  - Every burrow has its player's name over it, and the list of players shows each one's gem and who is here now. Selecting anything shows whose it is.
  - Players can point at a place on the map. Everybody looking at the world sees it for a few seconds, with an arrow for those looking elsewhere.
  - Players can chat, in messages of up to 200 characters. The world keeps the latest 60. Whoever only watches can't read or write them.
  - Messages and pings are limited together: up to six at once, then one every two seconds.
- **[D] Coming back, and the end.**
  - A player who was gone for half an hour or more is told what they earned, what the others built, and which altars have melted or get all they want since. Their browser remembers what they last saw, so another device tells it from when it was last used there.
  - A finished world shows its results: the day and real time it took, and for each player how many of the altars' goods had their share in them (§1), what they built and what they earned a day.
- Players hand goods across territory borders using cranes, and later fling pairs.

## 9. Open questions
- Freeform mode: design a prefix-free recipe tree (deferred; section 5).
- The exact queueing rule for walkers waiting behind each other.
- Level crossings between roads and rails.
- Retheme names for the remaining concepts (shrines, totems).

Settled: no recipe levels in this version (§6); days are independent; walkers never turn back and act only on arrival; maypoles for expansion; gems; altars; art direction (§10).

## 10. Art direction [D]

[ART.md](ART.md) lists every drawing, says how they reach the screen, and what those not in the game yet are waiting for.

- A colouring book in a 3D isometric view: friendly, simple, chunky shapes with a bold plum outline (`INK` in `apps/web/src/game/palette.ts`), filled with watercolour. When in doubt, leave a detail out.
- Frozen land is blank paper with faint pencil lines. Claimed land is painted in its player's green, with a bold line around it. Player colours are on kerchiefs, doors, flags, signs and maypoles. There are eight, which colour-blind players can tell apart too.
- Frozen resources have the shape they will have once thawed, drawn in one coloured pencil each: tan shrubs, grey rocks, blue puddles, green clover, violet veins. They are paler than anything on claimed land, but easy to tell apart even at the widest zoom, because players read them to decide where to expand. A frozen vein never hints at a gem: that depends on who claims it.
- Roads and rails are drawn from the ways that groundhogs and carts really take, so what looks joined is joined. A side road curves into the one it joins, and lanes side by side stay apart.
- Everything is drawn from code in `apps/web/src/game/art/`, and the interface shows the same drawings on scraps of paper. Every good, resource and building needs a drawing (`apps/web/test/art.test.ts`).
