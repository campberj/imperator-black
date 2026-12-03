using System.Text.Json;
using Imperator.Api;
using Imperator.Api.Data;
using Imperator.Core;
using Imperator.Core.Land;
using Imperator.Core.Layouts;
using Imperator.Core.Missions;
using Imperator.Core.Values;
using Imperator.Core.Forces;
using Imperator.Core.Packs;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Net.Http.Headers;

var builder = WebApplication.CreateBuilder(args);

// Content is validated at startup so the API never serves a broken content.json.
var contentPath = builder.Configuration["Content:Path"] ?? ContentSet.FindDefaultPath(builder.Environment.ContentRootPath);
var content = ContentFile.Load(contentPath, builder.Configuration["Content:CampaignsPath"]);
builder.Services.AddSingleton(content);

builder.Services.AddDbContext<ImperatorDb>(o => o
    .UseNpgsql(builder.Configuration.GetConnectionString("Imperator"))
    .UseSnakeCaseNamingConvention());
builder.Services.AddHealthChecks().AddDbContextCheck<ImperatorDb>("database");

var app = builder.Build();

app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = (ctx, report) => ctx.Response.WriteAsJsonAsync(new
    {
        status = report.Status.ToString(),
        contentVersion = content.Version,
        checks = report.Entries.ToDictionary(e => e.Key, e => e.Value.Status.ToString()),
    }),
});

app.MapGet("/content", (HttpContext ctx) =>
{
    ctx.Response.Headers.ETag = content.ETag;
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    var etag = EntityTagHeaderValue.Parse(content.ETag);
    if (ctx.Request.GetTypedHeaders().IfNoneMatch.Any(t => t.Equals(EntityTagHeaderValue.Any) || t.Compare(etag, useStrongComparison: false)))
        return Results.StatusCode(StatusCodes.Status304NotModified);
    return Results.Bytes(content.Json, "application/json");
});

// Generated boards use the scenario format's names (snake_case, nulls left out), as in docs/scenarios/.
var deckJson = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
};

app.MapGet("/fireteams", (HttpContext ctx) =>
{
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(Fireteams.Reference(content.Set), deckJson);
});

app.MapPost("/forces/check", (HttpContext ctx, ForcePlan plan) =>
{
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(new ForceCheck(content.Set).Check(plan), deckJson);
});

