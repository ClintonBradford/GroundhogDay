# Art: every sprite, and how it is drawn

The look is set out in [RULES §10](RULES.md#10-art-direction-d): a colouring book with bold plum outlines, filled with watercolour. This page lists every drawing there is, how drawings reach the screen, and what the waiting ones need before the game can use them.

**To see them all,** run `pnpm storybook` and open http://localhost:6006, or go to [`/storybook/` on dev](https://groundhog.dev.clintonbradford.com/storybook/) or on a pull request's preview. It has every drawing, and a model railway to paint roads and rails on, run by the real simulation. The toolbar sets the player's colour, day or night, and the size. The live site doesn't have it, so players never download it.

## What is drawn

| | In the game | Waiting for rules or content |
|---|---|---|
| **Groundhogs** | 12 looks, from the front and from behind: standing, hopping, carrying, lost, glad, asleep | The hauler, with two goods on a tray; the engine driver and the springer, who ride carts |
| **Carts** | | Tub (slow), engine (fast, with steam) and springer (hops over oncoming carts), in 8 headings, each with a shed to come out of |
| **Paths** | Dirt track and flagstone run, in every shape a route can take | Rails in the same shapes; level crossings with either road |
| **Buildings** | Burrow, groundhog hole, small and large workshop, maypole, two altars | Twin hole, hauler's hole, thrifty workshop, hand-off, fling pair, message post, shrine, four totems |
| **Goods** | The 15 of the starter set | The other 127 of the [goods tree](GOODS.md) |
| **Resources** | Shrub, rock, puddle, clover patch and gem vein, from full to picked bare, and frozen | Veins of the other four gems |
| **Player colours** | 4 | 4 more, for six and eight seats |

## Drawing in this style

- **Few shapes, chunky and rounded.** When in doubt, leave a detail out.
- **Ink:** plum (`INK`), 1.5 px round every shape at zoom 1, and 0.8 px more round the whole drawing, so its silhouette is always its boldest line.
- **Paint:** one colour per shape. The brush adds the shade at the lower right, the sliver of bare paper at the upper left and the grain of the paper.
- **Size:** a tile is 64×32 px at zoom 1. A groundhog is about 48 px tall. A good is about 24 px across, and never more than 30.
- **Player colours** go on cloth, doors, flags, signs and rims, never on goods or resources.
- **Frozen things** are the same drawings in one coloured pencil each (`frozenPencils`), so nothing has to be drawn twice.
- **Colours that must be told apart** are tested for the three kinds of colour blindness too: player colours and frozen resources.

## From drawing to screen

1. **Drawing.** Everything is code in `apps/web/src/game/art/`. A `Sprite` is a name, the box it needs, and a function that draws it.
2. **Painting.** `Pictures` (`sprites.ts`) paints a sprite when it is first needed and keeps it as a texture, at 2, 4 or 6 px per px to suit the zoom. Those that nobody has wanted for a minute are thrown away. Painting one takes about as long as a whole frame (12–17 ms), most of it on the graphics card, so after the first frame they take turns. What would be missing goes first, for up to 8 ms a frame. A picture that is there but too coarse is replaced one a frame, and one that a similar drawing can stand in for one every three frames. Two things keep them from being missed meanwhile:
   - **Painting ahead.** Whatever the world will want within a day, such as its buildings at night, is painted when the browser has nothing better to do. `comingUp` in `scene.ts` lists it.
   - **Stand-ins.** A sprite can name another that looks much like it (`like`), to be shown for a moment instead: a groundhog standing still for one that hops, or a cart on the straight for one in a bend.
3. **Placing.** `scene.ts` turns the world into a list of sprites and where they stand. Buildings, resources and goods in dishes are placed again when the world changes, groundhogs and carts in every frame. Whatever stands lower on the screen is drawn later.
4. **The ground** covers the whole screen in many coats of paint, so it works differently. `ground.ts` draws it as shapes in patches of about 12 tiles, and `map-tiles.ts` keeps them as pictures, like the tiles of a web map. A new road or claim repaints only the patches it touches.

The layers, from the page up: ground, shadows, marks (selection and hover), dusk on the ground, floors (workshop boards and altar boxes), everything standing, plans, dusk over everything, lit windows, the Zs of sleepers.

**Why code, not image files:**
- The whole collection is 39 kB to download, zipped. Saved as images it is 4.1 MB as WebP or 17.8 MB as PNG, for a single size and player colour.
- A groundhog can look 1,344 ways (looks, front or back, height in its hop, loaded or not, mood, player) and a cart 2,880. Only those that a world uses are ever painted.
- Drawings are sharp at every zoom, and the interface shows the same ones.
- The price is painting them: a WebP image would be ready in half a millisecond. Once a picture is there, both take equally long to show.

## Roads and rails

- **They are drawn from where groundhogs go, not from which tiles touch.** `routes.ts` follows the walking rule (RULES §3) from every hole and every loose end, and a tile gets the ways that really lead across it. What looks joined is joined, and lanes side by side stay apart.
- **Merging shows.** Each way is a strip with its own kerb. A side road sweeps round and lies on top of the road it joins; where two roads cross, both go straight over.
- **26 shapes for each path:** on its own, 4 loose ends, 2 straights, 4 bends, and the 15 ways to have two of those straights and bends together. Tiles with more ways than that are put together the same way.
- **Rails:** ties fan out round a bend and make way where one line joins another. The steel lies on top of everything, and a striped beam closes a line that ends.
- **Everyone keeps to the lane as it is drawn.** `alongLane` (`art/roads.ts`) gives a bend its shape, and also gives groundhogs and carts their way round it.

## What shows what

| In the picture | In the world |
|---|---|
| Fur, hat, spectacles | Which hole a groundhog comes from, so it looks the same every day. Kerchief: its player |
| Front or back, mirrored or not | `Walker.dir`. East and south face us |
| A good held overhead | `Walker.carry` |
| A hop | Progress through the current hop. Three drawings (standing, taking off, in the air), lifted in an arc, stretched on the way up, squashed on landing |
| One leaping over another | How close they are; the later one goes on top |
| A "?" and a paw to the chin | A dead end |
| Arms in the air | The world is complete (`completedAt`) |
| A cart turning | 8 headings along the lane; it jolts over the ties, and an engine puffs steam while it moves |
| Leaves, stones, drops or crystals left | The resource's `stock` |
| A vein's colour | Its owner's gem. A frozen vein gives nothing away |
| A workshop's sign and dishes | `recipe`, `slots` and `output` |
| An altar's boxes filled in | `delivered` |
| Lit windows, sleepers in doorways | Night |

## Getting the rest into the game

Least work first. The drawings are done and in Storybook; this is what is missing around them.

| Drawing | What it needs |
|---|---|
| Goods tree | In `art/goods.ts`, start `goods` out with those of `goods/tree.ts` too (15 kB more to download, zipped). `art.test.ts` fails until every good in the game has a drawing. The rest is in [Adopting it](GOODS.md#adopting-it) |
| Twin hole | Content only: a home with `walkers: 2`. The simulation can do it already, and `scene.ts` picks the drawing by that number |
| Six and eight seats | Nothing here: colours and lands are ready. `MAX_SEATS` and `layoutFor` need the bigger maps |
| Thrifty workshop | Content: a 2×2 workshop with the tiles `in, solid, in, out`, which is drawn right already. A rule: its product is worth ⅔ |
| Hauler | A second good in `Walker.carry`. Then `job: 'hauler'` for the groundhog, `'hauler'` for its hole, and the two goods side by side, as `laden` in `apps/web/stories/kit/pieces.ts` has them |
| Rails and carts | See below |
| Hand-off | A new kind of building. `handoffSprite` has the arm at any of 8 headings between the side it takes from and the side it gives to |
| Fling pair | A new kind of building. `flingSprite` is ready, loaded or thrown; in between, the good itself flies in an arc over its shadow |
| Message post | A new kind of building. `messagePostSprite` has a speech bubble while there is something unread |
| Shrine | A new kind of building. `easelSprite` shows what it wants and how much it has been given |
| Totems | A new kind of building. `crayonSprite` for more harvest, more worth, more reach, or hush |

A new kind of building goes into `BuildingDef.kind`, the simulation, and `place` and `previewBuilding` in `scene.ts`. The toolbar's icon comes from the preview.

**Rails**, in steps that each work by themselves:

1. **Two nets.** Today `walkable` (`packages/sim/src/step.ts`) lets anyone onto any path, so a groundhog would wander onto the line. Content must say which paths and homes are for carts; the drawings go by ids starting with `rail` until then (`isRail`, `rigOf`). With that, tubs run at the speed of flagstones.
2. **Passing.** Only springers may hop over oncoming carts; the others have to wait. Today everybody may (`maxStack`).
3. **Speed.** Carts that cross two tiles a hop need work in the engine ([GOODS.md](GOODS.md#longer-days-and-trains)). `roll` in `scene.ts` then has to follow a cart over both.
4. **Level crossings.** A tile that belongs to both nets, drawn with `crossingPieces`.

## Speed

Crowded late-game worlds with every road busy, in a 1500×900 window on a computer with Intel built-in graphics:

| World | Zoom | Frames a second | Slowest 5% of frames | Sprites | Graphics memory after a day |
|---|---|---|---|---|---|
| Four players | 1 | 60 | 20 ms | 380 | 155 MB |
| Four players | 0.35, the widest | 58 | 25 ms | 2,950 | 140 MB |
| Four players, high-density screen | 1 | 59 | 24 ms | 380 | 290 MB |
| Eight players | 1 | 60 | 19 ms | 380 | 215 MB |
| Eight players | 0.35 | 57 | 22 ms | 2,800 | 235 MB |

On battery and with other programs open, zoom 1 stays at 60, and the widest zoom drops to about 40. On a processor four times slower it is 20 at zoom 1, and 15–19 while panning.

What takes longer is painting. Also on battery, in the same worlds:

- **Opening one** takes about 3 seconds before anything moves, because everything in view is painted for the first frame: 190 pictures with four players. A new world needs 13 and opens at once.
- **After that** it runs at 50–60 frames a second while the rest is painted ahead, for 12–18 seconds with four players and about 40 with eight.
- **The first pan over crowded land** runs at 50–60, with 1 sprite in 20 shown as a stand-in for a moment.
- **Zooming in on a high-density screen** wants everything in view at a finer size. That takes two to three seconds, at about 50 frames a second.
- **A new piece of road** costs one longer frame: about 30 ms at zoom 1, and 40–50 ms at the widest zoom.

If that is ever too slow, in this order:

1. **Pack the pictures onto shared sheets.** At the widest zoom, some 3,000 sprites switch between 1,000 to 2,000 textures.
2. **Add a size of 1 px per px** for the widest zooms, at a quarter of the memory.
3. **Paint in a worker,** so that painting never takes time from a frame.

## Adding a drawing

1. Write it next to its kind in `art/`: goods in `art/goods/`, and so on. It stands on its origin.
2. Give its `Sprite` a name with everything in it that changes the picture, such as the player or the night. Pictures are kept by name, so two that share one would get mixed up.
3. Place it in `scene.ts`, and add it to a story in `apps/web/stories/`. If it moves or comes and goes, list it in `comingUp` too.
4. Look at it in Storybook, which follows along as you draw. A red frame means that its box is too small and cuts it off.
5. Run `pnpm test`. `apps/web/test/art.test.ts` fails if a good, a resource or a building has no drawing.

The tab's icon, `src/icon.png`, is `faceSprite` saved as a picture 99 px wide. Save it again if that changes.
