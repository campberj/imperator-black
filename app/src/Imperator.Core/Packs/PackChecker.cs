using System.Text.RegularExpressions;
using Imperator.Core.Values;
using Imperator.Core.Forces;

namespace Imperator.Core.Packs;

public sealed record PackCheckResult(IReadOnlyList<string> Errors,
    IReadOnlyDictionary<string, TroopValueBreakdown> Troops,
    IReadOnlyDictionary<string, double> WeaponBase, IReadOnlyDictionary<string, int> Forces,
    IReadOnlyDictionary<string, KitPrice> Kit, IReadOnlyDictionary<string, RangedChoices> RangedChoices,
    IReadOnlyDictionary<string, Dictionary<string, List<string>>> TroopFields,
    IReadOnlyDictionary<string, PackForceSummary> ForceDetails);
public sealed record PackRosterRow(string Troop, int Count, int Tv, int TotalTv, int Requisition);
public sealed record PackForceSummary(int Tv, int Limit, int Models, IReadOnlyList<PackRosterRow> Roster,
    IReadOnlyList<ForceFinding> Findings);
public sealed record KitPrice(double Cost, string? Per = null);
public sealed record RangedChoices(List<string> Damage, List<int> ShortRange, List<int> Ap,
    List<int> Auto, List<int> Explosion, List<string> Keywords);
public sealed record CorePackCheck(IReadOnlyList<string> TroopErrors,
    IReadOnlyDictionary<string, List<string>> WeaponClasses);

/// <summary>Chapter 15, port of tools/packs.py. The original content is never mutated by checking a pack.</summary>
public sealed class PackChecker(ContentSet content)
{
    private BuildingContent B => content.Building;
    private static bool Within(int value, IReadOnlyList<int> bounds) => value >= bounds[0] && value <= bounds[1];
    private int Step(string damage) => B.DamageSteps.IndexOf(damage);
    private static int Tier(TroopStats s) => Math.Max(s.Shoot, s.Fight ?? 0);
    private static int MaxWounds(TroopDef t) => t.Skills.ContainsKey("automated") ? t.Stats.Size :
        Tier(t.Stats) >= 4 ? 3 : Tier(t.Stats) >= 3 || t.Stats.Physique >= 2 || t.Skills.ContainsKey("augmented") ? 2 : 1;

    public List<string> CheckRanged(PackRanged w, string mode)
    {
        var e = new List<string>();
        void Error(string message) => e.Add($"weapon {w.Id}: {message}");
        int dmg = Step(w.Damage);
        if (dmg < 0) { Error($"unknown damage {w.Damage}"); return e; }
        var keys = w.Keywords ?? [];
        var known = content.Keywords.Weapon.Select(k => k.Id).ToHashSet();
        foreach (var k in keys.Where(k => !known.Contains(k))) Error($"unknown keyword {k}");
        int auto = w.Auto ?? 0, explosion = w.Explosion ?? 0;
        if (keys.Contains("auto") != (auto != 0)) Error("Auto needs both the auto keyword and auto N");
        if (mode == "open")
        {
            var o = B.OpenBounds;
            foreach (var (name, value, bounds) in new[] { ("short range", w.ShortRange, o.ShortRange),
                ("AP", w.Ap, o.Ap), ("Auto", auto, o.Auto), ("Explosion", explosion, o.Explosion) })
                if (!Within(value, bounds)) Error($"{name} {value} outside {bounds[0]}-{bounds[1]}");
            return e;
        }
        var c = B.WeaponClasses.Find(c => c.Id == w.Class);
        if (c is null) { Error("class must be one of " + string.Join(", ", B.WeaponClasses.Select(c => c.Id))); return e; }
        var (damageMax, autoBounds, required) = ClassLimits(c, w);
        if (!Within(w.ShortRange, c.ShortRange)) Error($"short range must be {c.ShortRange[0]}-{c.ShortRange[1]}");
        if (dmg > damageMax) Error($"damage above {B.DamageSteps[damageMax]} for {c.Name}");
        if (w.Ap > c.ApMax) Error($"AP above {c.ApMax} for {c.Name}");
        if (!Within(auto, autoBounds)) Error($"Auto must be {autoBounds[0]}-{autoBounds[1]}");
        var explosionBounds = c.Explosion ?? [0, 0];
        if (!Within(explosion, explosionBounds)) Error($"Explosion must be {explosionBounds[0]}-{explosionBounds[1]}");
        foreach (var k in keys.Where(k => known.Contains(k) && !c.Keywords.Contains(k))) Error($"{c.Name} cannot have {k}");
        foreach (var group in required.Where(g => !g.Any(keys.Contains))) Error("needs one of " + string.Join(", ", group));
        return e;
    }

