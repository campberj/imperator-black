# 15. Troop values and building troops

*Draft (Phase 7). The costs are Proposed until they have been tested in play.*

Every troop has two values:

- **Troop Value (TV)** is its worth in a fight. It is used to size forces, balance scenarios and compare troops.
- **Requisition** is its price in a campaign (chapter 14): its TV divided by 13, rounded up. Campaign rules may adjust it (a scarce specialist, a robot repaired rather than replaced).

This chapter works out TV from a troop's profile and lets players build troops of their own. The forces are still built like a table of organisation (chapter 9): TV prices the soldiers in a team, it doesn't replace the team.

## How the values work

The baseline is a human with every attribute at 0, Move 5", Wounds 1, Size 2, no armour and no weapon: **TV 10**. Everything else costs according to how much more likely it makes success.

A test is 2d6 + an attribute, 8+. Averaged over the open, −1 and −2, a 0 succeeds 29% of the time, a 1 43%, a 2 57%, a 3 71% and a 4 82%. Each point adds about half of what a zero-rated soldier achieves, so each attribute value has a **multiplier**. Shoot uses the same row, although the hit roll is 7+: a better shot keeps hitting through cover, Suppression and wounds, and the simulator's duels price it best on this row.

<!-- table:values.multiplier -->
| Attribute value | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Multiplier | 1 | 1.5 | 2 | 2.5 | 3 |
<!-- /table -->

A weapon's cost is its base value times the multiplier of the attribute that uses it: Shoot for ranged weapons, Fight for melee weapons. A carbine in the hands of a Shoot 3 elite costs two and a half times what it costs a Shoot 0 conscript, because it hits two and a half times as often. Gear that rolls an attribute (a hacking rig, a trauma kit, grenades, a grenade launcher) scales the same way.

Armour and Wounds multiply the whole total. A model that survives twice as many hits keeps fighting twice as long, and that is worth more than any one piece of kit.

## Working out a troop's value

1. Start at **10**.
2. Add the attribute costs and the Move cost:

<!-- table:values.attribute_costs -->
| Attribute | Cost |
|---|---|
| Physique | 2 per point |
| Nerve | 3 per point |
| Tech | 1 per point |
| Move | 2 per inch above 5" (minus below it) |
<!-- /table -->

3. Add the ranged weapon's cost, under the troop's Shoot. Price the weapon the troop carries; an option swapped in later is priced the same way.
4. Add the melee weapon's cost, under the troop's Fight. A gear item that replaces the melee weapon (a breaching tool) uses its own melee row.
5. Add the gear, grenades and skills. Skills that come with gear (the Medic skill from a trauma kit) are paid for by the gear, not again.
6. Multiply by the **survival multiplier** for its Armour and Wounds.
7. An **Automated** model multiplies by 1.3 more: it ignores Suppression and morale, though a row of 6 or more destroys it.
8. Round to the nearest whole number: that is its TV. Its Requisition is TV ÷ 13, rounded up.

### Ranged weapons

<!-- table:values.weapons_core -->
| Weapon | Shoot 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Sidearm | 3.8 | 5.7 | 7.6 | 9.5 | 11.4 |
| SMG | 11.7 | 17.5 | 23.4 | 29.2 | 35.1 |
| Carbine | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| Shotgun | 12.7 | 19 | 25.4 | 31.8 | 38.1 |
| Rifle | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| Heavy rifle | 10.4 | 15.6 | 20.8 | 26 | 31.2 |
| LMG | 21.1 | 31.7 | 42.2 | 52.8 | 63.3 |
| Compact LMG | 20.9 | 31.3 | 41.8 | 52.2 | 62.7 |
| DMR | 12.6 | 18.9 | 25.2 | 31.5 | 37.8 |
| AT launcher | 17.3 | 26 | 34.6 | 43.2 | 51.9 |
| Auto rifle | 13.4 | 20.1 | 26.8 | 33.5 | 40.2 |
| HMG | 29.5 | 44.2 | 59 | 73.8 | 88.5 |
| Anti-materiel rifle | 17 | 25.5 | 34 | 42.5 | 51 |
<!-- /table -->

