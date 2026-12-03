using System.Text.Json;
using System.Text.RegularExpressions;
using Imperator.Core.Forces;

namespace Imperator.Core.Campaigns;

public sealed record ArcSoldier(string Name, string Troop, string? Fireteam, string Status, int Xp,
    int MissionsOut, Dictionary<string, int?> Attributes, Dictionary<string, int> Skills,
    string Rank, List<ArcInjury> Injuries, List<ArcAdvance> Advances, string? ReplacedStatus = null);
public sealed record ArcInjury(int A, int B, List<CampaignInjuryModifierDef> Modifiers, int Total,
    string Id, string Text, int? AttributeRoll, string? Attribute);
public sealed record ArcAdvance(int Roll, string Choice, string Text);
public sealed record AdvanceOption(string Id, string Text);
public sealed record PendingAdvance(string Soldier, int Roll, List<AdvanceOption> Options);
public sealed record ArcBrief(string Label, string MissionId, string Title, CampaignEffects Effects, int Tv, int Models);
public sealed record ArcFate(string Soldier, bool Down = false, bool Dead = false, bool Captured = false,
    bool BleedingOrCritical = false, bool Medic = false, bool Objective = false, bool EnemyDown = false);
public sealed record ArcReport(string Label, string Grade, string Report, string Next, CampaignEffects Effects,
    int Seed, List<ArcFate> Fates, string? Citation, string? CitationDeed);
public sealed record ArcExperience(string Soldier, int Amount, List<string> Reasons, ArcSoldier Updated);
public sealed record ArcResult(string Grade, string Text);
public sealed record ArcDeployment(List<string> Soldiers, ForcePlan Plan, int Tv, int Models);
public sealed record ShortArcState(string DefinitionId, string ContentVersion, string Faction, string ForceSelection,
    string Phase, string Next, CampaignEffects Effects, List<ArcSoldier> Roster, List<ArcReport> History,
    ArcBrief? Brief, ArcDeployment? Deployment, List<ArcExperience> Experience, List<PendingAdvance> Pending,
    PendingAdvance? LastAdvance, ArcResult? Result, List<ForceTeam>? Teams = null);
public sealed record ArcSelection(string Name, string Troop, string? Fireteam);
public sealed record ArcDeployRequest(List<ArcSelection> Soldiers, List<ForceTeam> Fireteams);
public sealed record ArcReportRequest(string Grade, List<ArcFate> Fates, string? Citation, string? CitationDeed, int Seed);
public sealed record ArcReplaceRequest(string Soldier, string Name, string Troop);
public sealed record ArcAdvanceRequest(string Soldier, string Choice);