    private (int DamageMax, List<int> Auto, List<List<string>> Required) ClassLimits(WeaponClass c, PackRanged w)
    {
        int dmg = Step(w.Damage);
        int damageMax = Step(c.DamageMax);
        List<int> autoBounds = c.Auto ?? [0, c.AutoMax];
        var required = new List<List<string>>();
        if (c.RequiresAny is { Count: > 0 } r) required.Add(r);
        if (c.Close is { } close && w.ShortRange <= close.ShortRangeMax) damageMax = Step(close.DamageMax);
        if (c.Heavier is { } h && (dmg > Step(h.DamageOver) || w.Ap > h.ApOver))
        {
            if (h.Then.AutoMax is { } max) autoBounds = [0, max];
            if (h.Then.RequiresAny is { Count: > 0 } then) required.Add(then);
        }
        return (damageMax, autoBounds, required);
    }

    // The editor uses exactly the same conditional limits as validation. Unknown classes remain
    // editable, so an invalid imported item can be repaired instead of disappearing.
    public RangedChoices Choices(PackRanged w, string mode)
    {
        var o = B.OpenBounds;
        var c = mode == "standard" ? B.WeaponClasses.Find(x => x.Id == w.Class) : null;
        static List<int> Range(List<int> bounds) => Enumerable.Range(bounds[0], bounds[1] - bounds[0] + 1).ToList();
        if (c is null)
            return new(B.DamageSteps, Range(o.ShortRange), Range(o.Ap), Range(o.Auto), Range(o.Explosion),
                content.Keywords.Weapon.Select(k => k.Id).ToList());
        var (max, auto, _) = ClassLimits(c, w);
        return new(B.DamageSteps.Take(max + 1).ToList(), Range(c.ShortRange), Range([0, c.ApMax]),
            Range(auto), Range(c.Explosion ?? [0, 0]), c.Keywords.Where(k => k != "auto" || auto[1] > 0).ToList());
    }

    public List<string> CheckMelee(MeleeWeapon w, string mode, bool legendary = false)
    {
        var e = new List<string>();
        void Error(string message) => e.Add($"melee weapon {w.Id}: {message}");
        int dmg = Step(w.Damage);
        if (dmg < 0) { Error($"unknown damage {w.Damage}"); return e; }
        if (mode == "open")
        {
            if (!Within(w.Ap, B.OpenBounds.Ap)) Error("AP outside the open bounds");
        }
        else
        {
            var m = B.MeleeClass;
            var cap = legendary ? m.Legendary : new DamageCap(m.DamageMax, m.ApMax);
            if (dmg > Step(cap.DamageMax) || w.Ap > cap.ApMax) Error($"above {cap.DamageMax}, AP {cap.ApMax}");
        }
        return e;
    }

    public List<string> CheckArmour(PackArmour a, string mode)
    {
        var e = new List<string>();
        void Error(string message) => e.Add($"armour {a.Id}: {message}");
        var keys = a.Keywords ?? [];
        foreach (var k in keys.Where(k => !content.Keywords.Armour.Any(x => x.Id == k))) Error($"unknown keyword {k}");
        var bounds = mode == "open" ? B.OpenBounds.Armour : B.Armour.Value;
        if (!Within(a.Value, bounds)) Error($"value must be {bounds[0]}-{bounds[1]}");
        if (mode == "standard" && a.Value >= B.Armour.HeavyAt && !keys.Contains("heavy")) Error("Heavy keyword required");
        return e;
    }