<!-- table:values.weapons_faction -->
| Weapon | Shoot 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| DC-17 hand blaster (Galactic Republic) | 3.8 | 5.7 | 7.6 | 9.5 | 11.4 |
| Twin DC-17s (Galactic Republic) | 6.1 | 9.1 | 12.2 | 15.2 | 18.3 |
| DC-15S blaster carbine (Galactic Republic) | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| DC-15A blaster rifle (Galactic Republic) | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| DC-15x sniper rifle (Galactic Republic) | 12.6 | 18.9 | 25.2 | 31.5 | 37.8 |
| DC-17m (blaster) (Galactic Republic) | 9.2 | 13.8 | 18.4 | 23 | 27.6 |
| DC-17m (sniper) (Galactic Republic) | 12.6 | 18.9 | 25.2 | 31.5 | 37.8 |
| DC-17m (anti-armour) (Galactic Republic) | 14.3 | 21.5 | 28.6 | 35.8 | 42.9 |
| DP-23 phase-pulse blaster (Galactic Republic) | 12.7 | 19 | 25.4 | 31.8 | 38.1 |
| Z-6 rotary blaster (Galactic Republic) | 19 | 28.5 | 38 | 47.5 | 57 |
| RPS-6 rocket launcher (Galactic Republic) | 17.3 | 26 | 34.6 | 43.2 | 51.9 |
| M134 minigun (Anchorage) | 26.9 | 40.3 | 53.8 | 67.2 | 80.7 |
| 20mm autocannon (Anchorage) | 33.6 | 50.4 | 67.2 | 84 | 100.8 |
| MAAWS recoilless rifle (Anchorage) | 24.3 | 36.5 | 48.6 | 60.8 | 72.9 |
| CS/LM5 rotary gun (Hankou) | 21.1 | 31.7 | 42.2 | 52.8 | 63.3 |
| Dual DZJ-08 recoilless (Hankou) | 19.4 | 29.1 | 38.8 | 48.5 | 58.2 |
| E-5 blaster rifle (Separatist Alliance) | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| E-5C heavy blaster rifle (Separatist Alliance) | 13.4 | 20.1 | 26.8 | 33.5 | 40.2 |
| E-5s sniper rifle (Separatist Alliance) | 12.6 | 18.9 | 25.2 | 31.5 | 37.8 |
| E-60R missile launcher (Separatist Alliance) | 17.3 | 26 | 34.6 | 43.2 | 51.9 |
| Wrist blasters (Separatist Alliance) | 13.2 | 19.8 | 26.4 | 33 | 39.6 |
| ACM heavy blaster (Separatist Alliance) | 21.1 | 31.7 | 42.2 | 52.8 | 63.3 |
| Wrist rocket launcher (Separatist Alliance) | 16.8 | 25.2 | 33.6 | 42 | 50.4 |
| Twin blaster cannons (Separatist Alliance) | 21.1 | 31.7 | 42.2 | 52.8 | 63.3 |
| Heavy blaster cannon (Separatist Alliance) | 16.9 | 25.3 | 33.8 | 42.2 | 50.7 |
| DT-12 heavy blaster pistol (Separatist Alliance) | 7.3 | 10.9 | 14.6 | 18.2 | 21.9 |
| Lasgewehr M.38 (78th Sturm Battalion) | 8.3 | 12.5 | 16.6 | 20.8 | 24.9 |
| Laspistole (78th Sturm Battalion) | 3.8 | 5.7 | 7.6 | 9.5 | 11.4 |
| Plasmapistole (78th Sturm Battalion) | 10.1 | 15.1 | 20.2 | 25.2 | 30.3 |
| Schrotflinte (78th Sturm Battalion) | 12.7 | 19 | 25.4 | 31.8 | 38.1 |
| Hochenergie-Lasgewehr (78th Sturm Battalion) | 10.4 | 15.6 | 20.8 | 26 | 31.2 |
| Plasmagewehr (78th Sturm Battalion) | 13.7 | 20.5 | 27.4 | 34.2 | 41.1 |
| Scharfschützengewehr (78th Sturm Battalion) | 12.6 | 18.9 | 25.2 | 31.5 | 37.8 |
| Laser-MG M.40 (78th Sturm Battalion) | 21.1 | 31.7 | 42.2 | 52.8 | 63.3 |
| Autokanone (78th Sturm Battalion) | 18.7 | 28 | 37.4 | 46.8 | 56.1 |
<!-- /table -->

