# ADR-001: System Architecture

**Status:** Accepted (2026-10-20)

## Context

Imperator Black is a printed tabletop game first and a web application second. The proof of concept needs an app that generates ship layouts, missions, and enemy forces, and that tracks a solo campaign. Later, the app must host shared multiplayer campaigns on the internet.

Two risks drive this design:

1. **Drift between book and app.** If tables live in two places, the printed rules and the app will disagree within weeks.
2. **A rewrite at multiplayer time.** A single-user app built around "my campaign" will not stretch to shared campaigns without starting over.

## Decision

### 1. Monorepo

```
imperator-black/
├── docs/            Design docs, decision log, roadmap, ADRs, playtest logs
├── rules/           Rulebook chapters (Markdown) → built to PDF and web
├── content/         Game data (YAML) + JSON Schemas: weapons, armor, troop
│                    types, units, enemy profiles, behavior tables, mission
│                    tables, tile inventory, campaign tables
├── tools/           Dice/probability simulator, content validator,
│                    table renderer (content → Markdown tables for the book)
└── app/
    ├── src/Imperator.Core/     Pure C# game logic: content model, seeded RNG,
    │                           generators, campaign rules. No web dependencies.
    ├── src/Imperator.Api/      ASP.NET Core Web API, EF Core, PostgreSQL
    ├── tests/                  xUnit tests for Core
    └── web/                    React + TypeScript (Vite)
```

### 2. Content as data, single source of truth

Every table a player rolls on lives once, in `content/`. The rulebook's tables are **generated** from those files, and the app reads the same files. Paper play and app play always agree, and balance changes happen in one place. Content is versioned with the repo.

### 3. Seeded, reproducible generation

Every generated mission records a **seed and content version**. The same seed reproduces the same layout, mission, and enemies. This supports bug reports, sharing a mission with a friend, and auditable results in multiplayer.

### 4. Campaign state as an event log

Campaign changes are stored as an append-only sequence of events (`TaskingIssued`, `MissionGenerated`, `AfterActionReported`, `CasualtyResolved`, `UpgradePurchased`, …). Current state (roster, ship, sector) is derived from the events.

This gives a campaign history feed for free, makes disputes and corrections in shared campaigns tractable, and maps cleanly onto asynchronous multiplayer turns. It stays deliberately simple: one events table plus projection code in `Imperator.Core`, not a full event-sourcing framework.

### 5. Multiplayer-shaped from day one

`Campaign`, `Player`, and `CampaignMembership` (with a role such as Commander or Operator) exist in the schema from the PoC onward, even with one player. Authentication is deferred. Adding it later (ASP.NET Core Identity or an external OpenID Connect provider) is additive, not a rewrite.

### 6. Printable outputs

The generator produces a **printable mission briefing** and an **SVG map**. The map shows tile placements by size (6×6 / 6×3 / 3×3) on a 3" grid, doors and hatches, numbered token positions, objectives, and entry points. Only tiles listed in the owner's tile inventory (`content/tiles.yaml`) are used.

## Technology choices

| Layer | Choice | Why |
|-------|--------|-----|
| Game logic | C# (.NET 10, current LTS), class library | Strong typing suits rules logic; testable in isolation; matches existing C#/SQL experience |
| API | ASP.NET Core Web API + EF Core | Mature, fast, first-class auth story for later |
| Database | PostgreSQL | Free, cheap to host anywhere; EF Core makes it interchangeable with SQL Server if needed |
| Front end | React + TypeScript (Vite) | Ubiquitous, good SVG/print support |
| Content | YAML, compiled to JSON | Human-editable, diff-friendly; the compiled JSON is what .NET and the web app read, so neither needs a YAML library |
| Rulebook build | Markdown → PDF (Pandoc) and static site | Reuses the same Markdown; tables injected from content |
| Local dev | Docker Compose (Postgres) | One command to run |
| CI | GitHub Actions | Validate content, run tests, build rulebook |

Hosting is deferred to the multiplayer phase. Everything is containerizable, so any container host works.

## Consequences

