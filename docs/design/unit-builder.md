# Unit builder

**Status:** Proposed (decision 6.19, expanding 6.12). Written 2026-12-02 from RJ's answers. Stage B0 done (2026-12-02): chapter 15 *Building troops, kit and factions*, `content/building.yaml`, `tools/packs.py`, the sample pack [`docs/packs/void_corsairs.yaml`](../packs/void_corsairs.yaml) and the [calibration](../analysis/builder-calibration.md). App tasks 28–31 are B1–B4.

Players stat up their own models: troops, the kit they carry, fireteams, whole factions. The builder prices each troop by chapter 15, checks it against the rules, and prints its cards and a force roster. Anyone can use it from a link, with nothing to install, so a friend can build a force for a two-player game (chapter 16).

## RJ's calls (2026-12-02)

| Question | Answer |
|---|---|
| Who can reach it | A **public web page**: a static site on GitHub Pages (the repo is public). No server, no accounts. |
| What players can make | **Custom troops**, **custom kit** (weapons, armour, gear), **fireteams and forces**, **custom factions**. |
| How strict | **Two modes.** *Standard* enforces chapter 15's limits. *Open* allows anything the engine can resolve, priced the same way and marked **Open** on every card and roster. |
| Timing | No rush: build the whole tool in order, no shortcut first slice. |
| Weapon limits (standard mode) | **Weapon classes** with caps: sidearm, carbine, rifle, support, heavy, launcher, and melee. |
| Gear | **Renamed copies** of core items, plus an **initial list** of new generic gear: grapple line, camouflage cloak, stim injector, command uplink, motion scanner (proposed, unplayed). |
| Order | Claude's call: the builder (app tasks 28–31) goes before the campaign engine and screens (26–27). |

## 1. What a player makes: a pack

A **pack** is one faction's worth of custom content, saved as one file (`<name>.ibpack.json`).

- **Header:** name, author, pack version, the content version it was built against, and its mode (standard or open).
- **Faction:** name, side (player, enemy or either), a short description.
- **Kit:** ranged and melee weapons, armour, gear.
- **Troops:** profiles, with their weapon, armour and gear options.
- **Fireteams:** built to the core fireteam types in `rosters.yaml` (line, assault, support).
- **Forces:** saved force lists for a game size.

A pack uses the **same schema as `content/*.yaml`**: a pack troop looks like a troop in `troops.yaml`, a pack weapon like one in `weapons.yaml`. Two things follow:

- **One validator and one pricer** serve both core content and packs.
- **A pack can become core content** by copying it into `content/`. That is how RJ's own new factions can be drafted in the builder.

A pack's ids are namespaced (`<pack>/<id>`). A pack may use any core kit by its plain id.

**Content changes.** Core numbers move (the 7+ hit target did). Every pack records the content version it was priced against. When the content is newer, the builder re-prices the pack and shows what changed before saving.

## 2. Rules first: additions to chapter 15

"Rules before software": the builder automates a paper procedure, so the paper procedure must exist first. Chapter 15 already has the troop limits (*Building a troop*) and prices for attributes, weapons (by formula), armour, listed gear, grenades and skills. It lacks the following.

1. **Building a weapon.** Choose damage (2d4 to 2d12, or a half step, decision 6.14), short range, AP, keywords from the keyword list, Auto N and Explosion (X). The existing weapon formula prices it. *Standard* mode adds weapon classes (sidearm, carbine, rifle, support, heavy, launcher, melee), each with caps on damage, AP and keywords, so a built weapon stays within reach of the core list.
   - An audit first: every keyword a built weapon may carry needs a price in the formula (`weapon_formula.keyword_factors`). A keyword without one can't go on custom kit until it is priced.
2. **Building armour.** An armour value of 0 to 3 plus keywords from the list, priced by the survival multiplier as core armour is.
3. **Building gear.** Gear has its own rule text per item, so no formula can price a new item. Version 1: a **renamed copy** of a core item (same rules, same cost: a Separatist "hacking rig" can be a "slicer kit"). A menu of priced effects can come later if packs need it.
4. **Custom factions.** A faction's own kit is only for its own troops (chapter 15, *Building a troop*, rule 6). It needs at least one fireteam built to a core type.
   - Playing a custom faction as a **solo enemy** needs more: a behaviour card for each element, and contact tables by threat tier. That is a later stage.
   - Version 1 factions are for two-player games and for player forces.
5. **Open mode.** Any number the engine can resolve (Shoot up to 6, damage up to 2d12, and so on), priced by the same formulas, which may extrapolate past where the simulator calibrated them. Open troops play in two-player games only by agreement (chapter 16).
6. **Not buildable:** new skills and new keywords. The rules only know the listed ones; a new one is a rules change, made in content by RJ.

