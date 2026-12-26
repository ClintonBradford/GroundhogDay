# Goods tree

The goods of every world started since the tree was added: 4 common materials, 8 gems and 130 crafted goods, in chains of up to 11 steps. The names, recipes and text are original. The size, values and difficulty follow the archived original (see the [recipedia analysis](research/recipedia-analysis.md)).

- **Where it is:** `packages/content/src/tree.ts` exports `treeContent`: the tree, altars that want goods from it, and the buildings, roads and rules of the festival set. Worlds started earlier keep the content they began with.
- **Changing it:** worlds run on it, so it is frozen like every released set. Tune it by adding another set (`apps/web/convex/game.ts`). New worlds run on `goalsContent`, which has the same goods and other [altars](#altars).
- **Checks:** `packages/content/test/tree.test.ts` holds the main promises below, so a new set that breaks one fails the tests. `packages/sim/test/tree.test.ts` crafts each of the 130 recipes in the real simulation.

## Compared with the original

The original's figures are in brackets, for recipe level 0.

| Depth | Goods | Median value | Median raw goods | Median kinds of workshop |
|---|---|---|---|---|
| 1 | 15 (15) | 45 (57) | 3 (3) | 1 (1) |
| 2 | 25 (25) | 183 (239) | 6 (8) | 3 (3) |
| 3 | 30 (28) | 676 (598) | 14 (20) | 5 (5) |
| 4 | 17 (18) | 1,456 (1,465) | 24 (40) | 9 (8) |
| 5 | 12 (14) | 3,170 (3,344) | 46 (98) | 14 (13) |
| 6 | 11 (10) | 4,974 (4,171) | 69 (99) | 18 (17) |
| 7 | 8 (7) | 6,185 (2,820) | 87 (270) | 23 (31) |
| 8 | 5 (5) | 8,909 (10,003) | 109 (342) | 29 (37) |
| 9 | 3 (5) | 11,485 (10,199) | 185 (542) | 40 (45) |
| 10 | 2 (2) | 17,216 (21,156) | 193 (981) | 39 (65) |
| 11 | 2 (2) | 23,277 (17,790) | 342 (1,659) | 53 (82) |

What differs, on purpose:

- **Raw cost stays within one day's harvest.** Nothing carries over at dawn, and a four-seat map grows about 330 raw goods a day, so the original's deep goods could never be made here. Its players brought those costs down with recipe levels, which are set aside for a later version (RULES §6). Ours start close to the original's, then rise more slowly: deep goods are long chains with small side ingredients, not wide pyramids.
- **Going deeper keeps paying.** Value per raw good climbs from 19 at depth 1 to 67 at depth 5, and holds there or a little above. The original's falls away after depth 5.
- **Your own gem is useful alone.** 21 of the 55 gem goods need no other player's gem. Every gem good in the original needs at least two players.
- **Fewer recipes lose money.** 9 sell for less than their parts, against 27, and none loses more than a quarter. They still pay for a team, because every contributor earns the full value (RULES §1).

What makes a recipe hard is how many *different* goods it needs. On a loop that carries several, a surplus of one ends up in every groundhog's paws and jams it. Recipes average under two different inputs at depth 1 and about three from depth 5.

One recipe matches an original one: Rainbow. Five different gems fill all five slots, so there is only one way to ask for them.

## Names

Goods are things and occasions: something a groundhog could carry, wear, eat or celebrate. Buildings and places are left to the build menu, so nobody sees a greenhouse in a recipe and goes looking for one to place. Fittings small enough to carry, such as Roof Tile and Window Box, are fine.

No good shares a word with a building or path, or with a planned piece such as a station, a cart or a message post. A test checks this; whether a name merely *sounds* like a building is a judgement.

## Production lines

| Line | Some steps on the way | Ends in |
|---|---|---|
| Bed | Hay, Yarn, Patchwork Quilt, Snug Bed, Four-Poster Bed | Perfect Nap |
| Kitchen | Batter, Pot of Tea, Hotpot, Snack Wheel | Winter Feast |
| Garden | Seedling, Window Box, Pressed Flowers, Terrarium | Blue Ribbon |
| Play | Wind Chimes, Music Box, Sleigh, Rocking Horse | Snow Day |
| Clocks | Clockwork, Fire Alarm, Alarm Clock, Perpetual Calendar | Time Loop |
| Forecast | Barometer, Rain Gauge, Cloud Atlas, Storm Glass, Official Forecast | Early Spring |
| Snow | Icicle, Snowball Fight, Ice Swan, Six More Weeks, Northern Lights | May Day |
| Stage | Scarf, Curtain, Backdrop, Puppet Show, Opening Night | Grand Finale |
| Dance | Mosaic, Glitter Ball, Glad Rags, Dance Troupe, the two Dancers | May Day |

The two longest stories are the two outcomes of Groundhog Day. No shadow leads to Early Spring; a shadow leads to Six More Weeks.

## A top good for every size of group

| Good | Depth | Gems | Smallest world | Value | Raw goods | Harvest used |
|---|---|---|---|---|---|---|
| Winter Feast | 5 | none | practice | 2,948 | 70 | 50% of the dew |
| Blue Ribbon | 6 | 1 | practice | 5,066 | 82 | 54% of the pebbles |
| Perfect Nap | 8 | 1 | practice | 9,396 | 109 | 61% of the clover |
| Snow Day | 6 | 2 | 4 seats | 5,057 | 95 | 39% of the twigs |
| Time Loop | 9 | 3 | 4 seats | 10,948 | 193 | 76% of the twigs |
| Early Spring | 11 | 4 | 4 seats | 19,729 | 226 | 77% of the twigs |
| Grand Finale | 8 | 5 | 6 seats | 10,331 | 157 | 50% of the twigs |
| Northern Lights | 10 | 5 | 6 seats | 17,296 | 198 | 55% of the dew |
| May Day | 11 | 8 | 8 seats | 26,824 | 458 | 84% of the twigs |

"Harvest used" is the material each good uses most of, as a share of what the whole map grows in a day. Northern Lights also feeds May Day; the rest are end goods.

## Longer days, trains and bigger worlds

**Recommendation: keep the 148-hop day, and offer six- and eight-seat worlds for the late game. The tree needs neither longer days nor trains, but trains are the better of the two if deep goods prove too tight.**

### Longer days and trains

In the engine, a craft takes about one full trip round the road that feeds it, and adding groundhogs rarely shortens that. An 11-step chain on 20-tile loops finished at hop 207, long after dusk. So time limits how deep a layout can go. The harvest is a separate limit that neither longer days nor trains raise, because nodes restock only at dawn.

| | 148 hops (now) | 222 hops | 296 hops | 148 hops, all rail |
|---|---|---|---|---|
| Goods that fit in a day on 14-tile loops | 127 | 130 | 130 | 130 |
| Goods that fit in a day on 20-tile loops | 110 | 128 | 130 | 130 |
| Longest average loop for Early Spring | 12.5 tiles | 19 | 25.5 | 25.5 |
| Longest average loop for May Day | 11 tiles | 19 | 25.5 | 25.5 |
| Workshops to make May Day once a day | 81 | 71 | 67 | 67 |
| Harvest per real hour | 100% | 69% | 53% | 100% |

- **Longer days cost income.** A 296-hop day gives the same relief as rail, but nodes restock about half as often in real time.
- **Trains fit the original better.** Its day was 148 hops too, and its tracks and stations were boss rewards that could then be used from the start of a game.
- **Trains are in the game** (RULES §3) and cross two tiles a hop, as the table assumes. Fast ones cross four. They can't harvest, though, so groundhogs must still fetch raw goods and hand them over by crane, and the all-rail column is a best case. Rail on only the long hauls between burrows helps less: May Day's loops could average 12.5 tiles instead of 11.
- **A good layout helps nearly as much, today.** With the workshops just as far apart, one road running past all of them in turn finished the same 11 steps by hop 124 instead of 207.

These figures are modelled: loop times measured in the engine, then each chain scheduled with one groundhog per input and neighbours' gems on 54-tile loops. The deepest layouts built and run so far make a Rain Gauge or Glad Rags ([Winnable](#winnable-and-how-we-know)), so treat the rest as estimates.

### Six and eight seats

| Seats | Map | Raw goods a day | What it adds |
|---|---|---|---|
| 4 | 52×52 | 330 | Goods with up to four gems, ending in Early Spring |
| 6 | 78×52 | 490 | Five-gem goods: Rainbow, Fireworks, Grand Finale, Northern Lights |
| 8 | 104×52 | 653 | The Winter and Spring Dancers, and May Day |

- **Six seats leave one to spare.** Five-gem goods need any five different gems, so one player can be away.
- **Eight seats need everyone.** A recipe has five slots, so "any gem" can never call for more than five players. The dancers get past that by naming their gems: four winter ones and four spring ones. Two teams of four each build a troupe, and May Day brings them together.
- **The challenge is coordination, not saving up.** Making May Day once a day takes about 81 workshops and 236 groundhogs, or 10 and 30 a player. That is slightly less each than Early Spring asks of four players.
- **There must be exactly eight gems**, so that an eight-seat world always has one of each.
- **If needing all eight proves too strict,** the alternative is "any winter gem" and "any spring gem" inputs, which would leave seats to spare. That needs a small schema and engine change.

## In the game

### Altars

A practice world has one altar and every other world two. A world is complete once all its altars are finished in the same day.

| Players | Altars | They want | Most used, of a day's harvest |
|---|---|---|---|
| 1 | Frost | 4 Mortar, 3 Twig Brick, 2 Hotpot | 50% of the dew |
| 2, 3 | Frost, Twins | the same, and 3 Trinket, 2 Lantern | 48% of the dew |
| 4, 5 | Jewel, Thaw | 3 Twinkle, 2 Marbles, 1 Mosaic, and 1 Rain Gauge | 38% of the gems |
| 6, 7 | Jewel, Aurora | the same three, and 1 Rain Gauge, 1 Fireworks | 32% of the gems |
| 8 | Winter, Spring | 1 Glad Rags each, and one of each gem: the winter four at one, the spring four at the other | 25% of the gems |

- **They are in a set of their own,** `goalsContent` in `packages/content/src/goals.ts`: the tree with other altars. Worlds started on `treeContent` keep the altars they began with.
- **Eight players are two teams of four.** Each team has an altar between its burrows and needs all four of its gems, so everybody is needed.
- **The Jewel and Winter Altars give every resource 2 more goods** for the rest of the day, so finishing one of them first makes the other altar easier.
- **Every map can do it.** It grows at least 5% more of each raw good than its altars want ([RULES §4](RULES.md#4-map-and-territory)).
- **Four, six and eight are the sizes to aim for.** With five or seven players the altars can do without one player's gem.

#### Winnable, and how we know

`packages/layouts/wins` has a layout for 1, 2, 4 and 8 seats that finishes every altar in one day, on a map a new world can have. `apps/web/test/wins.test.ts` builds each with the commands players send and runs its day, so a change that makes one impossible fails the tests. `pnpm layout <file>` reports on any layout: what it makes, what each workshop lacks, what it costs and when it finishes.

| Seats | Finished by hop, of 148 | The team pays | The most one player pays | Each earns a day |
|---|---|---|---|---|
| 1 | 132 | 2,108,000 | 2,108,000 | 2,700 |
| 2 | 113 | 2,579,000 | 1,588,000 | 5,700 |
| 4 | 82 | 3,017,000 | 2,156,000 | 6,000 to 6,900 |
| 8 | 114 | 3,917,000 | 1,264,000 | 4,400 to 4,700 |

- **A search built them, not people.** All of them run fast trains past the workshops, with groundhogs bringing raw goods to cranes beside the rails. They show that a win exists, not that it is easy to find.
- **Three and five to seven seats have no layout of their own.** Three seats want what two do. For six and seven, Rain Gauge is made for the Thaw Altar, but nobody has yet made it and Fireworks in the same day.
- **The deepest goods are not proven.** The Thaw, Aurora and Eight Altars of `treeContent` want Early Spring, Northern Lights and May Day. The search came one part short of Early Spring with every raw good handed to it on time. A Weather Balloon, about a third of the size, could be made that way, but no whole layout for it was found. Those goods are still in the tree, to make and sell.

#### Money

Prices are as they were. The most that the search could earn in a solo world by selling, for what was spent:

| Spent | 20,000 | 50,000 | 120,000 | 294,000 | 777,000 |
|---|---|---|---|---|---|
| Earned a day | 530 | 980 | 1,540 | 2,260 | 2,370 |

At 36 days an hour, money kept in use reaches the 2.1 million of the solo win in about 27 hours. Most of that comes after the first evening, while the world runs by itself, and demolishing refunds everything, so what was spent on earning goes towards the win. That suits a world meant to last several real days. A better road than the search found would be faster.

### Finding a recipe

The Burrowpedia lists every good by how many steps it takes, and finds goods by name or by what goes into them. Each good has a page: its parts, what it takes from scratch, what it goes into, and which altar wants it. Goods that need gems nobody in the world digs up are greyed out, and their page says why.

A workshop opens the same book to choose its recipe, showing only what it has room for and what the world's gems can make.

## The full tree

Values and raw costs are worked out from `tree.ts`, which is the source if the two ever differ. "Gems" is how many different gems, and so how many players, a good needs.

### Depth 1

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Hay | Clover | 1.50 | 15 | 1 |  |
| Kindling | 2 Twig | 1.60 | 48 | 2 |  |
| Twine | Twig, Dew | 1.70 | 34 | 2 |  |
| Maple Syrup | Twig, 2 Dew | 1.80 | 45 | 3 |  |
| Mulch | Twig, Clover | 1.50 | 37 | 2 |  |
| Clover Tea | Dew, Clover | 1.50 | 22 | 2 |  |
| Batter | 2 Clover, Dew | 1.70 | 42 | 3 |  |
| Icicle | 3 Dew | 1.70 | 25 | 3 |  |
| Clay | Pebble, 2 Dew | 1.60 | 44 | 3 |  |
| Mortar | 2 Pebble, Dew | 1.50 | 61 | 3 |  |
| Cobble | 3 Pebble | 1.50 | 81 | 3 |  |
| Twinkle | any gem, Dew | 2.70 | 121 | 2 | 1 |
| Trinket | 2 different gems, Twig | 2.00 | 190 | 3 | 2 |
| Marbles | 3 different gems, Pebble | 2.70 | 372 | 4 | 3 |
| Rainbow | 5 different gems | 3.50 | 700 | 5 | 5 |

### Depth 2

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Twig Brick | Mortar, Pebble, Twig | 1.70 | 159 | 5 |  |
| Roof Tile | 2 Clay, Kindling | 1.70 | 231 | 8 |  |
| Skipping Stones | 2 Cobble | 1.50 | 243 | 6 |  |
| Cogwheel | Cobble, Kindling | 1.70 | 219 | 5 |  |
| Charcoal | Kindling, 2 Hay | 2.00 | 156 | 4 |  |
| Basket | 3 Twine | 1.80 | 183 | 6 |  |
| Yarn | 2 Hay, Twine | 1.90 | 121 | 4 |  |
| Picture Frame | 2 Kindling, Twine | 1.80 | 234 | 6 |  |
| Paper | 2 Mulch, Dew | 1.90 | 150 | 5 |  |
| Paint | Clay, 2 Clover | 1.90 | 121 | 5 |  |
| Pancakes | 2 Batter, Maple Syrup | 1.80 | 232 | 9 |  |
| Dumplings | 2 Batter, Clover Tea | 1.80 | 190 | 8 |  |
| Granola | 2 Hay, Maple Syrup | 1.90 | 142 | 5 |  |
| Pot of Tea | Clay, 2 Clover Tea | 1.90 | 167 | 7 |  |
| Snow Cone | Icicle, Maple Syrup | 1.90 | 133 | 6 |  |
| Snowball | Icicle, Dew | 2.00 | 60 | 4 |  |
| Seedling | 2 Mulch, Clover | 1.90 | 159 | 5 |  |
| Flower Pot | 2 Clay, Mulch | 1.70 | 212 | 8 |  |
| Bedroll | 2 Hay, Twig | 1.90 | 85 | 3 |  |
| Ocarina | 2 Clay, Twig | 1.80 | 185 | 7 |  |
| Torch | Kindling, Twine, Hay | 1.80 | 174 | 5 |  |
| Lens | Twinkle, Cobble, Dew | 2.20 | 455 | 6 | 1 |
| Wind Chimes | 2 Twinkle, Twine | 1.80 | 496 | 6 | 1 |
| Fairy Lights | 2 Trinket, Twine | 1.60 | 662 | 8 | 2 |
| Mosaic | 4 different gems, Mortar | 2.70 | 596 | 7 | 4 |

### Depth 3

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Bed Warmer | 2 Twig Brick, Charcoal | 1.40 | 663 | 14 |  |
| Crocus | 2 Skipping Stones, 2 Mulch | 1.30 | 728 | 16 |  |
| Garden Human | 3 Clay, 2 Paint | 1.50 | 561 | 19 |  |
| Barbecue | 2 Charcoal, 2 Kindling | 1.40 | 571 | 12 |  |
| Snowhog | 2 Snowball, Twig, Pebble | 1.80 | 275 | 10 |  |
| Mattress | 3 Bedroll, Yarn | 1.50 | 564 | 13 |  |
| Clockwork | 2 Cogwheel, Twine | 1.50 | 708 | 12 |  |
| Bell | 2 Cobble, Charcoal | 1.50 | 477 | 10 |  |
| Drum | Basket, 2 Paper | 1.50 | 724 | 16 |  |
| Scarf | 3 Yarn | 1.60 | 580 | 12 |  |
| Mittens | 2 Yarn | 1.70 | 411 | 8 |  |
| Pillow | Yarn, 2 Hay | 1.90 | 286 | 6 |  |
| Bunting | 2 Paint, 2 Twine | 1.50 | 465 | 14 |  |
| Ink | Charcoal, 2 Clover Tea | 1.60 | 320 | 8 |  |
| Kite | 2 Paper, 2 Twine | 1.50 | 552 | 14 |  |
| Festival Mask | 2 Paper, Paint | 1.50 | 631 | 15 |  |
| Picnic Basket | Basket, Pancakes, Pot of Tea | 1.40 | 814 | 22 |  |
| Hotpot | 2 Dumplings, Pot of Tea | 1.40 | 765 | 23 |  |
| Strong Coffee | Charcoal, Maple Syrup, 2 Dew | 1.70 | 358 | 9 |  |
| Window Box | Flower Pot, 2 Seedling | 1.45 | 768 | 18 |  |
| Sled | Basket, 2 Kindling | 1.60 | 446 | 10 |  |
| Night Light | 2 Twig Brick, Torch | 1.40 | 688 | 15 |  |
| Lantern | Torch, 2 Trinket | 1.75 | 969 | 11 | 2 |
| Compass | Cogwheel, 2 Twinkle | 2.10 | 968 | 9 | 1 |
| Snow Globe | Lens, Snowball, Kindling | 1.70 | 957 | 12 | 1 |
| Telescope | 2 Lens, Paper | 1.35 | 1,431 | 17 | 1 |
| Kaleidoscope | Marbles, Lens, Paper | 1.45 | 1,416 | 15 | 3 |
| Star Map | Fairy Lights, 2 Paper | 1.45 | 1,394 | 18 | 2 |
| Glitter Ball | 2 Mosaic, Twine | 1.40 | 1,716 | 16 | 4 |
| Fireworks | Rainbow, 2 Charcoal, Paper | 1.50 | 1,743 | 18 | 5 |

### Depth 4

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Almanac | 3 Paper, Ink | 1.40 | 1,078 | 23 |  |
| Smoke Signal | Bed Warmer, 2 Twig Brick | 1.35 | 1,324 | 24 |  |
| Tuba | Bell, 2 Ocarina | 1.40 | 1,185 | 24 |  |
| Top Hat | 3 Yarn, Ink | 1.50 | 1,024 | 20 |  |
| Patchwork Quilt | 2 Mittens, Paint, 2 Hay | 1.40 | 1,362 | 23 |  |
| Curtain | Scarf, Paint, 2 Twine | 1.50 | 1,153 | 21 |  |
| Snack Wheel | 2 Cogwheel, Bunting, Granola, Snow Cone | 1.25 | 1,472 | 35 |  |
| Pressed Flowers | Window Box, 2 Picture Frame | 1.20 | 1,483 | 30 |  |
| Snowball Fight | Snowhog, Snowball, Skipping Stones, 2 Torch | 1.45 | 1,342 | 30 |  |
| Breakfast in Bed | Strong Coffee, Pancakes, Pillow | 1.50 | 1,314 | 24 |  |
| Sleigh | Sled, Bell, 2 Yarn | 1.25 | 1,456 | 28 |  |
| Music Box | Wind Chimes, Clockwork | 1.50 | 1,806 | 18 | 1 |
| Weather Vane | Compass, Kite | 1.25 | 1,900 | 23 | 1 |
| Barometer | Compass, Lens, 2 Dew | 1.35 | 1,934 | 17 | 1 |
| Chandelier | Lantern, 2 Wind Chimes | 1.10 | 2,157 | 23 | 2 |
| Orrery | Marbles, Clockwork, Star Map | 1.00 | 2,474 | 34 | 3 |
| Shadow Lantern | Lantern, Kaleidoscope | 1.10 | 2,623 | 26 | 3 |

### Depth 5

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Snug Bed | Patchwork Quilt, Mattress, Pillow | 1.20 | 2,654 | 42 |  |
| Fire Alarm | Smoke Signal, Bell, 2 Twine | 1.30 | 2,429 | 38 |  |
| Backdrop | Curtain, 2 Picture Frame, Night Light | 1.15 | 2,655 | 48 |  |
| Winter Feast | Snack Wheel, Hotpot, Barbecue | 1.05 | 2,948 | 70 |  |
| Ice Skates | Snowball Fight, Night Light, 3 Dew | 1.25 | 2,556 | 48 |  |
| Cuckoo Clock | Music Box, Clockwork, Roof Tile | 1.20 | 3,294 | 38 | 1 |
| Rain Gauge | Barometer, Weather Vane, Roof Tile | 1.00 | 4,065 | 48 | 1 |
| Spotlight | Shadow Lantern, 2 Lens, Cogwheel | 1.10 | 4,127 | 43 | 3 |
| Terrarium | Pressed Flowers, 2 Lens, Seedling | 1.30 | 3,317 | 47 | 1 |
| Rocking Horse | Music Box, Sleigh, Bunting, Cogwheel | 1.05 | 4,143 | 65 | 1 |
| Glad Rags | Top Hat, Glitter Ball, Mittens | 1.15 | 3,623 | 44 | 4 |
| Lullaby | Music Box, 2 Ocarina | 1.40 | 3,046 | 32 | 1 |

### Depth 6

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Four-Poster Bed | Snug Bed, 4 Twig | 1.40 | 3,799 | 46 |  |
| Alarm Clock | Fire Alarm, Clockwork, 2 Twine | 1.25 | 4,006 | 54 |  |
| Music Stand | Backdrop, Roof Tile, Skipping Stones | 1.25 | 3,911 | 62 |  |
| Cloud Atlas | Rain Gauge, Telescope, Skipping Stones | 0.90 | 5,165 | 71 | 1 |
| Ice Swan | Ice Skates, Chandelier, Icicle | 1.05 | 4,974 | 74 | 2 |
| Rude Awakening | Cuckoo Clock, Bell, Snowball | 1.25 | 4,788 | 52 | 1 |
| Spare Shadow | Spotlight, Top Hat, Charcoal | 1.00 | 5,307 | 67 | 3 |
| Puppet Show | Backdrop, Lantern, Festival Mask, 2 Twine | 1.10 | 4,755 | 78 | 2 |
| Dance Troupe | Glad Rags, Festival Mask, Bell | 1.10 | 5,204 | 69 | 4 |
| Blue Ribbon | Terrarium, Crocus, Garden Human | 1.10 | 5,066 | 82 | 1 |
| Snow Day | Rocking Horse, Picnic Basket, Fairy Lights | 0.90 | 5,057 | 95 | 2 |

### Depth 7

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Hibernation Kit | Four-Poster Bed, Bed Warmer, 2 Twig Brick | 1.20 | 5,736 | 70 |  |
| Marching Band | Music Stand, Tuba, Drum | 0.95 | 5,529 | 102 |  |
| Weather Balloon | Cloud Atlas, Basket, 2 Yarn | 1.15 | 6,428 | 85 | 1 |
| Snow Blower | Ice Swan, 2 Cogwheel, Charcoal | 1.10 | 6,124 | 88 | 2 |
| Perpetual Calendar | Alarm Clock, Orrery, Paint | 0.95 | 6,270 | 93 | 3 |
| Winter Dancers | Quartz, Mica, Moonstone, Lapis, Dance Troupe | 1.15 | 6,185 | 73 | 4 |
| Spring Dancers | Garnet, Jasper, Sunstone, Peridot, Dance Troupe | 1.15 | 6,185 | 73 | 4 |
| Opening Night | Puppet Show, Spotlight | 0.90 | 7,993 | 121 | 3 |

### Depth 8

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Perfect Nap | Hibernation Kit, Lullaby, Pot of Tea | 1.05 | 9,396 | 109 | 1 |
| Storm Glass | Weather Balloon, Clockwork, Lens, Charcoal | 1.15 | 8,909 | 107 | 1 |
| Blizzard in a Box | Snow Blower, Snow Globe, Basket | 1.20 | 8,716 | 106 | 2 |
| Déjà Vu | Perpetual Calendar, 2 Breakfast in Bed | 1.00 | 8,898 | 141 | 3 |
| Grand Finale | Opening Night, 2 Fireworks | 0.90 | 10,331 | 157 | 5 |

### Depth 9

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Official Forecast | Storm Glass, Almanac | 1.15 | 11,485 | 130 | 1 |
| Six More Weeks | Blizzard in a Box, Spare Shadow, Scarf | 0.85 | 12,412 | 185 | 3 |
| Time Loop | Déjà Vu, Rude Awakening | 0.80 | 10,948 | 193 | 3 |

### Depth 10

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Grand Proclamation | Official Forecast, Glad Rags, Ink, Paper | 1.10 | 17,135 | 187 | 4 |
| Northern Lights | Six More Weeks, 2 Rainbow, Icicle | 1.25 | 17,296 | 198 | 5 |

### Depth 11

| Good | Made from | × | Value | Raw goods | Gems |
|---|---|---|---|---|---|
| Early Spring | Grand Proclamation, Window Box, Crocus, Seedling | 1.05 | 19,729 | 226 | 4 |
| May Day | Winter Dancers, Spring Dancers, Marching Band, Northern Lights, Barbecue | 0.75 | 26,824 | 458 | 8 |
