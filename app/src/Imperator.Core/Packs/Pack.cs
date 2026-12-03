using System.Text.Json;

namespace Imperator.Core.Packs;

public sealed record PackFaction(string Name = "", string Side = "", string Summary = "");
public sealed record PackRanged(string Id, string Name, string Damage, int ShortRange = 0, int Ap = 0,
    List<string>? Keywords = null, string? Class = null, int? Auto = null, int? Explosion = null,
    List<int>? RangePenalty = null, string? Round = null, List<RoundDef>? Rounds = null)
{
    public RangedWeapon ToWeapon() => new(Id, Name, Damage, ShortRange, Ap, Keywords ?? [], RangePenalty, Auto, Explosion, Round, Rounds);
}
public sealed record PackWeapons(List<PackRanged>? Ranged = null, List<MeleeWeapon>? Melee = null);
public sealed record PackArmour(string Id, string Name, int Value, List<string>? Keywords = null)
{
    public ArmourDef ToArmour() => new(Id, Name, Value, Keywords ?? []);
}
public sealed record PackCopy(string Id, string Name, string? CopyOf = null, string? Text = null);
public sealed record PackTroop(string Id, string Name, string Role, string Rank, TroopStats Stats,
    string Armour, string? Weapon = null, string? Melee = null, List<string>? Grenades = null,
    List<string>? Gear = null, Dictionary<string, int>? Skills = null, List<string>? WeaponOptions = null,
    string? Class = null, string? Miniatures = null, List<string>? ArmourOptions = null, List<string>? GearOptions = null)
{
    public TroopDef ToTroop(string faction) => new(Id, faction, Name, Role, Rank, Stats, Armour, Weapon, Melee,
        Grenades ?? [], Gear ?? [], Skills ?? [], ArmourOptions, WeaponOptions, GearOptions, Miniatures, Class);
}
public sealed record PackFireteam(string Id, string Name, string? Type = null, string? Summary = null, List<TeamSlot>? Slots = null);
public sealed record PackForce(string Id, string Name, string? Size = null, List<string>? Fireteams = null, List<string>? Characters = null);

public sealed record Pack(string Kind = "", int Format = 0, string Id = "", string Name = "", string Author = "",
    int PackVersion = 1, string ContentVersion = "", string Mode = "", PackFaction? Faction = null,
    PackWeapons? Weapons = null, List<PackArmour>? Armour = null, List<PackCopy>? Gear = null,
    List<PackCopy>? Grenades = null, List<PackTroop>? Troops = null,
    List<PackFireteam>? Fireteams = null, List<PackForce>? Forces = null)
{
    public static Pack Parse(string json) => JsonSerializer.Deserialize<Pack>(json, ContentSet.Options)
        ?? throw new JsonException("Expected a pack object.");
}