    private List<string> CheckTroop(TroopDef t, string mode, ContentSet kit, HashSet<string> packMelee, Dictionary<string, List<string>>? fields = null)
    {
        var e = new List<string>();
        void Error(string message, string field = "profile")
        {
            var text = $"troop {t.Id}: {message}";
            e.Add(text);
            if (fields is not null)
            {
                if (!fields.TryGetValue(field, out var messages)) fields[field] = messages = [];
                messages.Add(text);
            }
        }
        var s = t.Stats;
        bool auto = t.Skills.ContainsKey("automated"), aug = t.Skills.ContainsKey("augmented");
        foreach (var sk in t.Skills.Keys.Where(k => !content.Skills.Skills.Any(x => x.Id == k))) Error($"unknown skill {sk}", "skills");
        if (!content.Rosters.Classes!.Any(c => c.Id == t.Class)) Error("unknown troop class", "class");
        void CheckIds(string kind, IEnumerable<string?> ids, IEnumerable<string> allowed)
        {
            var set = allowed.ToHashSet();
            foreach (var id in ids.Where(id => !string.IsNullOrEmpty(id) && !set.Contains(id))) Error($"unknown {kind} {id}", kind);
        }
        CheckIds("ranged", new[] { t.Weapon }.Concat(t.WeaponOptions ?? []), kit.Weapons.Ranged.Select(w => w.Id));
        CheckIds("melee", [t.Melee], kit.Weapons.Melee.Select(w => w.Id));
        CheckIds("armour", [t.Armour], kit.Armour.Armour.Select(a => a.Id));
        CheckIds("gear", t.Gear, kit.Gear.Gear.Select(g => g.Id));
        CheckIds("thrown", t.Grenades, kit.Weapons.Thrown.Select(g => g.Id));
        if (auto && (s.Nerve is not null || s.Tech is not null)) Error("Automated models have no Nerve or Tech", "stats");
        if (mode == "open")
        {
            var o = B.OpenBounds;
            foreach (var (name, value) in new (string, int?)[] { ("shoot", s.Shoot), ("fight", s.Fight),
                ("physique", s.Physique), ("nerve", s.Nerve), ("tech", s.Tech) })
                if (value is int v && !Within(v, o.Attributes)) Error($"{name} outside open bounds", "stats");
            foreach (var (name, v, bounds) in new[] { ("move", s.Move, o.Move), ("wounds", s.Wounds, o.Wounds), ("size", s.Size, o.Size) })
                if (!Within(v, bounds)) Error($"{name} outside open bounds", "stats");
            return e;
        }
        var l = B.TroopLimits;
        int tier = Tier(s), cap = Math.Min(4, tier + l.AboveTier);
        if (!Within(s.Shoot, l.Shoot)) Error("Shoot outside limits", "stats");
        if (s.Fight is int f && !Within(f, l.Fight)) Error("Fight outside limits", "stats");
        if (s.Fight > cap) Error("Fight above tier limit", "stats");
        if (!auto && s.Physique > cap) Error("Physique above tier limit", "stats");
        if (s.Nerve > cap) Error("Nerve above tier limit", "stats");
        if (s.Physique > (auto || aug ? 4 : l.PhysiqueMax)) Error("Physique needs Augmented or Automated", "stats");
        if (s.Tech > l.TechMax) Error("Tech outside limits", "stats");
        var armour = kit.Armour.Armour.Find(a => a.Id == t.Armour);
        var move = auto ? l.MoveAutomated : new List<int> { l.Move[0],
            aug || ((armour?.Value ?? 0) == 0 && tier >= 3) ? l.MoveFast : l.Move[1] };
        if (!auto && armour?.Keywords.Contains("heavy") == true) move[1] = Math.Min(move[1], l.MoveHeavyMax);
        if (!Within(s.Move, move)) Error($"Move outside {move[0]}-{move[1]}", "stats");
        if (s.Wounds < 1 || s.Wounds > MaxWounds(t)) Error($"Wounds at most {MaxWounds(t)}", "stats");
        if (!Within(s.Size, auto ? l.Size.Automated : [l.Size.Human, l.Size.Human])) Error("Size outside limits", "stats");
        if (t.Melee is { } m && packMelee.Contains(m))
            foreach (var err in CheckMelee(kit.Melee(m), mode, tier >= 4)) Error(err, "melee");
        return e;
    }

