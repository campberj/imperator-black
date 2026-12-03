using System.Text.Json;
using Imperator.Core.Packs;
using Imperator.Core.Values;

namespace Imperator.Core.Tests;

public sealed class PackTests
{
    private static readonly ContentSet Content = ContentSet.LoadDefault();
    private static JsonElement Reference()
    {
        var root = Path.GetDirectoryName(Path.GetDirectoryName(Path.GetDirectoryName(ContentSet.FindDefaultPath())))!;
        return JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "app", "tests", "Imperator.Core.Tests", "Fixtures", "pack-reference.json"))).RootElement.Clone();
    }

    [Fact]
    public void EveryPackMatchesPython()
    {
        var checker = new PackChecker(Content);
        var baseline = new TroopValueCalculator(Content).AllTroops();
        foreach (var entry in Reference().GetProperty("packs").EnumerateObject())
        {
            var fixture = entry.Value;
            var result = checker.Check(Pack.Parse(fixture.GetProperty("pack").GetRawText()));
            Assert.Equal(fixture.GetProperty("error_subjects").EnumerateArray().Select(x => x.GetString()).Order(),
                result.Errors.Select(x => x.Split(':', 2)[0]).Distinct().Order());
            var troops = fixture.GetProperty("troops");
            Assert.Equal(troops.EnumerateObject().Select(x => x.Name).Order(), result.Troops.Keys.Order());
            foreach (var troop in troops.EnumerateObject())
            {
                Assert.Equal(troop.Value.GetProperty("tv").GetInt32(), result.Troops[troop.Name].Tv);
                Assert.Equal(troop.Value.GetProperty("requisition").GetInt32(), result.Troops[troop.Name].Requisition);
                Assert.Contains("baseline", result.Troops[troop.Name].Breakdown.Keys);
            }
            Assert.Equal(fixture.GetProperty("weapon_base").EnumerateObject().Select(x => x.Name).Order(), result.WeaponBase.Keys.Order());
            foreach (var weapon in fixture.GetProperty("weapon_base").EnumerateObject())
                Assert.Equal(weapon.Value.GetDouble(), result.WeaponBase[weapon.Name]);
            if (entry.Name == "void_corsairs")
            {
                Assert.Equal(401, result.Forces["corsair_patrol"]);
                var force = result.ForceDetails["corsair_patrol"];
                Assert.Equal(401, force.Tv);
                Assert.Equal(475, force.Limit);
                Assert.Equal(6, force.Models);
                Assert.Equal(401, force.Roster.Sum(row => row.TotalTv));
                Assert.Empty(force.Findings);
            }
        }
        Assert.Equal(baseline, new TroopValueCalculator(Content).AllTroops());
    }

    [Fact]
    public void EditorChoicesAndPricesUseCore()
    {
        var checker = new PackChecker(Content);
        var result = checker.Check(Pack.Parse(Reference().GetProperty("packs").GetProperty("void_corsairs").GetProperty("pack").GetRawText()));
        var pistol = result.RangedChoices["needler"];
        Assert.Equal(new[] { "2d4", "2d6" }, pistol.Damage);
        Assert.Equal(new[] { 0 }, pistol.Ap);
        Assert.Contains("handy", pistol.Keywords);
        Assert.DoesNotContain("suppressing", pistol.Keywords);
        Assert.Contains("2d12", result.RangedChoices["scattergun"].Damage);
        Assert.Equal(new[] { 0 }, result.RangedChoices["rail_rifle"].Auto);
        Assert.DoesNotContain("auto", result.RangedChoices["rail_rifle"].Keywords);
        Assert.Equal(3.8, result.Kit["needler"].Cost);
        var calc = new TroopValueCalculator(Content);
        Assert.Equal(calc.Survival(1, Content.Values.Baseline.Wounds), result.Kit["rig_plate"].Cost);
        Assert.Equal(Content.Values.Gear["hacking_rig"].Cost, result.Kit["slicer_deck"].Cost);
        Assert.Equal(Content.Values.Grenades["frag"].Cost, result.Kit["shrapnel_charge"].Cost);
        var broken = checker.Check(Pack.Parse(Reference().GetProperty("packs").GetProperty("broken_pack").GetProperty("pack").GetRawText()));
        Assert.Contains(broken.TroopFields["overbuilt"]["skills"], e => e.Contains("telepathy"));
        Assert.Contains(broken.TroopFields["overbuilt"]["stats"], e => e.Contains("Move"));
    }

    [Fact]
    public void CoreCheckMatchesPython()
    {
        var result = new PackChecker(Content).CheckCore();
        var core = Reference().GetProperty("core");
        Assert.Equal(core.GetProperty("troop_errors").EnumerateArray().Select(x => x.GetString()), result.TroopErrors);
        Assert.Equal(core.GetProperty("weapon_classes").EnumerateObject().Select(x => x.Name).Order(), result.WeaponClasses.Keys.Order());
        foreach (var weapon in core.GetProperty("weapon_classes").EnumerateObject())
            Assert.Equal(weapon.Value.EnumerateArray().Select(x => x.GetString()), result.WeaponClasses[weapon.Name]);
        Assert.Equal(new[] { "ac20", "droideka_cannons", "dsd1_cannon" }, result.WeaponClasses.Where(w => w.Value.Count == 0).Select(w => w.Key).Order());
    }
}