/// <summary>The command side reads authored rules. The event side only reads recorded outcomes, never rules or RNG.</summary>
public sealed class ShortArc(ContentSet content, CampaignDefinitions definitions)
{
    private sealed record InjuryData(ArcSoldier Updated, ArcInjury? Injury);
    private sealed record AdvanceData(PendingAdvance Pending, ArcSoldier? Updated);
    private sealed record ReplacementData(ArcSoldier Previous, ArcSoldier Replacement);
    private sealed record ChoiceData(ArcSoldier Updated, string Choice, List<PendingAdvance> Pending);
    private sealed class Changes(SoloCampaignState state)
    {
        public SoloCampaignState State { get; private set; } = state;
        public List<SoloCampaignEvent> Events { get; } = [];
        public ShortArcState Arc => State.Arc ?? throw new ArgumentException("Start the arc first.");
        public void Emit<T>(string type, T data)
        {
            var e = new SoloCampaignEvent(State.Version + 1, type, JsonSerializer.Serialize(data), SoloCampaignLifecycle.SchemaVersions[type]);
            State = SoloCampaignLifecycle.Apply(State, e);
            Events.Add(e);
        }
    }
    private static T Read<T>(SoloCampaignEvent e) => JsonSerializer.Deserialize<T>(e.Payload)
        ?? throw new JsonException("Missing event data.");
    private static List<ArcSoldier> Update(List<ArcSoldier> roster, ArcSoldier soldier) =>
        roster.Select(s => s.Name == soldier.Name ? soldier : s).ToList();
    internal static SoloCampaignState Apply(SoloCampaignState state, SoloCampaignEvent e)
    {
        if (e.Type == "CampaignStarted")
            return state with { Version = e.Sequence, Arc = Read<ShortArcState>(e) };
        var a = state.Arc ?? throw new InvalidOperationException("Arc has not started.");
        var next = e.Type switch
        {
            "SoldierEnlisted" => a with { Roster = [.. a.Roster, Read<ArcSoldier>(e)] },
            "MissionBriefed" => a with { Phase = "briefed", Brief = Read<ArcBrief>(e), Deployment = null, Experience = [], LastAdvance = null },
            "ForceDeployed" => Deployed(a, Read<ArcDeployment>(e)),
            "MissionReported" => Reported(a, Read<ArcReport>(e)),
            "InjuriesRolled" => a with { Roster = Update(a.Roster, Read<InjuryData>(e).Updated) },
            "SoldierRecovered" => a with { Roster = Update(a.Roster, Read<ArcSoldier>(e)) },
            "ExperienceAwarded" => Experienced(a, Read<ArcExperience>(e)),
            "AdvanceRolled" => Advanced(a, Read<AdvanceData>(e)),
            "AdvanceChosen" => Chosen(a, Read<ChoiceData>(e)),
            "SoldierReplaced" => Replaced(a, Read<ReplacementData>(e)),
            "ArcEnded" => a with { Phase = "ended", Result = Read<ArcResult>(e) },
            _ => throw new InvalidOperationException($"Unsupported arc event '{e.Type}'.")
        };
        return state with { Version = e.Sequence, Arc = next };
    }
    private static ShortArcState Deployed(ShortArcState a, ArcDeployment d) => a with
    { Phase = "deployed", Deployment = d, Teams = [.. (a.Teams ?? []), .. d.Plan.Fireteams.Where(t => !(a.Teams ?? []).Any(p => p.Id == t.Id))] };
    private static ShortArcState Reported(ShortArcState a, ArcReport r) => a with
    { Phase = "reported", History = [.. a.History, r], Next = r.Next, Effects = r.Effects };
    private static ShortArcState Experienced(ShortArcState a, ArcExperience x) => a with
    { Roster = Update(a.Roster, x.Updated), Experience = [.. a.Experience, x] };
    private static ShortArcState Advanced(ShortArcState a, AdvanceData x) => a with
    { Roster = x.Updated is null ? a.Roster : Update(a.Roster, x.Updated), LastAdvance = x.Pending,
        Pending = x.Updated is null ? [.. a.Pending, x.Pending] : a.Pending };
    private static ShortArcState Chosen(ShortArcState a, ChoiceData x) => a with
    { Roster = Update(a.Roster, x.Updated), Pending = x.Pending };
    private static ShortArcState Replaced(ShortArcState a, ReplacementData x) => a with
    { Roster = [.. Update(a.Roster, x.Previous), x.Replacement] };

    private static void Require(bool valid, string message) { if (!valid) throw new ArgumentException(message); }
    private CampaignDefinition Definition(ShortArcState a) => definitions.Get(a.DefinitionId);
    private TroopDef Troop(string id) => content.Troops.Troops.FirstOrDefault(t => t.Id == id)
        ?? throw new ArgumentException($"Unknown troop '{id}'.");
    private static ArcSoldier Find(ShortArcState a, string name) => a.Roster.SingleOrDefault(s => s.Name == name)
        ?? throw new ArgumentException($"Unknown soldier '{name}'.");
    private ArcSoldier NewSoldier(ShortArcState a, ArcSelection s)
    {
        var name = SoloCampaignLifecycle.ValidName(s.Name);
        Require(a.Roster.All(x => x.Name != name), "Soldier names must be unique.");
        var t = Troop(s.Troop);
        Require(t.Faction == a.Faction, "Soldier must belong to the arc faction.");
        var stats = t.Stats;
        return new(name, t.Id, s.Fireteam, "fit", 0, 0,
            new() { ["Move"] = stats.Move, ["Shoot"] = stats.Shoot, ["Fight"] = stats.Fight,
                ["Physique"] = stats.Physique, ["Nerve"] = stats.Nerve, ["Tech"] = stats.Tech },
            new(t.Skills), t.Rank, [], []);
    }