A weapon's base value starts from the average wound row it deals on a hit against Armour 0, 1 and 2. A fight is won by the hit that puts a model Down, so harder hits are worth more than their row: the row is raised to the power 1.5, scaled so a 2d8, AP 0 weapon keeps its row, then doubled. A heavy, armour-piercing weapon costs more than its row alone would say, and a light one less. Melee weapons use the same curve at three-quarters weight. The base value is then adjusted for range, Auto N (each target after the first counts 0.6), Explosion (X), and keywords: Handy and Suppressing add to it, while Cumbersome and One per round take away. A launcher with a choice of rounds uses its best round, plus 10% for the choice.

### Melee weapons

<!-- table:values.melee -->
| Melee weapon | Fight 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Unarmed / weapon butt | 1 | 1.5 | 2 | 2.5 | 3 |
| Knife or bayonet | 3.1 | 4.7 | 6.2 | 7.8 | 9.3 |
| Breaching tool or heavy blade | 4.3 | 6.4 | 8.6 | 10.8 | 12.9 |
| Boarding axe or combat blade | 5.2 | 7.8 | 10.4 | 13 | 15.6 |
| Lightsaber | 6.8 | 10.2 | 13.6 | 17 | 20.4 |
| Electrostaff | 5.2 | 7.8 | 10.4 | 13 | 15.6 |
| Vibrosword | 5.2 | 7.8 | 10.4 | 13 | 15.6 |
| Grabenkeule (trench club) | 4.3 | 6.4 | 8.6 | 10.8 | 12.9 |
| Offizierssäbel | 5.2 | 7.8 | 10.4 | 13 | 15.6 |
<!-- /table -->

### Gear, grenades and skills

<!-- table:values.gear -->
| Item | Cost |
|---|---|
| Breaching charge | 3 |
| Breaching tool | 1 |
| Trauma kit | 2 × Tech multiplier |
| Hacking rig | 2 × Tech multiplier |
| Low-light optics | 1 |
| Extinguisher | 1 |
| Silencer | 2 |
| Jump pack | 3 |
| Grenade launcher | 3 × Shoot multiplier |
| Ballistic shield | 4 |
| Jammer | 4 |
| Mk19 grenade launcher | 5 × Shoot multiplier |
| Mobility and one-way attack package | 4 |
| Flux warhead | 4 |
| Cooperative engagement package | 5 |
| Deflector shield | 4 |
| Grapple line | 1 |
| Camouflage cloak | 3 |
| Stim injector | 2 |
| Command uplink | 2 |
| Motion scanner | 3 |
| Granatwerfer | 3.5 × Shoot multiplier |
| Sprengladung (demolition charge) | 4 |
<!-- /table -->

<!-- table:values.grenades -->
| Item | Cost |
|---|---|
| Frag grenade | 1.5 × Physique multiplier |
| Flashbang | 1.5 × Physique multiplier |
| Smoke grenade | 1 |
| Thermal detonator | 3 × Physique multiplier |
| Leuchtgranate (flare) | 1 |
<!-- /table -->

<!-- table:values.skills -->
| Skill | Cost |
|---|---|
| Leader | 6 per level |
| Void-trained | 1 per level |
| Low-light | 1 per level |
| Medic | 2 per level × Tech multiplier |
| Marksman | 2 per level × Shoot multiplier |
| Deflect | 8 per level × Fight multiplier |
| Leap | 3 per level |
| Jedi discipline | 6 per level |
| Twin blades | 2 per level × Fight multiplier |
| Scout | 3 per level |
| Shield | 4 per level |
| Layered armour | 3 per level |
| Laser detector | 3 per level |
| Augmented | 4 per level |
| Self-destruct | 3 per level |
| Rolling | 3 per level |
| Battle computer | 5 per level |
<!-- /table -->

### Survival multiplier

From the average number of hits (2d8, AP 0) it takes to put the model Down, compared with an unarmoured, one-Wound human, to the power 0.4.

<!-- table:values.survival -->
|  | Wounds 1 | Wounds 2 | Wounds 3 |
|---|---|---|---|
| Armour 0 | 1.00 | 1.06 | 1.09 |
| Armour 1 | 1.14 | 1.25 | 1.32 |
| Armour 2 | 1.40 | 1.58 | 1.70 |
| Armour 3 | 1.86 | 2.15 | 2.39 |
<!-- /table -->

### Example

