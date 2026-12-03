using System.Text.Json;
using Imperator.Core.Campaigns;
using Imperator.Core.Forces;

namespace Imperator.Core.Tests;

public sealed class ShortArcTests
{
    private static readonly ContentSet Content = TestContent.Set;
    private static readonly CampaignDefinitions Defs = CampaignDefinitions.LoadDefault(Content);
    private static readonly ShortArc Engine = new(Content, Defs);
    private static ArcSelection Select(string name) => new(name, "rep_clone_trooper", "1");

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void FoundryMoonWorkedExample(bool success)
    {
        // Ch14: three missions; both decisive improves finale Marginal to Decisive;
        // either Failure worsens a Decisive finale to Marginal. A 2B Failure costs 65 TV.
        // Every deployed soldier gets XP; +1 each for objective, enemy Down, decisive and citation.
        // Seed 1 rolls 2+1 (or 1+3 after A’s advance); Medic +1 => 4 or 5, severe (out 2 missions).
        var events = new List<SoloCampaignEvent> { SoloCampaignLifecycle.DecideCreate(Guid.NewGuid(), "Foundry Moon", Content.Core.Version) };
        SoloCampaignState State() => SoloCampaignLifecycle.Replay(events);
        void Add(IReadOnlyList<SoloCampaignEvent> e) => events.AddRange(e);
        void Brief() => Add(Engine.DecideBrief(State()));
        void Deploy(params string[] names) => Add(Engine.DecideDeploy(State(), new(names.Select(Select).ToList(), [])));
        void Report(string grade, int seed, params ArcFate[] fates)
        {
            Add(Engine.DecideReport(State(), new(grade, fates.ToList(), fates[0].Soldier, "Secured the extraction", seed)));
            while (State().Arc!.Pending.FirstOrDefault() is { } p)
                Add(Engine.DecideAdvance(State(), new(p.Soldier, p.Options[0].Id)));
        }

        Add(Engine.DecideStart(State(), "foundry-moon", "soldier"));
        Brief();
        Assert.Equal(325, State().Arc!.Brief!.Tv);
        Deploy("A", "B", "C");
        Report(success ? "Decisive" : "Failure", 1, new("A", Objective: true, EnemyDown: true), new("B", Down: true, Medic: true), new("C", Dead: true));
        var first = State().Arc!;
        Assert.Equal(success ? "2A" : "2B", first.Next);
        Assert.Equal(success ? "player" : null, first.Effects.Initiative);
        Assert.Equal(success ? 5 : 4, first.Roster.Single(s => s.Name == "A").Xp);
        var wounded = first.Roster.Single(s => s.Name == "B");
        Assert.Equal(success ? (1, 3, 5, "severe") : (2, 1, 4, "severe"), (wounded.Injuries[0].A, wounded.Injuries[0].B, wounded.Injuries[0].Total, wounded.Injuries[0].Id));
        Assert.Equal(2, wounded.MissionsOut);
        Assert.Equal("dead", first.Roster.Single(s => s.Name == "C").Status);
        Assert.Throws<ArgumentException>(() => Engine.DecideReplace(State(), new("C", "D", "rep_clone_heavy")));
        Add(Engine.DecideReplace(State(), new("C", "D", "rep_clone_trooper")));
        Assert.Equal(0, State().Arc!.Roster.Single(s => s.Name == "D").Xp);
        Brief();
        Assert.Throws<ArgumentException>(() => Engine.DecideDeploy(State(), new([Select("B")], [])));
        Deploy("A", "D");
        Report(success ? "Decisive" : "Failure", 7, new("A", EnemyDown: true), new("D"));
        Assert.Equal(1, State().Arc!.Roster.Single(s => s.Name == "B").MissionsOut);
        Brief();
        Assert.Equal("3", State().Arc!.Brief!.Label);
        Assert.Equal(success ? 450 : 385, State().Arc!.Brief!.Tv);
        Assert.Equal(success ? 2 : null, State().Arc!.Brief!.Effects.RemoveContacts);
        Assert.Equal(success ? null : 1, State().Arc!.Brief!.Effects.AlertStart);
        Deploy("A", "D");
        Report(success ? "Marginal" : "Decisive", 11, new("A"), new("D"));
        var final = State().Arc!;
        Assert.Equal("ended", final.Phase);
        Assert.Equal(success ? "Decisive" : "Marginal", final.Result!.Grade);
        Assert.Equal(success ? 11 : 10, final.Roster.Single(s => s.Name == "A").Xp);
        Assert.Equal(2, final.Roster.Single(s => s.Name == "A").Advances.Count);
        Assert.Equal("fit", final.Roster.Single(s => s.Name == "B").Status);
        Assert.Equal("dead", final.Roster.Single(s => s.Name == "C").ReplacedStatus);
        Assert.Equal(["1", success ? "2A" : "2B", "3"], final.History.Select(r => r.Label));
        Assert.All(final.History, x => Assert.NotEmpty(x.Report));
        Assert.Equal(JsonSerializer.Serialize(State()), JsonSerializer.Serialize(SoloCampaignLifecycle.Replay(events)));
        Assert.Equal("ArcEnded", events.Last().Type);
        Assert.All(events, e => Assert.Equal(1, e.SchemaVersion));
    }

    [Fact]
    public void FireteamMustJoinWholeAndCannotChangeProfile()
    {
        var state = SoloCampaignLifecycle.Replay([SoloCampaignLifecycle.DecideCreate(Guid.NewGuid(), "Foundry Moon", Content.Core.Version)]);
        foreach (var e in Engine.DecideStart(state, "foundry-moon", "fireteam")) state = SoloCampaignLifecycle.Apply(state, e);
        foreach (var e in Engine.DecideBrief(state)) state = SoloCampaignLifecycle.Apply(state, e);
        var team = new ForceTeam("alpha", "Alpha", "support", "clone_marksman_team", []);
        var a = new ArcSelection("A", "rep_clone_marksman", "alpha");
        Assert.Throws<ArgumentException>(() => Engine.DecideDeploy(state, new([a], [team])));
        var deployed = Engine.DecideDeploy(state, new([a, a with { Name = "B" }], [team]));
        foreach (var e in deployed) state = SoloCampaignLifecycle.Apply(state, e);
        Assert.Equal(2, state.Arc!.Deployment!.Models);
        Assert.Equal("deployed", state.Arc.Phase);
    }
}
