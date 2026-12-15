#!/usr/bin/env python3
"""Build the "Build your faction" guide: a web page for new players, served beside the unit builder.

The guide's prose is written here; every number and table comes from content/*.yaml and the sample pack, so the
page stays true when the rules change. Writes app/web/public/guide/index.html (Vite copies it into the site, at
/imperator-black/guide/) and copies the printable quick reference beside it.

    python3 tools/build_guide.py            # after content or quick reference changes
    python3 tools/build_guide.py --check    # CI: exit non-zero if the page or its downloads are stale
"""
import html
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import packs  # noqa: E402
import troop_values as tvm  # noqa: E402
import yaml  # noqa: E402

ROOT = tvm.ROOT
C = tvm.C
B = C["building"]
OUT = ROOT / "app" / "web" / "public" / "guide"
DOWNLOADS = {"ImperatorBlack_quick-reference.pdf": ROOT / "docs" / "print" / "ImperatorBlack_quick-reference.pdf",
             "ImperatorBlack_rules-for-players.pdf": ROOT / "docs" / "print" / "ImperatorBlack_rules-for-players.pdf"}
SAMPLE = ROOT / "docs" / "packs" / "void_corsairs.yaml"
KW = {k["id"]: k["name"] for k in C["keywords"]["weapon"]}


def e(s):
    return html.escape(str(s))