    public IReadOnlyList<SoloCampaignEvent> DecideStart(SoloCampaignState state, string definitionId, string? selection)
    {
        Require(state.Arc is null, "Campaign already started.");
        Require(definitions.TryGet(definitionId, out var d) && d.IsBespoke && d.Format == "short_arc", "Choose a bespoke short arc.");
        var setting = selection ?? d.ForceSelection;
        Require(content.Campaign.ForceSelection.Any(s => s.Id == setting), "Unknown force selection.");
        var c = new Changes(state);
        c.Emit("CampaignStarted", new ShortArcState(d.Id, state.ContentVersion, d.Faction, setting,
            "hub", d.Start!, new(), [], [], null, null, [], [], null, null));
        return c.Events;
    }
    public IReadOnlyList<SoloCampaignEvent> DecideBrief(SoloCampaignState state)
    {
        var c = new Changes(state); var a = c.Arc;
        Require(a.Phase is "hub" or "reported" && a.Pending.Count == 0 && a.Next != CampaignDefinitions.End, "Cannot brief now.");
        var m = Definition(a).Mission(a.Next).Mission!;
        var limit = m.ForceLimit ?? throw new ArgumentException("Mission has no force limit.");
        c.Emit("MissionBriefed", new ArcBrief(a.Next, m.Id, m.Title, a.Effects, limit.Tv + (a.Effects.ForceTv ?? 0), limit.Models));
        return c.Events;
    }
    public IReadOnlyList<SoloCampaignEvent> DecideDeploy(SoloCampaignState state, ArcDeployRequest request)
    {
        var c = new Changes(state); var a = c.Arc;
        Require(a.Phase == "briefed", "Brief the mission first.");
        Require(request.Soldiers is { Count: > 0 } && request.Fireteams is not null, "Select a force.");
        Require(request.Soldiers!.Select(s => s.Name).Distinct().Count() == request.Soldiers.Count, "Duplicate soldier.");
        var soldierList = new List<ArcSoldier>();
        foreach (var s in request.Soldiers)
        {
            Require(!string.IsNullOrWhiteSpace(s.Name) && s.Name == s.Name.Trim(), "Use a trimmed soldier name.");
            var existing = c.Arc.Roster.SingleOrDefault(x => x.Name == s.Name);
            if (existing is null)
            {
                var enlisted = NewSoldier(c.Arc, s);
                c.Emit("SoldierEnlisted", enlisted);
                soldierList.Add(enlisted);
            }
            else
            {
                Require(existing.Status == "fit" && existing.MissionsOut == 0 && existing.Troop == s.Troop, $"{s.Name} cannot deploy.");
                Require(a.ForceSelection == "soldier" || existing.Fireteam == s.Fireteam, $"{s.Name} belongs to another fireteam.");
                if (existing.Fireteam != s.Fireteam)
                {
                    existing = existing with { Fireteam = s.Fireteam };
                    c.Emit("SoldierRecovered", existing);
                }
                soldierList.Add(existing);
            }
        }
        var ordinary = soldierList.Where(s => Troop(s.Troop).Class != "character").ToList();
        var characters = soldierList.Except(ordinary).Select(s => new ForceCharacter(s.Troop, s.Fireteam)).ToList();
        var teams = new List<ForceTeam>(); var soldiers = new List<ForceSoldier>();
        if (a.ForceSelection == "fireteam")
        {
            Require(ordinary.All(s => !string.IsNullOrWhiteSpace(s.Fireteam)), "Every soldier needs a fireteam.");
            foreach (var group in ordinary.GroupBy(s => s.Fireteam!))
            {
                var requested = request.Fireteams!.Where(t => t.Id == group.Key).ToList();
                Require(requested.Count == 1, $"Specify the fireteam type for {group.Key}.");
                var team = requested.Single();
                var previousTeam = a.Teams?.SingleOrDefault(t => t.Id == team.Id);
                Require(previousTeam is null || previousTeam.Type == team.Type && previousTeam.Standard == team.Standard, "Existing fireteam type cannot change.");
                var slots = group.GroupBy(s => s.Troop).Select(g => new ForceSlot(g.Key, g.Count())).ToList();
                var prior = a.Roster.Where(s => s.Fireteam == group.Key && Troop(s.Troop).Class != "character" && s.Status != "replaced").ToList();
                if (prior.Count > 0)
                {
                    Require(group.Count() >= (prior.Count + 1) / 2, $"{group.Key}: field at least half its slots.");
                    Require(!prior.Any(s => Troop(s.Troop).Class == "leader") || group.Any(s => Troop(s.Troop).Class == "leader")
                        || characters.Any(x => x.Joins == group.Key && Troop(x.Troop).Skills.ContainsKey("leader")), $"{group.Key}: field its Leader.");
                    Require(group.All(s => prior.Any(p => p.Name == s.Name)), "Existing fireteam slots must be filled by replacement.");
                }
                else if (team.Standard is not null)
                {
                    var standard = Fireteams.Reference(content).Fireteams.SingleOrDefault(t => t.Id == team.Standard);
                    Require(standard is not null && standard.Faction == a.Faction && standard.Type == team.Type
                        && standard.Models.Sum(x => x.Count) == group.Count()
                        && standard.Models.All(x => slots.Any(y => y.Troop == x.Troop && y.Count == x.Count)), "New standard fireteams join whole.");
                }
                teams.Add(team with { Slots = slots });
            }
        }
        else
        {
            foreach (var s in ordinary)
            {
                Require(int.TryParse(s.Fireteam, out var group) && group > 0, "Assign each soldier to a numbered fireteam.");
                soldiers.Add(new ForceSoldier(s.Troop, group));
            }
        }
        var b = a.Brief!;
        var plan = new ForcePlan(state.Name, a.Faction, a.ForceSelection, "mission", b.MissionId, b.Tv, b.Models, teams, characters, soldiers);
        var result = new ForceCheck(content).Check(plan);
        Require(result.Findings.Count == 0, string.Join(" ", result.Findings.Select(x => x.Message)));
        c.Emit("ForceDeployed", new ArcDeployment(soldierList.Select(s => s.Name).ToList(), plan, result.Tv, result.Models));
        return c.Events;
    }