- Two languages (C# and TypeScript). Accepted for the clean split between rules logic and UI.
- Content schema design is an early, important task (roadmap Phase 2).
- The PoC app is small: a generator and a campaign tracker. Most PoC effort goes into the rules, as it should.

## Amendments

**2026-10-20.** Content is compiled from YAML to `content/dist/content.json` by `tools/build_content.py`; `Imperator.Core` reads it with `System.Text.Json`. The combat simulator lives in `app/src/Imperator.Sim` and uses `Imperator.Core`, so the rules math exists once. Tests are a dependency-free console runner (`app/tests/Imperator.Core.Tests`) so they run without package downloads. CI (`.github/workflows/ci.yml`) checks that content JSON and rulebook tables are current and runs the tests.

**2026-10-20.** The console test runner is replaced by an xUnit v3 project at the same path, run with `dotnet test app/Imperator.slnx`. The statistical checks keep their fixed seeds and tolerances.

**2026-10-20.** API skeleton (`app/src/Imperator.Api`). EF Core with Npgsql and snake_case naming (`EFCore.NamingConventions`); PostgreSQL 18 via `docker-compose.yml` locally and as a CI service. The event log is `campaign_events` with a jsonb payload and a unique (campaign, sequence) index; append-only is enforced in `ImperatorDb.SaveChanges`, which refuses to update or delete events (corrections are new events). Membership roles are stored by name. `GET /content` serves the compiled `content.json` byte-for-byte after validating it with `ContentSet` at startup, with an `Imperator-Content-Version` header and an ETag; the API refuses to start on invalid content. `dotnet-ef` is a repo-local tool (`dotnet-tools.json`), and CI checks that migrations match the model and apply cleanly.

**2026-10-20.** Web skeleton (`app/web`): Vite + React + TypeScript from the current `create-vite` template, which lints with oxlint. Tests use Vitest with jsdom and Testing Library. In development, the Vite server proxies `/content` and `/health` to the API (`IMPERATOR_API` overrides the address), so the browser talks to one origin and the API needs no CORS yet. Types for the content JSON are hand-written for the fields the page reads; generate them from the C# records if they grow.

**2026-10-21.** Deck generator (`Imperator.Core/Layouts`): a port of `tools/generate_layout.py`, the chapter 11 reference, seeded through `Rng`. .NET's and Python's random streams differ, so the two match statistically, not seed for seed: `tools/layout_reference.py` measures the Python generator over 2,000 seeds per vessel into a test fixture (CI checks it is current), and the Core tests hold the C# generator to it within small tolerances. `ContentValidator` now also runs the generator check (200 decks per vessel, connected and within the tile inventory). `GET /decks/{vessel}?seed=N` serves a deck in the scenario format of `docs/scenarios/decks/` (snake_case, nulls left out), with its seed and content version; the seed is required. The deck also carries its graph (every tile link, with its door if any; the spine; the heart; the hazard id) so the mission generator can route over it (`Deck.RouteFrom`, tile steps as in `tools/generate_mission.py`).

**2026-10-22.** Land table generator (`Imperator.Core/Land`): a port of `Mission.build_land` in `tools/generate_mission.py` (chapter 12). It takes an `Rng` and a roll log, so the mission generator rolls the table on its own stream; `GET /land/{environment}?size=…&seed=N` uses `new Rng(seed)`. The drawing class of each terrain type (`DRAW` in the reference) is ported with it so the output keeps the scenario format; it is presentation, not a rule. Python and .NET random streams differ, so the port is checked by its invariants (no line of three empty sectors, every piece inside its sector) and against the reference's statistics (pieces per table within 0.05; density-check fills within sampling noise of the exact value). In the web app, one `BoardMap` component draws decks, land tables and missions.

**2026-10-22.** Mission generator (`Imperator.Core/Missions`): a port of `tools/generate_mission.py` (chapter 13) in the paper order. Its stream is seeded from the key `mission-{setting}-{seed}` as the reference does, hashed with FNV-1a (`Rng.FromKey`) because .NET's string hashes vary by process; a ship mission's deck is the chapter 11 deck for the same seed, and a land table is rolled on the mission's stream. The output is the reference's scenario format (`mission` for the type, snake_case, nulls left out) plus `content_version`, the deck graph and second exits. The briefing's connecting sentences are the reference's own templates around content text; they could move into `missions.yaml`. Porting found a gap in the reference: a second contact chip placed in a small room ("go round again") had no point 2" from the first, and the generator crashed (17 of 2,000 ship seeds). Both now fall back to 1", as the guard placement already did; no seed that generated before changes. `GET /missions?setting=…&seed=N` serves a mission.

**2026-10-22.** Mission view (`app/web`, `#missions`): shows a generated mission or one of the example missions in `docs/scenarios/missions/`. The examples are read from the YAML files themselves (`import.meta.glob`, parsed on demand with the `yaml` package, loaded lazily so the main bundle is unchanged), so the docs stay their one source; the Vite dev server is allowed to serve that folder. Generated missions and the examples share the scenario format, so one view shows both.

**2026-11-09.** Event schema versions (app task 24). Each row of `campaign_events` carries a `schema_version` (int, not null, default 1, so S1's events read back as version 1). The version belongs to the event *type*: every type starts at 1 and bumps it only when its payload shape changes. Core keeps the current version per type (`SoloCampaignLifecycle.SchemaVersions`) and an upgrade step per (type, old version); replay upgrades an older payload step by step before applying it, and rejects a version newer than the build knows or older with no step. Stored rows are never rewritten: upgrades happen on read, so the log stays append-only. The real-PostgreSQL integration test runs in CI on its own `imperator_test` database, leaving `imperator` for the clean migration-apply check.

**2026-12-03 (Task 29).** The public unit-building application has a second,
static build target, hosted via GitHub Pages. `Imperator.Wasm` embeds compiled
content and exports Core operations through .NET browser WebAssembly. The
browser transport selects this implementation only in the static build;
the local ASP.NET transport remains unchanged. Game rules and pricing
continue to live in Core. Stateful campaigns and server-side generators
remain local/API features.