def table(headers, rows, cls=""):
    head = "".join(f"<th scope=\"col\">{h}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<div class="scroll"><table class="{cls}"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'


def rng(v, unit=""):
    return f"{v[0]}{unit}–{v[1]}{unit}" if v[0] != v[1] else f"{v[0]}{unit}"


def attributes():
    return table(["Attribute", "What it does"],
                 [(f"<b>{e(a['name'])}</b> <span class=\"muted\">{e(a['short'])}</span>", e(a["text"])) for a in C["core"]["attributes"]])


def tiers():
    return table(["Tier", "Who"], [(t["tier"], e(t["name"])) for t in B["tiers"]], "narrow")


def limits():
    L = B["troop_limits"]
    return f"""<ul>
<li><b>Shoot and Fight</b> run {rng(L['shoot'])}. The higher of the two is the troop's <b>tier</b>.</li>
<li><b>Fight, Physique and Nerve</b> go no higher than tier + {L['above_tier']} (and never above 4). Physique tops out at {L['physique_max']} unless the troop is Augmented or Automated.</li>
<li><b>Tech</b> goes up to {L['tech_max']} at any tier: a medic or slicer's skill is the job, not the soldier's quality.</li>
<li><b>Move</b> is {rng(L['move'], '"')}. Up to {L['move_fast']}" for Augmented troops, or unarmoured troops of tier 3 or more. At most {L['move_heavy_max']}" in Heavy armour. Robots and drones (Automated) {rng(L['move_automated'], '"')}.</li>
<li><b>Wounds</b> is 1. """ + " ".join(f"Up to {w['wounds']} for {e(w['text'][0].lower() + w['text'][1:]).rstrip('.')}." for w in sorted(L["wounds"], key=lambda w: w["wounds"]) if w["wounds"] > 1) + """</li>
<li><b>Size</b> is 2 for anyone human-sized; Automated models 1 to 3.</li>
</ul>"""


def weapon_classes():
    rows = []
    for c in B["weapon_classes"]:
        auto = rng(c["auto"]) if "auto" in c else (f"up to {c['auto_max']}" if c.get("auto_max") else "—")
        rows.append((f"<b>{e(c['name'])}</b>", e(c["damage_max"]), rng(c["short_range"], '"'), f"up to {c['ap_max']}" if c["ap_max"] else "0", auto,
                     rng(c["explosion"]) if c.get("explosion") else "—", e(", ".join(KW[k] for k in c["keywords"])), e(c["text"])))
    return table(["Class", "Damage up to", "Short range", "AP", "Auto", "Explosion", "Keywords allowed", "Notes"], rows, "wide")


def fireteam_types():
    return table(["Type", "Leader", "Troopers", "Specialists", "Most models", "For"],
                 [(f"<b>{e(t['name'])}</b>", rng(t["leader"]), rng(t["troopers"]), rng(t["specialists"]), t["max_models"], e(t["summary"]))
                  for t in C["rosters"]["fireteam_types"]])


def classes():
    return table(["Class", "Who"], [(f"<b>{e(c['name'])}</b>", e(c["text"])) for c in C["rosters"]["classes"]])


def sizes():
    return table(["Game", "Troop Value", "Models", "Table"],
                 [(f"<b>{e(s['name'])}</b>", s["tv"], e(s["models"]), e(s["board"])) for s in C["versus"]["sizes"]])


def example():
    """The Corsair from the sample pack: its profile and how its Troop Value adds up."""
    p, k = packs.load_pack(SAMPLE)
    t = next(x for x in p["troops"] if x["id"] == "corsair")
    w = next(x for x in p["weapons"]["ranged"] if x["id"] == t["weapon"])
    a = next(x for x in p["armour"] if x["id"] == t["armour"])
    tv, req, parts = packs.price_pack(p, k)["corsair"]
    s = t["stats"]
    names = {"baseline": "Baseline", "shoot": "Shoot", "fight": "Fight", "physique": "Physique", "nerve": "Nerve", "tech": "Tech",
             "move": "Move", "weapon": f"Weapon ({w['name']}, priced at Shoot {s['shoot']})", "melee": "Melee weapon (boarding cutlass)",
             "kit and skills": "Grenades, gear and skills", "survival x": f"× survival (Armour {a['value']}, {s['wounds']} Wound)"}
    rows = [(e(names.get(n, n)), (f"× {v:g}" if n.endswith(" x") else f"+{v:g}" if n != "baseline" else f"{v:g}")) for n, v in parts.items()]
    rows.append(("<b>Troop Value</b>", f"<b>{tv}</b>"))
    profile = table(["MOV", "SHT", "FGT", "PHY", "NRV", "TEC", "W", "SZ"],
                    [(f'{s["move"]}"', s["shoot"], s["fight"], s["physique"], s["nerve"], s["tech"], s["wounds"], s["size"])])
    force = next(f for f in p["forces"] if f["id"] == "corsair_patrol")
    fts = {f["id"]: f for f in p["fireteams"]}
    troops = {x["id"]: x for x in p["troops"]}
    packs.install(k)
    try:
        force_tv = packs.force_tv(force, fts, troops)
    finally:
        packs.install(None)
    patrol = next(z for z in C["versus"]["sizes"] if z["id"] == force["size"])
    return f"""<p>The sample faction is the <b>Void Corsairs</b>, salvage crews turned boarding pirates. Here is their basic rifleman, built step by step.</p>
<ol class="steps">
<li><b>Who is he?</b> A trained crewman, steady under fire but nothing special: tier 1. Shoot 1, Fight 1, and Physique and Nerve 1.</li>
<li><b>What does he carry?</b> A slug rifle, built in the Kit screen as a <i>rifle</i>: {e(w['damage'])} damage, {w['short_range']}" short range, AP {w['ap']}. A boarding cutlass and a shrapnel charge (a renamed frag grenade). Rig plate armour: Armour {a['value']}, Sealed, so vacuum doesn't kill him.</li>
<li><b>Skills:</b> Void-trained, because Corsairs live in zero-g.</li>
<li><b>Class:</b> Trooper: the core of a fireteam.</li>
</ol>
{profile}
<p>The builder prices him as you go. His {tv} Troop Value adds up like this (Shoot has no line of its own: it sets the weapon's price):</p>
{table(["Part", "Value"], rows, "narrow")}
<p>Weapons are priced by how well the troop uses them: the same rifle costs more in the hands of a Shoot 3 veteran. Armour and Wounds multiply everything, because a model that survives keeps using all its other points.</p>
<p>The Corsairs' boarding party is their crew fireteam (a captain, three riflemen and a rotary gunner) plus a marksman character: <b>{force_tv} TV</b>, under the {e(patrol['name']).lower()} limit of {patrol['tv']}.</p>"""


def page():
    qr = "ImperatorBlack_quick-reference.pdf"
    rules = "ImperatorBlack_rules-for-players.pdf"
    have_rules = DOWNLOADS[rules].exists()
    hit = C["core"]["hit_target"]
    test = C["core"]["test_target"]
    patrol, strike = (next(z for z in C["versus"]["sizes"] if z["id"] == i) for i in ("patrol", "strike"))
    rules_link = (f'<a class="button" href="{rules}" download>Rules for players (PDF)</a>' if have_rules
                  else '<span class="muted">The full rules for players are coming as a PDF; for now they are on <a href="https://github.com/campberj/imperator-black/tree/main/rules">GitHub</a>.</span>')
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Build your faction · Imperator Black</title>
<meta name="description" content="How to stat your own miniatures for Imperator Black with the unit builder.">
<style>
:root {{
  --text: #1d1f23; --muted: #5d636e; --bg: #f6f6f4; --surface: #ffffff; --border: #d9dad6; --accent: #8a1c1c; --accent-bg: #f6e7e4;
  color-scheme: light dark;
}}
@media (prefers-color-scheme: dark) {{
  :root:not([data-theme="light"]) {{
    --text: #e7e7e4; --muted: #a0a5ad; --bg: #15171a; --surface: #1d2024; --border: #33373d; --accent: #e07a6a; --accent-bg: #2c1f1d;
  }}
}}
:root[data-theme="dark"] {{
  --text: #e7e7e4; --muted: #a0a5ad; --bg: #15171a; --surface: #1d2024; --border: #33373d; --accent: #e07a6a; --accent-bg: #2c1f1d;
}}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--bg); color: var(--text); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }}
header.top {{ border-bottom: 1px solid var(--border); background: var(--surface); }}
.wrap {{ max-width: 860px; margin: 0 auto; padding: 0 16px; }}
header.top .wrap {{ display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: baseline; justify-content: space-between; padding-top: 14px; padding-bottom: 14px; }}
header.top a.home {{ font-weight: 700; letter-spacing: .02em; color: var(--text); text-decoration: none; }}
header.top nav a {{ margin-left: 16px; }}
h1 {{ font-size: 2rem; line-height: 1.2; margin: 32px 0 8px; }}
h2 {{ font-size: 1.35rem; margin: 40px 0 8px; padding-top: 8px; border-top: 1px solid var(--border); }}
h3 {{ font-size: 1.05rem; margin: 24px 0 4px; }}
a {{ color: var(--accent); }}
.lede {{ font-size: 1.1rem; color: var(--muted); margin-top: 0; }}
.muted {{ color: var(--muted); }}
.downloads {{ display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 20px 0; }}
a.button {{ display: inline-block; padding: 8px 14px; border: 1px solid var(--accent); border-radius: 6px; text-decoration: none; font-weight: 600; }}
a.button.primary {{ background: var(--accent); color: var(--surface); }}
.callout {{ background: var(--accent-bg); border-left: 3px solid var(--accent); padding: 10px 14px; margin: 16px 0; border-radius: 0 6px 6px 0; }}
.scroll {{ overflow-x: auto; margin: 12px 0; }}
table {{ border-collapse: collapse; width: 100%; background: var(--surface); font-size: .93rem; }}
table.narrow {{ width: auto; min-width: 50%; }}
table.wide {{ min-width: 760px; }}
th, td {{ text-align: left; vertical-align: top; padding: 6px 10px; border-bottom: 1px solid var(--border); }}
th {{ font-weight: 600; color: var(--muted); font-size: .85rem; }}
ol.steps li, ul li {{ margin-bottom: 4px; }}
dl.screens dt {{ font-weight: 700; margin-top: 12px; }}
dl.screens dd {{ margin: 2px 0 0 0; }}
footer {{ margin: 48px 0 32px; color: var(--muted); font-size: .9rem; }}
@media print {{ header.top nav, .downloads {{ display: none; }} body {{ background: #fff; color: #000; }} }}
</style>
</head>
<body>
<header class="top"><div class="wrap">
  <a class="home" href="../">IMPERATOR BLACK</a>
  <nav aria-label="Site"><a href="../#builder">Unit builder</a><a href="../#reference">Reference</a><a href="../#units">Units</a></nav>
</div></header>
<div class="wrap">
<h1>Build your faction</h1>
<p class="lede">How to stat your own miniatures for Imperator Black with the unit builder, and bring them to the table.</p>
<div class="downloads">
  <a class="button primary" href="../#builder">Open the unit builder</a>
  <a class="button" href="{qr}" download>Quick reference (PDF, print it)</a>
  {rules_link}
</div>

<h2 id="game">The game in one minute</h2>
<p>Imperator Black is a 28mm sci-fi skirmish game of small teams, boarding actions and raids, from about 5 to 14 models a side. If you've played other skirmish games, most of it will feel familiar:</p>
<ul>
<li><b>Every roll is 2d6 + an attribute.</b> Shots hit on <b>{hit}+</b>; every other test (getting up, holding your nerve, hacking) succeeds on <b>{test}+</b>. Each point of an attribute is worth a lot: roughly 14 percentage points.</li>
<li><b>One model at a time.</b> Sides alternate activating a single model, which takes two actions (Move, Shoot, Aim, Overwatch, Rally and so on). A model that hasn't activated yet can <b>react</b> to an enemy in sight, at the cost of its own activation.</li>
<li><b>Damage dice, not saves.</b> A hit rolls the weapon's damage dice (2d4 up to 2d12) onto a wound table. Armour steps the result down; armour-piercing (AP) steps it back up. Results run from Suppression through Wounded and Down to Dead.</li>
<li><b>Suppression matters.</b> Fire that doesn't kill still counts. Every Suppression is −1 to the model's rolls, and at Nerve + 2 the model is Pinned and can only crawl for cover.</li>
<li><b>Fireteams and Troop Value.</b> Forces are built from fireteams of up to six, plus characters, and balanced by Troop Value (TV). A {e(patrol['name']).lower()} is {patrol['tv']} TV a side; a {e(strike['name']).lower()}, {strike['tv']}.</li>
</ul>
<p>The quick reference has every table you need during a game. Print it (five pages) and keep it beside the board.</p>

<h2 id="start">Before you start</h2>
<ol class="steps">
<li><b>Line up your miniatures</b> and decide who's who: a leader, the rank and file, a gunner or two, perhaps a medic, a marksman, a robot. Each different loadout is one troop.</li>
<li><b>Group them into fireteams</b> of up to six (types below). Characters such as named heroes sit outside fireteams.</li>
<li><b>Stay in standard mode.</b> It keeps every troop within the limits the rest of the game is balanced for. <i>Open</i> mode lets you build anything, but those troops are marked Open, their price is a guess past the limits, and your opponent has to agree to play them.</li>
</ol>

<h2 id="screens">The builder, screen by screen</h2>
<p>Everything is saved in your browser as you go, but browsers can lose it: <b>export your pack</b> whenever you finish a session. The file is your real copy.</p>
<dl class="screens">
<dt>Packs</dt><dd>Start a new pack (one pack is one faction), or import a file or link someone sent you. Name the faction, pick its side, choose the mode. Export and share links live here too.</dd>
<dt>Kit</dt><dd>Build your faction's own weapons and armour, and rename core gear and grenades to suit (a "hacking rig" can become a "slicer deck"). Skip anything the core list already has: every troop can use core kit.</dd>
<dt>Troop</dt><dd>One profile per loadout. Start from the baseline or copy any existing troop as a template. The Troop Value updates as you change it, with a card preview and any rule messages beside the fields.</dd>
<dt>Fireteams</dt><dd>Pick a type and fill its slots with your troops.</dd>
<dt>Forces</dt><dd>Pick a game size and add fireteams and characters until you reach the limit.</dd>
<dt>Print</dt><dd>Cards (3.5" × 5", four to a page) and a roster for the force you'll play. Print at 100% scale.</dd>
</dl>

<h2 id="troops">Statting a troop</h2>
<h3>Attributes</h3>
{attributes()}
<h3>Tier: how good is this soldier?</h3>
<p>Decide where the troop sits on this scale first; it sets every other limit. A troop's tier is the higher of its Shoot and its Fight, so a sword-armed hero with poor aim still counts as elite. Shoot 1 is a trained soldier, Shoot 2 a professional, Shoot 3 an elite operator.</p>
{tiers()}
<h3>The limits (standard mode)</h3>
{limits()}
<div class="callout"><b>A good default:</b> set Shoot to the tier, then Fight, Physique and Nerve to the tier or one either side, by the model's job. A marksman gets more Shoot; a heavy gunner more Physique and less Move; a medic or slicer, Tech 2 or 3. Most soldiers are Move 6".</div>
<h3>Class</h3>
<p>Every troop has a class, which decides where it fits in a fireteam. Your faction decides who counts as a specialist.</p>
{classes()}
<h3>Skills</h3>
<p>Pick from the core list (Leader, Medic, Marksman, Void-trained, Scout and the rest). Their rules are on the <a href="../#reference">Reference</a> page. New skills can't be built: they're rules, added to the game itself, so ask if your miniatures need one.</p>

<h2 id="kit">Weapons, armour and gear</h2>
<p>Check the <a href="../#reference">Reference</a> page first: the core list has rifles, carbines, machine guns, launchers, blades and more, and any troop can carry them. Build your own only when nothing fits.</p>
<h3>Ranged weapons: pick a class</h3>
<p>A built weapon chooses a class, and stays within it. Damage can be any step up to the cap: {e(", ".join(B['damage_steps']))}.</p>
{weapon_classes()}
<p>Short range is the only range: there is no maximum. Beyond short range a shot takes −1, beyond double short range −2. Keyword rules are on the quick reference.</p>
<h3>Melee weapons</h3>
<p>{e(B['melee_class']['text'])}</p>
<h3>Armour</h3>
<p>{e(B['armour']['text'])} Armour 1 is flak or a hardsuit; 2 is combat armour; 3 is powered or heavy plate.</p>
<h3>Gear and grenades</h3>
<p>{e(B['copies']['text'])} The core list includes grapple lines, camouflage cloaks, stim injectors, command uplinks, motion scanners, trauma kits, breaching charges and more.</p>

<h2 id="fireteams">Fireteams and forces</h2>
<p>A fireteam's type says how many of each class it holds. Characters don't count toward these numbers. A fireteam may leave slots empty, but it must field at least half of them, and its Leader if it has one.</p>
{fireteam_types()}
<p>Characters either join one fireteam (at most one each) or act alone. Then build a force to the game size:</p>
{sizes()}

<h2 id="example">Worked example: a Void Corsair</h2>
{example()}
<p>You can open the whole Corsair faction in the builder: <a href="void_corsairs.ibpack.json" download>download the sample pack</a>, then use <i>Import pack</i> on the Packs screen, and look around before you start your own.</p>

<h2 id="limits">What the builder can't do (yet)</h2>
<ul>
<li><b>New skills or keywords.</b> They are rules, so they're added to the game, not built. Ask.</li>
<li><b>Vehicles and walkers.</b> Robots and drones are fine (make them Automated); vehicles wait for the vehicle rules.</li>
<li><b>A solo opponent.</b> Your faction plays against another player. Running it as the game's automated enemy needs behaviour cards, which come later.</li>
</ul>

<h2 id="share">Bringing it to the table</h2>
<ol class="steps">
<li><b>Export the pack</b> (Packs screen) and send the file to your opponent, or copy a share link. They can import it and look over your troops before the game.</li>
<li><b>Build the force</b> for the agreed size and <b>print</b> its cards and roster.</li>
<li><b>Bring the quick reference.</b> Custom troops play by exactly the same rules as everyone else.</li>
<li><b>After the game,</b> note anything that felt too strong or too weak. Prices are a first estimate for custom kit; feedback is how they improve.</li>
</ol>

<footer>Rules version {e(C['core']['version'])}. This page is built from the game's content files, so its numbers always match the builder and the rulebook.</footer>
</div>
</body>
</html>
"""


def outputs():
    files = {OUT / "index.html": page().encode(),
             OUT / "void_corsairs.ibpack.json": (json.dumps(yaml.safe_load(SAMPLE.read_text()), indent=2) + "\n").encode()}
    for name, src in DOWNLOADS.items():
        if src.exists():
            files[OUT / name] = src.read_bytes()
    return files


def main():
    files = outputs()
    if "--check" in sys.argv:
        stale = [p for p, b in files.items() if not p.exists() or p.read_bytes() != b]
        if stale:
            print("Guide is stale: run python3 tools/build_guide.py (" + ", ".join(str(p.relative_to(ROOT)) for p in stale) + ")", file=sys.stderr)
            sys.exit(1)
        print("Guide current.")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    for p, b in files.items():
        p.write_bytes(b)
        print(f"Wrote {p.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
