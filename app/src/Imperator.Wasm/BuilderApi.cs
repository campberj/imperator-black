using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.Json.Serialization;
using Imperator.Core;
using Imperator.Core.Forces;
using Imperator.Core.Packs;
using Imperator.Core.Values;

namespace Imperator.Wasm;

[SupportedOSPlatform("browser")]
public static partial class BuilderApi
{
    private static readonly Lazy<string> Json = new(() =>
    {
        using var stream = typeof(BuilderApi).Assembly.GetManifestResourceStream("content.json")
            ?? throw new InvalidOperationException("Embedded content.json missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    });
    private static readonly Lazy<ContentSet> Content = new(() => ContentSet.Parse(Json.Value));
    private static readonly Lazy<TroopValueCalculator> Values = new(() => new(Content.Value));
    private static readonly JsonSerializerOptions Output = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };
    private static readonly JsonSerializerOptions Input = new(JsonSerializerDefaults.Web);

    [JSExport]
    public static string ContentJson() => Json.Value;

    [JSExport]
    public static string ContentVersion() => Content.Value.Core.Version;

    [JSExport]
    public static string CheckPack(string json) => JsonSerializer.Serialize(new PackChecker(Content.Value).Check(Pack.Parse(json)), Output);

    [JSExport]
    public static string AllTroops() => JsonSerializer.Serialize(Values.Value.AllTroops(), Output);

    [JSExport]
    public static string PriceTroop(string id, string loadoutJson)
    {
        var loadout = JsonSerializer.Deserialize<Loadout>(loadoutJson, Input) ?? new();
        var result = Values.Value.CalculateParts(Content.Value.Troop(id), loadout.Weapon, loadout.Melee,
            loadout.Gear, loadout.Armour, loadout.Grenades);
        return JsonSerializer.Serialize(result, Output);
    }

    [JSExport]
    public static string CheckForce(string json) =>
        JsonSerializer.Serialize(new ForceCheck(Content.Value).Check(JsonSerializer.Deserialize<ForcePlan>(json, Input)
            ?? throw new JsonException("Expected a force plan.")), Output);

    [JSExport]
    public static string FireteamsReference() => JsonSerializer.Serialize(Fireteams.Reference(Content.Value), Output);

    private sealed record Loadout(string? Weapon = null, string? Melee = null, List<string>? Gear = null,
        string? Armour = null, List<string>? Grenades = null);
}