    public IReadOnlyList<SoloCampaignEvent> DecideReport(SoloCampaignState state, ArcReportRequest request)
    {
        var c = new Changes(state); var a = c.Arc;
        Require(a.Phase == "deployed", "Deploy before reporting.");
        Require(CampaignDefinitions.Grades.Contains(request.Grade), "Unknown grade.");
        Require(request.Fates is not null && request.Fates.Select(f => f.Soldier).Order().SequenceEqual(a.Deployment!.Soldiers.Order()), "Report each deployed soldier once.");
        Require(request.Citation is not null && a.Deployment!.Soldiers.Contains(request.Citation) && !string.IsNullOrWhiteSpace(request.CitationDeed), "Choose one citation and record the deed.");
        Require(request.Fates!.All(f => !(f.Dead && f.Captured) && (!f.Captured || f.Down)), "Captured soldiers must be Down and alive.");
        var branch = Definition(a).Mission(a.Brief!.Label).Mission!.Next!.Single(n => n.Grade == request.Grade);
        c.Emit("MissionReported", new ArcReport(a.Brief.Label, request.Grade, branch.Report, branch.To, branch.Effects ?? new(),
            request.Seed, request.Fates!, request.Citation, request.CitationDeed));
        foreach (var s in a.Roster.Where(s => s.MissionsOut > 0 && s.Status == "injured"))
            c.Emit("SoldierRecovered", s with { MissionsOut = s.MissionsOut - 1, Status = s.MissionsOut == 1 ? "fit" : "injured" });
        var rng = new Rng(request.Seed);
        var rules = content.Campaign;
        foreach (var name in a.Deployment!.Soldiers)
        {
            var f = request.Fates!.Single(x => x.Soldier == name);
            var s = Find(c.Arc, name);
            ArcInjury? injury = null;
            int bonus = 0;
            if (f.Dead || f.Captured)
                s = s with { Status = f.Dead ? "dead" : "captured" };
            else if (f.Down)
            {
                var (die1, die2) = rng.TwoD6();
                var modifiers = rules.InjuryModifiers.Where(m => (f.BleedingOrCritical && m.Text.Contains("Bleeding")) || (f.Medic && m.Text.StartsWith("A Medic action"))).ToList();
                int total = die1 + die2 + modifiers.Sum(m => m.Value);
                var row = rules.Injuries.Single(r => r.Roll.Contains(Math.Clamp(total, rules.Injuries.Min(x => x.Roll.Lo), rules.Injuries.Max(x => x.Roll.Hi))));
                int? attributeRoll = null; string? attribute = null;
                if (row.Id == "crippled")
                {
                    attributeRoll = rng.D(6);
                    var match = Regex.Match(row.Text, $@"\b{attributeRoll} (\w+)");
                    attribute = match.Groups[1].Value;
                    var stats = new Dictionary<string, int?>(s.Attributes);
                    stats[attribute] = stats[attribute] is int v ? Math.Max(0, v - 1) : null;
                    s = s with { Attributes = stats };
                }
                injury = new(die1, die2, modifiers, total, row.Id, row.Text, attributeRoll, attribute);
                s = s with { Injuries = [.. s.Injuries, injury], MissionsOut = row.Out ?? 0,
                    Status = row.Id == "dies" ? "dead" : row.Out > 0 ? "injured" : "fit" };
                if (row.Id == "close_call") bonus = int.Parse(Regex.Match(row.Text, @"\+(\d+) XP").Groups[1].Value);
            }
            if (f.Dead || f.Captured || injury is not null)
                c.Emit("InjuriesRolled", new InjuryData(s, injury));
            var xp = rules.Xp.Where(x => x.Text.StartsWith("Deployed") ||
                (f.Objective && x.Text.StartsWith("Did")) || (f.EnemyDown && x.Text.StartsWith("Put")) ||
                (request.Grade == "Decisive" && x.Text.Contains("graded Decisive")) ||
                (name == request.Citation && x.Text.StartsWith("The citation"))).ToList();
            int amount = xp.Sum(x => x.Amount) + bonus;
            int prior = s.Xp;
            s = s with { Xp = prior + amount };
            c.Emit("ExperienceAwarded", new ArcExperience(name, amount, [.. xp.Select(x => x.Text), .. (bonus > 0 ? new[] { injury!.Text } : [])], s));
            if (s.Status is "dead" or "captured") continue;
            // Record every threshold roll, even if a previous roll awaits the player’s choice.
            for (int i = prior / rules.Advances.Every; i < s.Xp / rules.Advances.Every; i++)
            {
                s = Find(c.Arc, name);
                int roll = rng.D(6);
                var options = AdvanceOptions(s, roll);
                var pending = new PendingAdvance(name, roll, options);
                Require(options.Count > 0, "No legal advance remains.");
                c.Emit("AdvanceRolled", new AdvanceData(pending, options.Count == 1 && !c.Arc.Pending.Any(p => p.Soldier == name) ? Award(s, pending, options[0]) : null));
            }
        }
        EndIfReady(c);
        return c.Events;
    }
    private List<AdvanceOption> AdvanceOptions(ArcSoldier s, int roll)
    {
        var rules = content.Campaign.Advances;
        var rows = rules.Table.Where(r => r.Roll.Lo < rules.Table.Max(x => x.Roll.Hi)).ToList();
        List<AdvanceOption> Options(CampaignAdvanceRowDef row)
        {
            var options = new List<AdvanceOption>();
            var m = Regex.Match(row.Text, @"\+1 (\w+) \((\d+) at most");
            if (m.Success && s.Attributes.GetValueOrDefault(m.Groups[1].Value) is int value && value < int.Parse(m.Groups[2].Value))
                options.Add(new(m.Groups[1].Value, row.Text));
            if (row.Text.Contains("Move (once per soldier)") && !s.Advances.Any(x => x.Choice == "Move"))
                options.Add(new("Move", row.Text));
            return options;
        }
        var current = rows.FirstOrDefault(r => r.Roll.Contains(roll));
        var selected = current is null ? [] : Options(current);
        if (selected.Count > 0) return selected;
        var all = rows.SelectMany(Options).ToList();
        if (current is null)
            foreach (var id in rules.Skills)
            {
                var skill = content.Skills.Skills.Single(x => x.Id == id);
                if (s.Skills.GetValueOrDefault(id) < skill.Levels.Count)
                    all.Add(new(id, skill.Levels[s.Skills.GetValueOrDefault(id)]));
            }
        return all;
    }
    private ArcSoldier Award(ArcSoldier s, PendingAdvance p, AdvanceOption option)
    {
        var stats = new Dictionary<string, int?>(s.Attributes);
        var skills = new Dictionary<string, int>(s.Skills);
        if (stats.ContainsKey(option.Id)) stats[option.Id]++;
        else skills[option.Id] = skills.GetValueOrDefault(option.Id) + 1;
        var advances = s.Advances.Append(new ArcAdvance(p.Roll, option.Id, option.Text)).ToList();
        var rank = s.Rank;
        var rule = content.Campaign.Advances.Text.Single(t => t.StartsWith("Rank follows"));
        foreach (Match m in Regex.Matches(rule, @"(?:a |A )?(Regular|Green) (?:soldier )?becomes (?:a |an )?(Veteran|Regular) at (\d+)|an (Elite) at (\d+)"))
        {
            if (m.Groups[4].Success && rank is "regular" or "veteran" && advances.Count >= int.Parse(m.Groups[5].Value)) rank = m.Groups[4].Value.ToLowerInvariant();
            else if (m.Groups[1].Success && rank.Equals(m.Groups[1].Value, StringComparison.OrdinalIgnoreCase) && advances.Count >= int.Parse(m.Groups[3].Value))
                rank = m.Groups[2].Value.ToLowerInvariant();
        }
        return s with { Attributes = stats, Skills = skills, Advances = advances, Rank = rank };
    }
    public IReadOnlyList<SoloCampaignEvent> DecideAdvance(SoloCampaignState state, ArcAdvanceRequest request)
    {
        var c = new Changes(state);
        Require(c.Arc.Phase == "reported", "No advances to choose now.");
        var p = c.Arc.Pending.FirstOrDefault(x => x.Soldier == request.Soldier) ?? throw new ArgumentException("No pending advance.");
        var option = p.Options.FirstOrDefault(x => x.Id == request.Choice) ?? throw new ArgumentException("Choose a legal advance.");
        var updated = Award(Find(c.Arc, p.Soldier), p, option);
        var remaining = c.Arc.Pending.SkipWhile(x => x != p).Skip(1).Concat(c.Arc.Pending.TakeWhile(x => x != p)).ToList();
        remaining = remaining.Select(x => x.Soldier == p.Soldier ? x with { Options = AdvanceOptions(updated, x.Roll) } : x).ToList();
        c.Emit("AdvanceChosen", new ChoiceData(updated, option.Id, remaining));
        EndIfReady(c);
        return c.Events;
    }
    public IReadOnlyList<SoloCampaignEvent> DecideReplace(SoloCampaignState state, ArcReplaceRequest request)
    {
        var c = new Changes(state); var a = c.Arc;
        Require(a.Phase is "reported" or "briefed", "Replace between missions.");
        var s = Find(a, request.Soldier);
        Require(s.Status is "dead" or "captured" or "injured" && Troop(s.Troop).Class != "character" && s.Troop == request.Troop,
            "Only an unavailable non-character may be replaced by the same profile.");
        Require(!a.Pending.Any(p => p.Soldier == s.Name), "Choose the advance before replacing.");
        var replacement = NewSoldier(a, new(request.Name, request.Troop, s.Fireteam));
        // Keep the original casualty visible in the honour roll and retain their history.
        c.Emit("SoldierReplaced", new ReplacementData(s with { Status = "replaced", ReplacedStatus = s.Status }, replacement));
        return c.Events;
    }
    private void EndIfReady(Changes c)
    {
        var a = c.Arc;
        if (a.Next != CampaignDefinitions.End || a.Pending.Count > 0) return;
        Require(a.History.Count == content.Campaign.ShortArc.Missions, "Unexpected arc length.");
        var grades = CampaignDefinitions.Grades.ToList();
        var prior = a.History.Take(a.History.Count - 1).ToList();
        int index = grades.IndexOf(a.History.Last().Grade);
        if (prior.All(x => x.Grade == grades[0])) index--;
        else if (prior.Any(x => x.Grade == grades[^1])) index++;
        var grade = grades[Math.Clamp(index, 0, grades.Count - 1)];
        c.Emit("ArcEnded", new ArcResult(grade, Definition(a).Results!.Single(r => r.Grade == grade).Text));
    }
}