    private ContentSet Overlay(Pack pack)
    {
        static List<T> Merge<T>(IEnumerable<T> core, IEnumerable<T> custom, Func<T, string> id)
            => core.Concat(custom).GroupBy(id).Select(g => g.Last()).ToList();
        var gear = new List<GearDef>();
        var thrown = new List<ThrownWeapon>();
        var gearCosts = new Dictionary<string, ValueCost>(content.Values.Gear);
        var grenadeCosts = new Dictionary<string, ValueCost>(content.Values.Grenades);
        foreach (var g in pack.Gear ?? [])
            if (content.Gear.Gear.Find(x => x.Id == g.CopyOf) is { } original)
            {
                gear.Add(original with { Id = g.Id, Name = g.Name });
                gearCosts[g.Id] = content.Values.Gear[original.Id];
            }
        foreach (var g in pack.Grenades ?? [])
            if (content.Weapons.Thrown.Find(x => x.Id == g.CopyOf) is { } original)
            {
                thrown.Add(original with { Id = g.Id, Name = g.Name });
                grenadeCosts[g.Id] = content.Values.Grenades[original.Id];
            }
        return content with
        {
            Weapons = content.Weapons with
            {
                Ranged = Merge(content.Weapons.Ranged, (pack.Weapons?.Ranged ?? []).Select(w => w.ToWeapon()), w => w.Id),
                Melee = Merge(content.Weapons.Melee, pack.Weapons?.Melee ?? [], w => w.Id),
                Thrown = Merge(content.Weapons.Thrown, thrown, w => w.Id)
            },
            Armour = new(Merge(content.Armour.Armour, (pack.Armour ?? []).Select(a => a.ToArmour()), a => a.Id)),
            Gear = new(Merge(content.Gear.Gear, gear, g => g.Id)),
            Values = content.Values with { Gear = gearCosts, Grenades = grenadeCosts },
            Troops = new(Merge(content.Troops.Troops, (pack.Troops ?? []).Select(t => t.ToTroop(pack.Id)), t => t.Id))
        };
    }

    private void CheckFireteam(PackFireteam ft, Dictionary<string, TroopDef> troops, List<string> e)
    {
        void Error(string message) => e.Add($"fireteam {ft.Id}: {message}");
        var counts = content.Rosters.Classes!.ToDictionary(c => c.Id, _ => 0);
        foreach (var slot in ft.Slots ?? [])
        {
            if (!troops.TryGetValue(slot.Troop, out var t))
            {
                Error($"troop {slot.Troop} is not in the pack");
                t = content.Troops.Troops.Find(t => t.Id == slot.Troop);
            }
            if (t?.Class is { } cls && counts.ContainsKey(cls)) counts[cls] += slot.Count;
        }
        var type = content.Rosters.FireteamTypes!.Find(t => t.Id == ft.Type);
        if (type is null) { Error("unknown fireteam type"); return; }
        if (counts["character"] > 1) Error("at most one character");
        foreach (var (cls, bounds) in new[] { ("leader", type.Leader), ("trooper", type.Troopers), ("specialist", type.Specialists) })
            if (!Within(counts[cls], bounds)) Error($"{counts[cls]} {cls}(s), but a {type.Id} fireteam takes {bounds[0]} to {bounds[1]}");
        if (counts["leader"] + counts["trooper"] + counts["specialist"] > type.MaxModels) Error($"more than {type.MaxModels} models (characters not counted)");
    }