A Task Force Boone VAT Assaulter has Shoot 2, Fight 2, Physique 1, Nerve 1, Tech 0, Move 6", Wounds 1, void plate (Armour 2), a carbine, a knife, a flashbang and a frag grenade, a jump pack and low-light optics, and Void-trained.

- Baseline **10**; Physique 1 and Nerve 1: **+5**; Move 6": **+2**.
- Carbine at Shoot 2: **+16.6**. Knife at Fight 2: **+6.2**.
- Flashbang and frag at Physique 1: **+4.5**; jump pack **+3**; low-light optics **+1**; Void-trained **+1**.
- Total 49.3, times 1.40 (Armour 2, Wounds 1): **TV 69**, **Requisition 6**.

## Building troops, kit and factions

Players build their own troops, kit and factions with the rules below, and price them with the formulas above. A faction's custom content is a **pack**: its name and side, its kit, its troops, its fireteams and its forces. The unit builder checks a pack and prints its cards.

There are two modes. In **standard** mode every limit below applies, and the troops may play in any game. In **open** mode only wide bounds apply (attributes 0–5, Move up to 12", Wounds up to 4, AP up to 4, Auto up to 6, Explosion up to 6, armour up to 4). Open troops are priced the same way and marked **Open** on their cards and rosters. They play in two-player games only by agreement, and their price may be less accurate outside the standard limits.

### Building a troop

A custom troop is built from the baseline, then priced as above. Its **tier** is the higher of its Shoot and its Fight: Shoot follows the Shoot scale (chapter 1), and a close-combat specialist's quality shows in Fight.

<!-- table:building.tiers -->
| Tier | Troops |
|---|---|
| 0 | Irregulars and conscripts |
| 1 | Trained military |
| 2 | Professionals |
| 3 | Elite units |
| 4 | Legendary heroes |
<!-- /table -->

1. **Shoot and Fight:** 0 to 4.
2. **Fight, Physique and Nerve:** at most the tier + 1, and never above 4. Physique at most 3 unless the troop is Augmented or Automated (an Automated chassis's Physique may be 4 at any tier).
3. **Tech:** at most 3, at any tier: a technician's skill is the job, not the soldier's quality.
4. **Move:** 5" to 7". Up to 8" for the Augmented, or with no armour at tier 3 or more. At most 6" in armour with the Heavy keyword. Automated models 0" (a fixed turret) to 8", by their chassis.
5. **Wounds:** 1. Up to 2 at tier 3, with Physique 2 or more, or Augmented. Up to 3 at tier 4. Automated models up to their Size.
6. **Size:** 2. Automated models 1 to 3.
7. **Rank** (chapter 1) follows the tier and experience. It is a label; it costs nothing.
8. **Kit:** any core armour, weapon, gear and grenade, any kit the pack builds, and a faction's own kit only for that faction's troops.
9. **Skills:** any from the list. One Leader per fireteam. New skills and new keywords can't be built: they are rules, and are added to the core lists.
10. **Automated** models have no Nerve or Tech (dashes) and the Automated skill.

### Building a weapon

A built ranged weapon chooses a **class**. Its damage, short range, AP, Auto and Explosion stay within the class, and its keywords come from the class's list. The weapon formula prices it like any core weapon. Every core weapon fits a class except three mounted on Automated chassis (the AC-20, the droideka's cannons and the spider droid's cannon), which only open mode can build.

<!-- table:building.weapon_classes -->
| Class | Damage | Short range | AP | Auto | Explosion | Keywords allowed | Notes |
|---|---|---|---|---|---|---|---|
| Sidearm | up to 2d6 | 6"–12" | up to 0 | up to 2 | — | Handy, Auto | Pistols and machine pistols. Always Handy. |
| Carbine | up to 2d8 | 8"–24" | up to 0 | up to 2 | — | Handy, Auto | Carbines, submachine guns, heavy pistols and shotguns. With a short range of 10" or less (a shotgun), damage up to 2d12. |
| Rifle | up to 2d10 | 18"–48" | up to 1 | up to 2 | — | Auto | Rifles, automatic rifles and marksman rifles. Above 2d8 damage or with AP 1, no Auto. |
| Support weapon | up to 2d10 | 18"–30" | up to 1 | 2–4 | — | Handy, Auto, Suppressing, Cumbersome | Light and heavy machine guns. Always Auto 2 to 4. Above 2d8 damage or with AP 1, Cumbersome. |
| Heavy weapon | up to 2d12 | 24"–48" | up to 2 | up to 2 | — | Auto, One per round, Cumbersome, Breach | Anti-tank launchers, anti-materiel rifles and autocannons. Cumbersome or One per round. |
| Launcher | up to 2d12 | 12"–36" | up to 1 | — | 1–3 | One per round, Cumbersome, Breach | Rocket and grenade launchers firing explosive rounds: Explosion 1 to 3, and Cumbersome or One per round. |
<!-- /table -->

Damage may be any step up to the cap: 2d4, 2d6, d6+d8, 2d8, d8+d10, 2d10, d10+d12, 2d12 (decision 6.14). A built weapon can't have the Silenced keyword: fit a silencer.

**Melee weapons** go up to 2d10, AP 1. A weapon carried only by a legendary hero (tier 4) may reach 2d12, AP 2.

### Building armour, gear and grenades

- **Armour:** a value of 0 to 3, with the Sealed and Heavy keywords as they fit. Armour 3 is Heavy. The survival multiplier prices it; the keywords cost nothing.
- **Gear and grenades** are built as **renamed copies** of core items: a new name and description, the same rules and the same cost. A Separatist hacking rig can be a slicer kit.

### Building a faction

1. A pack is one faction: its name, its side (player, enemy or either), its kit, troops, fireteams and forces.
2. The faction's own kit, built or copied, is for its own troops only.
3. It has at least one fireteam, built to a core fireteam type (chapter 9).
4. Its forces are built to a game size (chapter 16).
5. A pack faction can't yet be the enemy in solo play: that needs behaviour cards and contact tables for it.

**Extending it.** Robots and drones on the table are Automated troops and are priced like any other troop. Vehicles and walkers will add their own survival table (hull, facings) when the vehicle rules are written, and use the same weapon costs through their crew's Shoot. Off-table assets (strikes, surveillance, air defence) are priced as campaign support, not TV (see `docs/design/air-and-void.md`).

## Troop values

Every profile in chapter 9, with its default loadout.

### Generic forces

<!-- table:values.tv_generic -->
| Troop | TV | Requisition |
|---|---|---|
| **Hostage** | 11 | 1 |
| **Officer** | 59 | 5 |
| **Line Trooper** | 42 | 4 |
| **Support Gunner** | 64 | 5 |
| **Anti-armour Trooper** | 58 | 5 |
| **Specialist** | 41 | 4 |
| **Marksman** | 62 | 5 |
| **Assault Trooper** | 82 | 7 |
| **Heavy Infantry Sergeant** | 174 | 14 |
| **Heavy Infantry** | 159 | 13 |
<!-- /table -->

### Task Force Boone

<!-- table:values.tv_tfb -->
| Troop | TV | Requisition |
|---|---|---|
| **VAT Team Leader** | 83 | 7 |
| **VAT Assaulter** | 69 | 6 |
| **VAT Gunner** | 104 | 8 |
| **Data Specialist** | 75 | 6 |
| **Pathfinder Team Leader** | 68 | 6 |
| **Pathfinder** | 58 | 5 |
| **Pathfinder SAW Gunner** | 82 | 7 |
| **Control Team Marksman** | 71 | 6 |
<!-- /table -->

### Galactic Republic

<!-- table:values.tv_republic -->
| Troop | TV | Requisition |
|---|---|---|
| **Clone Sergeant** | 62 | 5 |
| **Clone Trooper** | 52 | 4 |
| **Clone Heavy Trooper** | 71 | 6 |
| **Clone Trooper Marksman** | 71 | 6 |
| **ARC Trooper Leader** | 78 | 6 |
| **ARC Trooper** | 64 | 5 |
| **ARF Trooper** | 56 | 5 |
| **Clone Commando Leader** | 114 | 9 |
| **Clone Commando** | 105 | 9 |
| **Commander Cody** | 81 | 7 |
| **Obi-Wan Kenobi** | 125 | 10 |
| **Ahsoka Tano** | 92 | 8 |
| **Jedi Guardian** | 78 | 6 |
<!-- /table -->

### Anchorage

<!-- table:values.tv_anchorage -->
| Troop | TV | Requisition |
|---|---|---|
| **Prime** | 109 | 9 |
| **Scout** | 90 | 7 |
| **Grenadier** | 84 | 7 |
| **Systems Operator** | 71 | 6 |
| **Hound CCT** | 228 | 18 |
<!-- /table -->

### Hankou

<!-- table:values.tv_hankou -->
| Troop | TV | Requisition |
|---|---|---|
| **Team Leader** | 102 | 8 |
| **Rifleman** | 78 | 6 |
| **Automatic Rifleman** | 103 | 8 |
| **Pioneer** | 99 | 8 |
| **ZQ44 CCT** | 127 | 10 |
<!-- /table -->

### Freespace Solutions

<!-- table:values.tv_freespace -->
| Troop | TV | Requisition |
|---|---|---|
| **Salvage Hand** | 21 | 2 |
| **Asset Security Officer** | 42 | 4 |
| **Asset Security Gunner** | 59 | 5 |
| **Collections Enforcer** | 46 | 4 |
| **Repossession Breacher** | 88 | 7 |
| **Liquidator** | 81 | 7 |
| **Salvage Tech** | 33 | 3 |
| **Recovery Captain** | 82 | 7 |
| **Sentry Turret** | 58 | 5 |
| **Security Drone** | 50 | 4 |
<!-- /table -->

### Contractors

<!-- table:values.tv_contractor -->
| Troop | TV | Requisition |
|---|---|---|
| **Contract Boarder** | 81 | 7 |
| **Contract Heavy** | 165 | 13 |
| **Reaction Force Operator** | 65 | 5 |
| **Reaction Force Gunner** | 101 | 8 |
| **Hired Marksman** | 83 | 7 |
| **Hired Heavy Gunner** | 115 | 9 |
| **Borz Bratva Trooper** | 77 | 6 |
| **Borz Bratva HMG Gunner** | 124 | 10 |
| **Borz Cyka Powered Trooper** | 170 | 14 |
| **Borz Cyka Bravo Breacher** | 155 | 12 |
| **Ubiytsa Controller** | 84 | 7 |
| **Ubiytsa Shock Trooper** | 82 | 7 |
| **Reaction Force Controller** | 86 | 7 |
| **Reaction Force Grenadier** | 74 | 6 |
| **Reaction Force Engineer** | 72 | 6 |
| **Harlow Veteran** | 73 | 6 |
| **Springbok AI** | 105 | 9 |
| **Cricket Drone** | 23 | 2 |
<!-- /table -->

### UN Force Command

<!-- table:values.tv_un -->
| Troop | TV | Requisition |
|---|---|---|
| **Battalion Controller** | 79 | 7 |
| **3rd Battalion Rifleman** | 66 | 6 |
| **3rd Battalion Data Specialist** | 78 | 6 |
| **3rd Battalion AT Specialist** | 90 | 7 |
| **Pointman** | 78 | 6 |
| **Pointman SAW** | 131 | 11 |
| **UTG Mother** | 154 | 12 |
| **UTG Assaulter** | 105 | 9 |
| **UTG Grenadier** | 116 | 9 |
| **UTG Marksman** | 137 | 11 |
| **Golem** | 92 | 8 |
<!-- /table -->

### Meridian Directorate

<!-- table:values.tv_directorate -->
| Troop | TV | Requisition |
|---|---|---|
| **Directorate Handler** | 127 | 10 |
| **Directorate Deniable Operator** | 93 | 8 |
<!-- /table -->

### Separatist Alliance

<!-- table:values.tv_separatist -->
| Troop | TV | Requisition |
|---|---|---|
| **B1 Battle Droid** | 28 | 3 |
| **B1 Heavy Weapons Droid** | 34 | 3 |
| **B2 Super Battle Droid** | 64 | 5 |
| **B2 Heavy Weapons Droid** | 86 | 7 |
| **Droideka** | 104 | 8 |
| **BX Commando Droid** | 76 | 6 |
| **IG-100 MagnaGuard** | 64 | 5 |
| **T-series Tactical Droid** | 38 | 3 |
| **Kraken** | 68 | 6 |
| **General Grievous** | 174 | 14 |
| **DSD1 Dwarf Spider Droid** | 138 | 11 |
<!-- /table -->

The ranking was checked against the simulator's duel scores (`docs/analysis/troop-value-calibration.md`): rank correlation 0.87 across the 73 profiles in the simulator report. The largest differences are where the duel can't see a troop's worth: Leaders (command), gunners and launchers (several targets), and pistol-armed troops, who are weak at duel range by design.
