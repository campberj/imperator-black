# Unit builder calibration (stage B0, decisions 6.19 and 6.20)

**Adopted 2026-12-02 (RJ, decision 6.20):** the last row of the table below: lethality to the power 1.5 (normalised to 2d8, AP 0), weapon scale 2, melee scale 0.75. Custom troops now rank 0.80 and core troops 0.87. Troop Values rose by a median of 28%; the game sizes became 475 and 800 TV and Requisition TV ÷ 13 to match.

Run 2026-12-02. Do custom troops built within chapter 15's standard limits get Troop Values that rank them the way the simulator does?

**Method.** `tools/packs.py --variant` generated 60 standard-mode troops, each with its own random weapon. Every weapon is a different class and stays within that class's caps. Each troop has a random tier, attributes, Move, armour and Wounds within the limits. They were added to `content.json` ([variant](variants/builder-sample.json)) and run through the simulator's troop value duels ([report](builder-calibration-duels.md): 20,000 runs per measure, seed 1). `python3 tools/packs.py --calibrate` compares the two rankings.

## Result

| Troops | Profiles | Spearman (TV against duel score) |
|---|---|---|
| Generated custom troops | 60 | **0.67** |
| Core troops | 93 | 0.84 |
| All | 153 | 0.79 |

The target was 0.8. Custom troops miss it, and the misses have a pattern. Mean rank residuals are positive when a troop does better than its price:

| Group | Residual | Reading |
|---|---|---|
| Heavy weapons | +41 | Underpriced |
| Damage d10+d12, d8+d10, 2d10 | +55, +28, +31 | Underpriced |
| Short range over 24" | +25 | Underpriced |
| Damage 2d4 | −24 | Overpriced |
| Sidearms | −14 | Overpriced |
| Support weapons | −11 | Overpriced; partly the harness: a duel has one target, so Auto's extra targets never count |

The weapon formula prices a weapon by its expected wound row, which grows in a straight line. A duel is won by the shot that puts the other model Down, so heavy, armour-piercing weapons win more often than their linear price says. Core weapons sit in a narrow band where this barely shows; custom weapons spread across each class and expose it.

## What would fix it

Two changes, tested on both sets:
- **Steeper curve:** price lethality to the power p, normalised so a 2d8 AP 0 weapon keeps its price.
- **More weight on weapons:** raise `weapon_formula.scale`.

| Change | Generated | Core | Core TVs |
|---|---|---|---|
| None (today) | 0.67 | 0.84 | — |
| p 1.5 | 0.73 | 0.85 | unchanged (median) |
| p 1.5, scale 1.5 | 0.77 | 0.86 | +12% |
| p 1.5, scale 2, melee scale 0.75 | 0.80 | 0.87 | +28% |

Reaching 0.8 means weapons carry more of every troop's value. That improves core ranking too, but raises core Troop Values by about a quarter: the game sizes (350, 600), the troop value tables and the campaign's Requisition all move with it. **RJ chose it (decision 6.20).**