    public PackCheckResult Check(Pack p)
    {
        var e = new List<string>();
        var prices = new Dictionary<string, TroopValueBreakdown>();
        var bases = new Dictionary<string, double>();
        var forces = new Dictionary<string, int>();
        var kitPrices = new Dictionary<string, KitPrice>();
        var choices = new Dictionary<string, RangedChoices>();
        var fields = new Dictionary<string, Dictionary<string, List<string>>>();
        var details = new Dictionary<string, PackForceSummary>();
        if (p.Kind != "pack" || p.Format != B.Pack.Format) e.Add($"pack: kind pack, format {B.Pack.Format}");
        if (!B.Modes.Any(m => m.Id == p.Mode))
        {
            e.Add("pack: mode must be standard or open");
            return new(e, prices, bases, forces, kitPrices, choices, fields, details);
        }
        if (!B.Faction.Sides.Contains(p.Faction?.Side ?? "")) e.Add("pack: unknown faction side");
        var ranged = p.Weapons?.Ranged ?? [];
        var melee = p.Weapons?.Melee ?? [];
        var coreIds = content.Weapons.Ranged.Select(x => x.Id).Concat(content.Weapons.Melee.Select(x => x.Id))
            .Concat(content.Weapons.Thrown.Select(x => x.Id)).Concat(content.Armour.Armour.Select(x => x.Id))
            .Concat(content.Gear.Gear.Select(x => x.Id)).Concat(content.Troops.Troops.Select(x => x.Id))
            .Concat(content.Rosters.Teams.Select(x => x.Id)).Concat(content.Factions.Factions.Select(x => x.Id)).ToHashSet();
        var seen = new HashSet<string>();
        void Ids(string kind, IEnumerable<string> ids)
        {
            foreach (string id in ids)
            {
                if (!Regex.IsMatch(id, B.Pack.IdPattern)) e.Add($"{kind} '{id}': id must be lower-case words joined by underscores");
                if (coreIds.Contains(id)) e.Add($"{kind} {id}: id repeats a core id");
                if (!seen.Add(id)) e.Add($"{kind} {id}: duplicate id");
            }
        }
        Ids("weapon", ranged.Select(x => x.Id));
        Ids("melee weapon", melee.Select(x => x.Id));
        Ids("armour", (p.Armour ?? []).Select(x => x.Id));
        Ids("gear", (p.Gear ?? []).Select(x => x.Id));
        Ids("grenade", (p.Grenades ?? []).Select(x => x.Id));
        Ids("troop", (p.Troops ?? []).Select(x => x.Id));
        Ids("fireteam", (p.Fireteams ?? []).Select(x => x.Id));
        Ids("force", (p.Forces ?? []).Select(x => x.Id));
        foreach (var w in ranged) e.AddRange(CheckRanged(w, p.Mode));
        foreach (var w in melee) e.AddRange(CheckMelee(w, p.Mode, true));
        foreach (var a in p.Armour ?? []) e.AddRange(CheckArmour(a, p.Mode));
        foreach (var g in p.Gear ?? [])
            if (!content.Gear.Gear.Any(x => x.Id == g.CopyOf)) e.Add($"gear {g.Id}: copy_of must name a core gear item");
        foreach (var g in p.Grenades ?? [])
            if (!content.Weapons.Thrown.Any(x => x.Id == g.CopyOf)) e.Add($"grenade {g.Id}: copy_of must name a core grenade");
        var kit = Overlay(p);
        var calc = new TroopValueCalculator(kit);
        var troops = (p.Troops ?? []).GroupBy(t => t.Id).ToDictionary(g => g.Key, g => g.Last().ToTroop(p.Id));
        var packMelee = melee.Select(m => m.Id).ToHashSet();
        var unpriceableRanged = ranged.Where(w => Step(w.Damage) < 0 ||
            (w.Rounds ?? []).Any(r => Step(r.Damage) < 0)).Select(w => w.Id).ToHashSet();
        var unpriceableMelee = melee.Where(w => Step(w.Damage) < 0).Select(w => w.Id).ToHashSet();
        foreach (var t in troops.Values)
        {
            e.AddRange(CheckTroop(t, p.Mode, kit, packMelee, fields[t.Id] = new()));
            if ((t.Weapon is { } weapon && unpriceableRanged.Contains(weapon)) ||
                (t.Melee is { } blade && unpriceableMelee.Contains(blade))) continue;
            // Values beyond the open wound bound are not resolvable by the rules engine.
            if (t.Stats.Wounds > B.OpenBounds.Wounds[1]) continue;
            try { prices[t.Id] = calc.CalculateParts(t); }
            catch (KeyNotFoundException) { /* The troop's own messages explain missing kit or skills. */ }
            catch (FormatException) { /* Invalid weapon damage is reported by its checker. */ }
            catch (ArgumentException) { /* Invalid dice are reported by the weapon checker. */ }
        }
        foreach (var w in ranged)
        {
            choices[w.Id] = Choices(w, p.Mode);
            if (!unpriceableRanged.Contains(w.Id))
                kitPrices[w.Id] = new(bases[w.Id] = calc.WeaponBase(w.Id));
        }
        foreach (var m in melee.Where(m => !unpriceableMelee.Contains(m.Id)))
            kitPrices[m.Id] = new(calc.MeleeBase(m.Id));
        foreach (var a in p.Armour ?? [])
            kitPrices[a.Id] = new(calc.Survival(a.Value, content.Values.Baseline.Wounds), "survival");
        foreach (var item in p.Gear ?? [])
            if (item.CopyOf is { } id && content.Values.Gear.TryGetValue(id, out var gearCost))
                kitPrices[item.Id] = new(gearCost.Cost, gearCost.Per);
        foreach (var item in p.Grenades ?? [])
            if (item.CopyOf is { } id && content.Values.Grenades.TryGetValue(id, out var grenadeCost))
                kitPrices[item.Id] = new(grenadeCost.Cost, grenadeCost.Per);
        if (p.Fireteams is not { Count: > 0 }) e.Add("pack: at least one fireteam");
        foreach (var ft in p.Fireteams ?? []) CheckFireteam(ft, troops, e);
        var fts = (p.Fireteams ?? []).GroupBy(f => f.Id).ToDictionary(g => g.Key, g => g.Last());
        foreach (var f in p.Forces ?? [])
        {
            void Error(string message) => e.Add($"force {f.Id}: {message}");
            var size = content.Versus.Sizes.Find(s => s.Id == f.Size);
            if (size is null) { Error("unknown game size"); continue; }
            var chars = f.Characters ?? [];
            var teams = f.Fireteams ?? [];
            foreach (var c in chars.Distinct())
                if (troops.TryGetValue(c, out var t) && t.Class != "character") Error($"{c} is not a character");
            var missing = teams.Where(i => !fts.ContainsKey(i)).Concat(chars.Where(i => !troops.ContainsKey(i))).ToList();
            if (missing.Count > 0) { Error("unknown fireteam or character " + string.Join(", ", missing)); continue; }
            var slots = teams.SelectMany(i => fts[i].Slots ?? []).Concat(chars.Select(c => new TeamSlot(c, 1))).ToList();
            if (slots.Any(s => !prices.ContainsKey(s.Troop))) continue;
            int total = slots.Sum(s => prices[s.Troop].Tv * s.Count);
            forces[f.Id] = total;
            // Use the same planner checks as Task 20 for the detailed force view. Keep the
            // pack checker’s original error subjects and TV contract (Python reference).
            var plan = new ForcePlan(f.Name, p.Id, "fireteam", "versus", null, size.Tv, null,
                teams.Select((id, index) => new ForceTeam($"{id}-{index}", fts[id].Name,
                    fts[id].Type ?? "", null, (fts[id].Slots ?? []).Select(s => new ForceSlot(s.Troop, s.Count)).ToList())).ToList(),
                chars.Select(id => new ForceCharacter(id)).ToList(), []);
            var checkedForce = new ForceCheck(kit).Check(plan);
            var roster = slots.GroupBy(s => s.Troop).Select(group =>
            {
                int count = group.Sum(s => s.Count);
                var price = prices[group.Key];
                return new PackRosterRow(group.Key, count, price.Tv, price.Tv * count, price.Requisition);
            }).ToList();
            details[f.Id] = new(total, size.Tv, checkedForce.Models, roster, checkedForce.Findings);
            if (total > size.Tv) Error($"{total} TV, above the {size.Name} limit of {size.Tv}");
        }
        return new(e, prices, bases, forces, kitPrices, choices, fields, details);
    }

    public CorePackCheck CheckCore()
    {
        var errors = content.Troops.Troops.SelectMany(t => CheckTroop(t, "standard", content, [])).ToList();
        var fits = content.Weapons.Ranged.ToDictionary(w => w.Id,
            w => B.WeaponClasses.Where(c => CheckRanged(new(w.Id, w.Name, w.Damage, w.ShortRange, w.Ap, w.Keywords, c.Id, w.Auto, w.Explosion), "standard").Count == 0)
                .Select(c => c.Id).ToList());
        return new(errors, fits);
    }
}