**Calibration.** The simulator generates a spread of standard-mode custom troops and kit and runs the troop value duels (`--values`). The ranking must hold up (Spearman ≥ 0.8, today's core troops score 0.84) before the additions settle.

**Result (2026-12-02):** custom troops rank **0.67**. Heavy, high-damage and long-range weapons are underpriced; 2d4 weapons and sidearms overpriced. A steeper weapon curve with more weight on weapons reaches 0.80 and improves core troops to 0.87, but raises every core Troop Value by about a quarter, and the game sizes with them. RJ chose to let the values rise (decision 6.20): custom troops now rank 0.80. [Write-up](../analysis/builder-calibration.md).

## 3. Architecture

- **Static site.** The web app gets a *static* build: content (`content/dist/content.json`) is bundled in, and no API is needed. GitHub Pages serves it from `main`; a workflow builds and deploys on every push. The same screens also run inside the local app.
- **Rules math stays in Core, once.** `Imperator.Core` is compiled to WebAssembly (.NET 10 `browser-wasm`). A small `BuilderApi` class exposes the functions the pages need with `[JSExport]`:
  - `Price(pack, troop)`: TV, Requisition and the breakdown;
  - `Validate(pack)`: errors and warnings by mode;
  - `CheckForce(pack, force, size)`: the existing force check.

  Nothing is ported to TypeScript. The cost is a one-time download of a few megabytes (trimmed Core plus the runtime), cached by the browser. A CI test prices every core troop through the WebAssembly build and compares it with the Python reference fixture (`troop-values-reference.json`). That proves the bridge gives the same numbers.
- **Saving.**
  - The browser keeps drafts, but it can lose them, so the **exported file is the durable copy**.
  - **Share link:** a small pack fits, compressed, in the link itself. A friend opens it and gets the pack.
  - Saved packs on accounts wait for the hosted multiplayer app.
- **Printing.** Cards are laid out in HTML and CSS to match the current printed cards: 3.5" × 5", four to a letter page, cut marks. The roster sheet is printed the same way. The page title names the PDF `ImperatorBlack_<pack>-cards` when printed to PDF.

## 4. Screens

1. **Packs:** list, new, import, export, share link, mode, content-version check.
2. **Kit:** weapons with live cost and class limits, armour, gear (renamed copies).
3. **Troop:** start from the baseline or copy any core troop. Set attributes, Move, Wounds, Size, armour, weapons and options, gear, grenades and skills. TV and Requisition update live, with the breakdown laid out like chapter 15's worked example. Rule checks appear as plain messages, and a card preview sits beside the form.
4. **Fireteams:** pick a type, fill its slots by `rosters.yaml` (at least half the slots plus the Leader), add specialists up to the type's allowance, attach characters.
5. **Force:** pick a game size (chapter 16), add fireteams and characters, see the TV total against the limit.
6. **Print:** cards for a force or a whole pack, and the roster sheet.

The unit database lists a loaded pack's troops beside the core ones.

## 5. Stages

Each stage ends with something usable and CI green.

| Stage | What | Who |
|---|---|---|
| **B0. Rules** | Chapter 15 additions (section 2), decisions, content (weapon classes, keyword price audit), the Python reference prices and validates pack files (`troop_values.py --pack`, `validate_content.py --pack`), calibration run. The paper path works, and it gives Core its test fixtures. | Claude with RJ |
| **B1. Core** | Pack records, loader, validator (both modes), pricing of custom kit and troops, fixtures from B0; local API endpoints. | Other agent |
| **B2. Core in the browser** | WebAssembly build, `BuilderApi`, static build of the web app (unit database, reference, force planner), GitHub Pages workflow, the reference-fixture test through WebAssembly. | Other agent |
| **B3. Kit and troop screens** | Packs, kit and troop screens; browser drafts, export, import, share link. **First stage a friend can use.** | Other agent |
| **B4. Fireteams, forces, print** | Fireteam and force screens, cards and roster print. **The full tool.** | Other agent |
| **B5. Factions as solo enemies** | Behaviour per element and contact tables for a pack faction. | Later, after a design pass |

B1 to B4 become app tasks (*chatgpt authorized*) once B0 settles. Claude reviews each pull request.

## 6. Risks and open questions

- **WebAssembly size and start-up time.** Measure in B2. If it is too slow, the fallback is a static page that calls nothing and prices only core troops, which defeats the purpose, so B2 measures before B3 starts.
- **Open-mode prices extrapolate** past the calibrated ranges. The card says so.
- **Gear effects menu:** deferred until packs show a need.
- **Chapter 16 is unplayed.** The first games with RJ's friend are its first test: log them with the playtest template.
- **The weapon formula** was steepened (decision 6.20); the next check is in play, once custom troops reach the table.
