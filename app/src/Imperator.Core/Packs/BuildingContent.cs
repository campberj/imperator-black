namespace Imperator.Core.Packs;

// The compiled building.yaml limits, shared by the checker and its clients.
public sealed record BuildingMode(string Id, string Name, string Text);
public sealed record BuildingTier(int Tier, string Name);
public sealed record WoundLimit(int Wounds, string Text);
public sealed record SizeLimits(int Human, List<int> Automated);
public sealed record TroopLimits(List<int> Shoot, List<int> Fight, int AboveTier, int PhysiqueMax, int TechMax,
    List<int> Move, int MoveFast, int MoveHeavyMax, List<int> MoveAutomated,
    List<WoundLimit> Wounds, SizeLimits Size, List<string> Rules);
public sealed record DamageCap(string DamageMax, int ApMax);
public sealed record CloseCap(int ShortRangeMax, string DamageMax);
public sealed record HeavierThen(int? AutoMax = null, List<string>? RequiresAny = null);
public sealed record HeavierCap(string DamageOver, int ApOver, HeavierThen Then);
public sealed record WeaponClass(string Id, string Name, string DamageMax, List<int> ShortRange, int ApMax,
    List<string> Keywords, string Text, int AutoMax = 0, List<int>? Auto = null,
    List<int>? Explosion = null, List<string>? RequiresAny = null, CloseCap? Close = null, HeavierCap? Heavier = null);
public sealed record MeleeClass(string DamageMax, int ApMax, DamageCap Legendary, string Text);
public sealed record ArmourLimits(List<int> Value, List<string> Keywords, int HeavyAt, string Text);
public sealed record CopyLimits(string Text, List<string> Kinds);
public sealed record FactionLimits(List<string> Sides, List<string> Rules);
public sealed record OpenBounds(List<int> Attributes, List<int> Move, List<int> Wounds, List<int> Size,
    List<int> ShortRange, List<int> Ap, List<int> Auto, List<int> Explosion, List<int> Armour);
public sealed record PackLimits(int Format, string IdPattern, string Text);
public sealed record BuildingContent(string Version, List<BuildingMode> Modes, List<string> DamageSteps,
    List<BuildingTier> Tiers, TroopLimits TroopLimits, List<WeaponClass> WeaponClasses,
    MeleeClass MeleeClass, ArmourLimits Armour, CopyLimits Copies, FactionLimits Faction,
    OpenBounds OpenBounds, PackLimits Pack,
    // Builder help (app task 32): one line per field, and the guide page's address relative to the site.
    string? GuideUrl = null, Dictionary<string, string>? FieldHelp = null);
