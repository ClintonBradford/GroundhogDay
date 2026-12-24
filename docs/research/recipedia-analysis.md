# Recipedia analysis

Source: `inspiration/recipedia/recipedia-compressed.js`, an archived copy of the fan recipedia. It holds the most recent content version we have.
To reproduce: `python -I tools/research/extract.py <archive> recipes.json`, then run `stats.py` and `stats2.py` on the output. The scripts parse the data without executing the archived JS.

This report records shape and balance only. GroundhogDay's recipe tree is original content tuned to these numbers (see PLAN.md).

## Goods
- 145 goods in total: 14 raw and 131 crafted.
- **Raw goods:** 4 common materials (wood 15, stone 18, water 5, food 10) and 9 gem types worth 40–60 each.
- **"Any gem" wildcard:** a recipe can ask for a generic crystal. Per the wiki, a recipe that needs N gems needs N *different* gem types, and each player harvests only one gem type. This forces players to trade.
- 16 goods are end products that no recipe uses. The most-used intermediates appear in 7–10 recipes each.

## Recipes
- **Inputs per recipe:** 1 input in 2 recipes, 2 in 45, 3 in 25, 4 in 26, 5 in 33. Recipes never ask for more than 5 inputs.
- **Value rule:** a crafted good's value = the sum of its input values × the recipe multiplier. This holds exactly for all 131 recipes.
- **Depth** (longest chain from raw goods): runs from 1 to 11. The number of recipes falls off with depth: 15, 25, 28, 18, 14, 10, 7, 5, 5, 2, 2.

| Depth | Median value | Median raw units needed |
|---|---|---|
| 1 | 57 | 3 |
| 2 | 239 | 8 |
| 3 | 598 | 20 |
| 4 | 1,465 | 40 |
| 5 | 3,344 | 98 |
| 7 | 2,820 | 270 |
| 9 | 10,199 | 542 |
| 11 | 17,790 | 1,659 |

Value per raw unit peaks around depths 3–5. The deepest goods are worth having for goals, not for profit.

## Recipe levels
Every recipe has 4 variants, keyed by level 0, 5, 15 and 30.
- **Multipliers rise with level:** the average is 1.24 at level 0, then 1.53, 1.94 and 2.45 at level 30.
- **Input counts change along a few patterns:**
  - 5→4→3→2, which gets simpler (24 recipes);
  - constant (61 recipes);
  - 2→3→4→5, which gets deeper but pays more (18 recipes).
- **What "level" counts:** an upgrade level for each crafted good, raised with skill points and golden goods (wiki, "Leap Day Updates", July to September 2013). The archive shows only level 0 as active. Levels are an option for a later version (RULES §6).

## Takeaways for the design
- Value is easy to model: sum the inputs and multiply. One multiplier per recipe variant is enough.
- Small factories accept up to 3 inputs. The miser factory blanks the third slot, which implies 3 slots on a small factory. Larger factories presumably accept up to 5 `[OPEN]`.
- A tree of about 100–150 goods, with 4 common materials and a set of player-specific "special" materials, reproduces both the trading pressure and the long tail of goals.