app.MapPost("/packs/check", (HttpContext ctx, JsonElement body) =>
{
    try
    {
        var pack = Pack.Parse(body.GetRawText());
        ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
        return Results.Json(new PackChecker(content.Set).Check(pack), deckJson);
    }
    catch (JsonException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapGet("/values", (HttpContext ctx) =>
{
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(new TroopValueCalculator(content.Set).AllTroops(), deckJson);
});

app.MapGet("/decks/{vessel}", (HttpContext ctx, string vessel, int? seed) =>
{
    var vessels = content.Set.Layouts.Vessels.Select(v => v.Id).ToList();
    if (!vessels.Contains(vessel))
        return Results.Problem($"Unknown vessel '{vessel}'. Vessels: {string.Join(", ", vessels)}.", statusCode: StatusCodes.Status404NotFound);
    if (seed is null)
        return Results.Problem($"A seed is required, e.g. /decks/{vessel}?seed=7. The same seed and content version always give the same deck.",
            statusCode: StatusCodes.Status400BadRequest);
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(DeckGenerator.Generate(content.Set, vessel, seed.Value).Deck, deckJson);
});

app.MapGet("/land/{environment}", (HttpContext ctx, string environment, int? seed, string? size) =>
{
    var environments = content.Set.Terrain.Environments.Select(e => e.Id).ToList();
    if (!environments.Contains(environment))
        return Results.Problem($"Unknown environment '{environment}'. Environments: {string.Join(", ", environments)}.", statusCode: StatusCodes.Status404NotFound);
    size ??= "small";
    if (!LandTableGenerator.BoardSides.ContainsKey(size))
        return Results.Problem($"Unknown size '{size}'. Sizes: {string.Join(", ", LandTableGenerator.BoardSides.Keys)}.", statusCode: StatusCodes.Status400BadRequest);
    if (seed is null)
        return Results.Problem($"A seed is required, e.g. /land/{environment}?size={size}&seed=7. The same seed and content version always give the same table.",
            statusCode: StatusCodes.Status400BadRequest);
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(LandTableGenerator.Generate(content.Set, environment, size, seed.Value), deckJson);
});

app.MapGet("/missions", (HttpContext ctx, string? setting, int? seed, string? mission, int? tier, string? vessel, string? environment, string? size, string? opposition) =>
{
    var c = content.Set;
    IResult Bad(string what, string value, IEnumerable<string> allowed) =>
        Results.Problem($"Unknown {what} '{value}'. {char.ToUpperInvariant(what[0])}{what[1..]}s: {string.Join(", ", allowed)}.", statusCode: StatusCodes.Status400BadRequest);
    if (setting is null || !MissionGenerator.Settings.Contains(setting)) return Bad("setting", setting ?? "", MissionGenerator.Settings);
    if (seed is null)
        return Results.Problem($"A seed is required, e.g. /missions?setting={setting}&seed=7. The same request and content version always give the same mission.",
            statusCode: StatusCodes.Status400BadRequest);
    if (mission is not null && c.Missions.Missions.All(m => m.Id != mission)) return Bad("mission", mission, c.Missions.Missions.Select(m => m.Id));
    if (opposition is not null && (c.Missions.Oppositions ?? []).All(o => o.Id != opposition))
        return Bad("opposition", opposition, (c.Missions.Oppositions ?? []).Select(o => o.Id));
    if (tier is not null && c.Missions.Tiers.All(t => t.Tier != tier)) return Bad("tier", tier.ToString()!, c.Missions.Tiers.Select(t => t.Tier.ToString()));
    if (vessel is not null && c.Layouts.Vessels.All(v => v.Id != vessel)) return Bad("vessel", vessel, c.Layouts.Vessels.Select(v => v.Id));
    if (environment is not null && c.Terrain.Environments.All(e => e.Id != environment)) return Bad("environment", environment, c.Terrain.Environments.Select(e => e.Id));
    size ??= "small";
    if (c.Missions.Clock.Sizes.All(z => z.Id != size)) return Bad("size", size, c.Missions.Clock.Sizes.Select(z => z.Id));
    if (setting == "ship" && size != "small")
        return Results.Problem("Decks are small missions (chapter 11 boards hold up to 8 a side).", statusCode: StatusCodes.Status400BadRequest);
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(MissionGenerator.Generate(c, new MissionRequest(setting, seed.Value, mission, tier, vessel, environment, size, opposition)), deckJson);
});

// Campaign definitions (decision 7.16): bespoke and procedural campaigns, as compiled into campaigns.json.
app.MapGet("/campaign-definitions", (HttpContext ctx) =>
{
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    return Results.Json(content.Campaigns.All.Select(d =>
        new CampaignDefinitionSummary(d.Id, d.Name, d.Source, d.Format, d.Faction, d.Opposition)), deckJson);
});

app.MapGet("/campaign-definitions/{id}", (HttpContext ctx, string id) =>
{
    if (!content.Campaigns.TryGet(id, out _))
        return Results.Problem($"Unknown campaign definition '{id}'. Definitions: {string.Join(", ", content.Campaigns.All.Select(d => d.Id))}.",
            statusCode: StatusCodes.Status404NotFound);
    ctx.Response.Headers["Imperator-Content-Version"] = content.Version;
    var body = System.Text.Json.Nodes.JsonObject.Create(content.Campaigns.Json(id))!.DeepClone().AsObject();
    body["content_version"] = content.Version;
    return Results.Json(body, deckJson);
});

// No authentication exists yet: S1 campaign saves are deliberately available only in Development.
if (app.Environment.IsDevelopment()) app.MapSoloCampaigns();

app.Run();

// Exposed for WebApplicationFactory in Imperator.Api.Tests.
public partial class Program;

// Opposition null means the default tiers, so it is written even when null.
internal sealed record CampaignDefinitionSummary(string Id, string Name, string Source, string Format, string Faction,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.Never)]
    string? Opposition);
