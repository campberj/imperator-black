#!/usr/bin/env python3
"""Packs (decision 6.19, docs/design/unit-builder.md): the reference checker and pricer for custom content.

A pack is one faction's worth of custom troops, kit, fireteams and forces, in the same schema as content/*.yaml.
This script is the yardstick for the unit builder, as troop_values.py is for troop values: the C# builder must
give the same errors and the same Troop Values (tests read the fixture written by --reference).

Usage (from the repo root):
    python3 tools/packs.py docs/packs/void_corsairs.yaml      # check and price a pack
    python3 tools/packs.py --check-core                       # every core troop and weapon against standard limits
    python3 tools/packs.py --reference                        # write the C# test fixture
    python3 tools/packs.py --check                            # exit non-zero if the fixture is stale (CI)
    python3 tools/packs.py --variant out.json --n 60 --seed 1 # content.json plus generated standard troops (calibration)
"""
import argparse
import copy
import json
import random
import re
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import troop_values as tvm  # noqa: E402

ROOT = tvm.ROOT
C = tvm.C
B = C["building"]
STEPS = B["damage_steps"]
CLASSES = {c["id"]: c for c in B["weapon_classes"]}
KEYWORDS = {k["id"] for k in C["keywords"]["weapon"]}
ARMOUR_KEYWORDS = {k["id"] for k in C["keywords"]["armour"]}
SKILLS = {s["id"] for s in C["skills"]["skills"]}
FT = {t["id"]: t for t in C["rosters"]["fireteam_types"]}
TROOP_CLASSES = {c["id"] for c in C["rosters"]["classes"]}
SIZES = {s["id"]: s for s in C["versus"]["sizes"]}
CORE_IDS = ({w["id"] for w in C["weapons"]["ranged"]} | {w["id"] for w in C["weapons"]["melee"]}
            | {w["id"] for w in C["weapons"]["thrown"]} | {a["id"] for a in C["armour"]["armour"]}
            | {g["id"] for g in C["gear"]["gear"]} | {t["id"] for t in C["troops"]["troops"]}
            | {t["id"] for t in C["rosters"]["teams"]} | {f["id"] for f in C["factions"]["factions"]})
FIXTURE = ROOT / "app" / "tests" / "Imperator.Core.Tests" / "Fixtures" / "pack-reference.json"
SAMPLES = sorted((ROOT / "docs" / "packs").glob("*.yaml")) + sorted((FIXTURE.parent / "packs").glob("*.yaml"))


def step(d):
    if d not in STEPS:
        raise ValueError(f"damage {d!r} must be one of {', '.join(STEPS)}")
    return STEPS.index(d)


def tier(stats):
    return max(stats.get("shoot") or 0, stats.get("fight") or 0)


# ---------------------------------------------------------------- weapon, armour and troop checks

def check_ranged(w, mode):
    """Errors for one ranged weapon in a mode. Standard: its class's limits; open: the open bounds."""
    e, where = [], f"weapon {w['id']}"
    try:
        dmg = step(w["damage"])
    except ValueError as x:
        return [f"{where}: {x}"]
    kws = w.get("keywords", [])
    for k in kws:
        if k not in KEYWORDS:
            e.append(f"{where}: unknown keyword {k}")
    auto, expl, ap, short = w.get("auto") or 0, w.get("explosion") or 0, w.get("ap", 0), w.get("short_range", 0)
    if ("auto" in kws) != bool(auto):
        e.append(f"{where}: Auto needs both the auto keyword and auto N")
    if mode == "open":
        ob = B["open_bounds"]
        for name, v, (lo, hi) in (("short range", short, ob["short_range"]), ("AP", ap, ob["ap"]),
                                  ("Auto", auto, ob["auto"]), ("Explosion", expl, ob["explosion"])):
            if not lo <= v <= hi:
                e.append(f"{where}: {name} {v} outside the open bounds {lo}-{hi}")
        return e
    c = CLASSES.get(w.get("class"))
    if c is None:
        return e + [f"{where}: class must be one of {', '.join(CLASSES)}"]
    lim = {"damage_max": step(c["damage_max"]), "ap_max": c["ap_max"],
           "auto": c.get("auto", [0, c.get("auto_max", 0)]), "requires_any": c.get("requires_any", [])}
    close = c.get("close")
    if close and short <= close["short_range_max"]:
        lim["damage_max"] = step(close["damage_max"])
    hv = c.get("heavier")
    if hv and (dmg > step(hv["damage_over"]) or ap > hv["ap_over"]):
        then = hv["then"]
        if "auto_max" in then:
            lim["auto"] = [0, then["auto_max"]]
        if "requires_any" in then:
            lim["requires_any"] = lim["requires_any"] + [then["requires_any"]]
    lo, hi = c["short_range"]
    if not lo <= short <= hi:
        e.append(f"{where}: a {c['name'].lower()} has a short range of {lo}\" to {hi}\"")
    if dmg > lim["damage_max"]:
        e.append(f"{where}: damage above {STEPS[lim['damage_max']]} for a {c['name'].lower()}")
    if ap > lim["ap_max"]:
        e.append(f"{where}: AP above {lim['ap_max']} for a {c['name'].lower()}")
    alo, ahi = lim["auto"]
    if auto and not alo <= auto <= ahi or not auto and alo > 0:
        e.append(f"{where}: a {c['name'].lower()} here takes Auto {alo}-{ahi}" if ahi else f"{where}: no Auto here")
    elo, ehi = c.get("explosion", [0, 0])
    if not elo <= expl <= ehi:
        e.append(f"{where}: Explosion {elo}-{ehi} for a {c['name'].lower()}")
    for k in kws:
        if k in KEYWORDS and k not in c["keywords"]:
            e.append(f"{where}: a {c['name'].lower()} cannot have {k}")
    for need in lim["requires_any"]:
        group = need if isinstance(need, list) else [need]
        if isinstance(need, str):
            continue
        if not set(group) & set(kws):
            e.append(f"{where}: needs one of {', '.join(group)}")
    plain = [k for k in lim["requires_any"] if isinstance(k, str)]
    if plain and not set(plain) & set(kws):
        e.append(f"{where}: needs one of {', '.join(plain)}")
    return e


def check_melee(w, mode, legendary=False):
    e, where = [], f"melee weapon {w['id']}"
    try:
        dmg = step(w["damage"])
    except ValueError as x:
        return [f"{where}: {x}"]
    if mode == "open":
        lo, hi = B["open_bounds"]["ap"]
        return e + ([] if lo <= w.get("ap", 0) <= hi else [f"{where}: AP outside the open bounds"])
    m = B["melee_class"]
    cap = m["legendary"] if legendary else m
    if dmg > step(cap["damage_max"]) or w.get("ap", 0) > cap["ap_max"]:
        e.append(f"{where}: above {cap['damage_max']}, AP {cap['ap_max']}"
                 + ("" if legendary else " (only a legendary hero's weapon may go higher)"))
    return e


def check_armour(a, mode):
    e, where = [], f"armour {a['id']}"
    for k in a.get("keywords", []):
        if k not in ARMOUR_KEYWORDS:
            e.append(f"{where}: unknown keyword {k}")
    lo, hi = B["open_bounds"]["armour"] if mode == "open" else B["armour"]["value"]
    if not lo <= a["value"] <= hi:
        e.append(f"{where}: value {lo}-{hi}")
    if mode == "standard" and a["value"] >= B["armour"]["heavy_at"] and "heavy" not in a.get("keywords", []):
        e.append(f"{where}: armour {a['value']} has the Heavy keyword")
    return e


def max_wounds(t):
    s, sk = t["stats"], t.get("skills", {})
    auto, aug = "automated" in sk, "augmented" in sk
    if auto:
        return s["size"]
    if tier(s) >= 4:
        return 3
    if tier(s) >= 3 or (s.get("physique") or 0) >= 2 or aug:
        return 2
    return 1


def check_troop(t, mode, k):
    """k: lookups (ranged, melee, armour, gear, thrown) that include the pack's kit."""
    e, where = [], f"troop {t['id']}"
    s, sk = t["stats"], t.get("skills", {})
    auto, aug = "automated" in sk, "augmented" in sk
    for sid in sk:
        if sid not in SKILLS:
            e.append(f"{where}: unknown skill {sid}")
    if t.get("class") not in TROOP_CLASSES:
        e.append(f"{where}: class must be one of {', '.join(sorted(TROOP_CLASSES))}")
    for kind, ids in (("ranged", [t.get("weapon")] + t.get("weapon_options", [])), ("melee", [t.get("melee")]),
                      ("armour", [t.get("armour")]), ("gear", t.get("gear", [])), ("thrown", t.get("grenades", []))):
        for i in ids:
            if i and i not in k[kind]:
                e.append(f"{where}: unknown {kind} {i}")
    if auto and (s.get("nerve") is not None or s.get("tech") is not None):
        e.append(f"{where}: Automated models have no Nerve or Tech")
    if mode == "open":
        lo, hi = B["open_bounds"]["attributes"]
        for a in ("shoot", "fight", "physique", "nerve", "tech"):
            if s.get(a) is not None and not lo <= s[a] <= hi:
                e.append(f"{where}: {a} {s[a]} outside the open bounds {lo}-{hi}")
        for a in ("move", "wounds", "size"):
            lo, hi = B["open_bounds"][a]
            if not lo <= s[a] <= hi:
                e.append(f"{where}: {a} {s[a]} outside the open bounds {lo}-{hi}")
        return e
    L = B["troop_limits"]
    tr = tier(s)
    for a in ("shoot", "fight"):
        lo, hi = L[a]
        if s.get(a) is not None and not lo <= s[a] <= hi:
            e.append(f"{where}: {a} {lo}-{hi}")
    cap = min(4, tr + L["above_tier"])
    for a in ("fight", "physique", "nerve"):
        if a == "physique" and auto:
            continue   # an Automated model's Physique is its chassis: up to 4
        if s.get(a) is not None and s[a] > cap:
            e.append(f"{where}: {a} {s[a]} above tier {tr} + {L['above_tier']}")
    if (s.get("physique") or 0) > (4 if auto or aug else L["physique_max"]):
        e.append(f"{where}: Physique above {L['physique_max']} needs Augmented or Automated")
    if (s.get("tech") or 0) > L["tech_max"]:
        e.append(f"{where}: Tech above {L['tech_max']}")
    armour = k["armour"].get(t.get("armour"), {"value": 0, "keywords": []})
    if auto:
        lo, hi = L["move_automated"]
    else:
        lo = L["move"][0]
        hi = L["move_fast"] if aug or (armour["value"] == 0 and tr >= 3) else L["move"][1]
        if "heavy" in armour.get("keywords", []):
            hi = min(hi, L["move_heavy_max"])
    if not lo <= s["move"] <= hi:
        e.append(f"{where}: Move {s['move']}\" outside {lo}\"-{hi}\"")
    if s["wounds"] < 1 or s["wounds"] > max_wounds(t):
        e.append(f"{where}: Wounds {s['wounds']}, at most {max_wounds(t)} (chapter 15)")
    lo, hi = L["size"]["automated"] if auto else (L["size"]["human"], L["size"]["human"])
    if not lo <= s["size"] <= hi:
        e.append(f"{where}: Size {s['size']}")
    mw = k["melee"].get(t.get("melee"))
    if mw and mw.get("_pack"):
        e += [f"{where}: {x}" for x in check_melee(mw, mode, legendary=tr >= 4)]
    return e


# ---------------------------------------------------------------- packs

def load_pack(path):
    """Load a pack file (YAML or JSON) and merge its kit into the troop value tables. Returns (pack, kit lookups)."""
    p = yaml.safe_load(Path(path).read_text())
    k = {"ranged": dict(tvm.RANGED), "melee": dict(tvm.MELEE), "armour": dict(tvm.ARMOUR), "gear": dict(tvm.GEAR),
         "thrown": {g["id"]: g for g in C["weapons"]["thrown"]}}
    for w in p.get("weapons", {}).get("ranged", []):
        k["ranged"][w["id"]] = {"keywords": [], **w, "_pack": True}
    for w in p.get("weapons", {}).get("melee", []):
        k["melee"][w["id"]] = {**w, "_pack": True}
    for a in p.get("armour", []):
        k["armour"][a["id"]] = {"keywords": [], **a, "_pack": True}
    for g in p.get("gear", []):
        if g.get("copy_of") in tvm.GEAR:
            k["gear"][g["id"]] = {**tvm.GEAR[g["copy_of"]], "id": g["id"], "name": g["name"], "_copy_of": g["copy_of"]}
    for g in p.get("grenades", []):
        if g.get("copy_of") in k["thrown"]:
            k["thrown"][g["id"]] = {**k["thrown"][g["copy_of"]], "id": g["id"], "name": g["name"], "_copy_of": g["copy_of"]}
    return p, k


def install(k):
    """Make the troop value formula see a pack's kit (restore with install(None))."""
    if k is None:
        tvm.RANGED, tvm.MELEE, tvm.ARMOUR, tvm.GEAR = _CORE
        tvm.V["gear"], tvm.V["grenades"] = _CORE_COSTS
        return
    tvm.RANGED, tvm.MELEE, tvm.ARMOUR, tvm.GEAR = k["ranged"], k["melee"], k["armour"], k["gear"]
    tvm.V["gear"] = {**_CORE_COSTS[0], **{g: _CORE_COSTS[0][x["_copy_of"]] for g, x in k["gear"].items() if "_copy_of" in x}}
    tvm.V["grenades"] = {**_CORE_COSTS[1], **{g: _CORE_COSTS[1][x["_copy_of"]] for g, x in k["thrown"].items() if "_copy_of" in x}}


_CORE = (tvm.RANGED, tvm.MELEE, tvm.ARMOUR, tvm.GEAR)
_CORE_COSTS = (dict(tvm.V["gear"]), dict(tvm.V["grenades"]))


def check_fireteam(where, ftype, parts, classes):
    """parts: (troop, count); classes: troop id -> class. Same rules as validate_content.py."""
    e = []
    counts = {c: 0 for c in TROOP_CLASSES}
    for troop, n in parts:
        counts[classes.get(troop, "?")] = counts.get(classes.get(troop, "?"), 0) + n
    if ftype not in FT:
        return [f"{where}: type must be one of {', '.join(FT)}"]
    t = FT[ftype]
    if counts["character"] > 1:
        e.append(f"{where}: at most one character")
    for cls, key in (("leader", "leader"), ("trooper", "troopers"), ("specialist", "specialists")):
        lo, hi = t[key]
        if not lo <= counts[cls] <= hi:
            e.append(f"{where}: {counts[cls]} {cls}(s), but a {ftype} fireteam takes {lo} to {hi}")
    if counts["leader"] + counts["trooper"] + counts["specialist"] > t["max_models"]:
        e.append(f"{where}: more than {t['max_models']} models (characters not counted)")
    return e


def check_pack(p, k):
    """All errors in a pack, by its mode."""
    e = []
    mode = p.get("mode")
    if p.get("kind") != "pack" or p.get("format") != B["pack"]["format"]:
        e.append(f"pack: kind pack, format {B['pack']['format']}")
    if mode not in {m["id"] for m in B["modes"]}:
        return e + ["pack: mode must be standard or open"]
    if p.get("faction", {}).get("side") not in B["faction"]["sides"]:
        e.append(f"pack: faction side must be one of {', '.join(B['faction']['sides'])}")
    seen = set()
    for kind, items in (("weapon", p.get("weapons", {}).get("ranged", [])), ("melee weapon", p.get("weapons", {}).get("melee", [])),
                        ("armour", p.get("armour", [])), ("gear", p.get("gear", [])), ("grenade", p.get("grenades", [])),
                        ("troop", p.get("troops", [])), ("fireteam", p.get("fireteams", [])), ("force", p.get("forces", []))):
        for x in items:
            i = x.get("id", "")
            if not re.match(B["pack"]["id_pattern"], i):
                e.append(f"{kind} {i!r}: id must be lower-case words joined by underscores")
            if i in CORE_IDS:
                e.append(f"{kind} {i}: id repeats a core id")
            if i in seen:
                e.append(f"{kind} {i}: duplicate id")
            seen.add(i)
    for w in p.get("weapons", {}).get("ranged", []):
        e += check_ranged(w, mode)
    for w in p.get("weapons", {}).get("melee", []):
        e += check_melee(w, mode, legendary=True)   # the widest cap; each carrier's tier is checked with the troop
    for a in p.get("armour", []):
        e += check_armour(a, mode)
    for g in p.get("gear", []):
        if g.get("copy_of") not in tvm.GEAR:
            e.append(f"gear {g['id']}: copy_of must name a core gear item")
    for g in p.get("grenades", []):
        if g.get("copy_of") not in {x["id"] for x in C["weapons"]["thrown"]}:
            e.append(f"grenade {g['id']}: copy_of must name a core grenade")
    troops = {t["id"]: t for t in p.get("troops", [])}
    for t in troops.values():
        e += check_troop(t, mode, k)
    classes = {t["id"]: t["class"] for t in C["troops"]["troops"]} | {t["id"]: t.get("class") for t in troops.values()}
    if not p.get("fireteams"):
        e.append("pack: at least one fireteam")
    for ft in p.get("fireteams", []):
        for s in ft.get("slots", []):
            if s["troop"] not in troops:
                e.append(f"fireteam {ft['id']}: troop {s['troop']} is not in the pack")
        e += check_fireteam(f"fireteam {ft['id']}", ft.get("type"), [(s["troop"], s["count"]) for s in ft.get("slots", [])], classes)
    install(k)
    try:
        fts = {f["id"]: f for f in p.get("fireteams", [])}
        for f in p.get("forces", []):
            size = SIZES.get(f.get("size"))
            if size is None:
                e.append(f"force {f['id']}: size must be one of {', '.join(SIZES)}")
                continue
            for c in dict.fromkeys(f.get("characters", [])):
                if c in troops and troops[c].get("class") != "character":
                    e.append(f"force {f['id']}: {c} is not a character")
            missing = [i for i in f.get("fireteams", []) if i not in fts] + [c for c in f.get("characters", []) if c not in troops]
            if missing:
                e.append(f"force {f['id']}: unknown fireteam or character {', '.join(missing)}")
                continue
            total = force_tv(f, fts, troops)
            if total is None:
                continue   # a troop in it can't be priced: its own errors say why
            if total > size["tv"]:
                e.append(f"force {f['id']}: {total} TV, above the {size['name'].lower()} limit of {size['tv']}")
    finally:
        install(None)
    return e


def priced(t):
    """TV and breakdown, or None when the troop names kit or skills that don't exist (its errors say which)."""
    try:
        return tvm.tv_parts(t)
    except KeyError:
        return None


def force_tv(f, fireteams, troops):
    total = 0
    parts = [(s["troop"], s["count"]) for fid in f.get("fireteams", []) for s in fireteams[fid]["slots"]]
    for tid, n in parts + [(c, 1) for c in f.get("characters", [])]:
        if tid not in troops or priced(troops[tid]) is None:
            return None
        total += priced(troops[tid])[0] * n
    return total


def price_pack(p, k):
    """{troop id: (TV, Requisition, breakdown)} with the pack's kit installed."""
    install(k)
    try:
        out = {}
        for t in p.get("troops", []):
            r = priced(t)
            if r is not None:
                out[t["id"]] = (r[0], tvm.requisition(r[0]), r[1])
        return out
    finally:
        install(None)


# ---------------------------------------------------------------- core check, fixture, calibration variant

def check_core():
    k = {"ranged": tvm.RANGED, "melee": tvm.MELEE, "armour": tvm.ARMOUR, "gear": tvm.GEAR,
         "thrown": {g["id"]: g for g in C["weapons"]["thrown"]}}
    troop_errors = [x for t in C["troops"]["troops"] for x in check_troop(t, "standard", k)]
    weapon_fits = {}
    for w in C["weapons"]["ranged"]:
        fits = [c for c in CLASSES if not check_ranged({**w, "class": c}, "standard")]
        weapon_fits[w["id"]] = fits
    return troop_errors, weapon_fits


def reference():
    """Every sample pack's errors and prices, plus the core check, for the C# tests."""
    data = {"content_version": tvm.V["version"], "packs": {}}
    for f in SAMPLES:
        p, k = load_pack(f)
        prices = price_pack(p, k)
        data["packs"][p["id"]] = {
            "file": str(f.relative_to(ROOT)), "pack": p, "errors": check_pack(p, k),
            "error_subjects": sorted({x.split(":")[0] for x in check_pack(p, k)}),
            "troops": {i: {"tv": v, "requisition": r} for i, (v, r, _) in prices.items()},
            "weapon_base": {w["id"]: _with(k, lambda: tvm.weapon_base(w["id"])) for w in p.get("weapons", {}).get("ranged", [])},
        }
    troop_errors, fits = check_core()
    data["core"] = {"troop_errors": troop_errors, "weapon_classes": fits}
    return json.dumps(data, indent=2) + "\n"


def _with(k, fn):
    install(k)
    try:
        return fn()
    finally:
        install(None)


def variant(n, seed):
    """content.json with n generated standard-mode troops (and their weapons) added, for the simulator's duels."""
    rng = random.Random(seed)
    content = json.loads((ROOT / "content" / "dist" / "content.json").read_text())
    content["factions"]["factions"].append({"id": "builder_sample", "name": "Builder sample", "side": "either",
                                            "summary": "Generated standard-mode troops for calibration."})
    k = {"ranged": tvm.RANGED, "melee": tvm.MELEE, "armour": tvm.ARMOUR, "gear": tvm.GEAR,
         "thrown": {g["id"]: g for g in C["weapons"]["thrown"]}}
    made = 0
    while made < n:
        cls = rng.choice(list(CLASSES.values()))
        dmg = rng.randint(0, step(cls.get("close", {}).get("damage_max", cls["damage_max"])))
        lo, hi = cls["short_range"]
        w = {"id": f"bs_w{made}", "name": f"Built {cls['name'].lower()} {made}", "class": cls["id"], "damage": STEPS[dmg],
             "short_range": rng.randrange(lo, hi + 1, 2), "ap": rng.randint(0, cls["ap_max"]), "keywords": []}
        w["keywords"] = sorted(set(rng.sample(cls["keywords"], rng.randint(0, min(2, len(cls["keywords"]))))))
        if "auto" in w["keywords"] or cls.get("auto", [0])[0] > 0:
            a = cls.get("auto", [2, cls.get("auto_max", 0)])
            if a[1] >= 2:
                w["keywords"] = sorted(set(w["keywords"]) | {"auto"})
                w["auto"] = rng.randint(max(2, a[0]), a[1])
            else:
                w["keywords"] = [x for x in w["keywords"] if x != "auto"]
        if cls.get("explosion"):
            w["keywords"] = sorted(set(w["keywords"]) | {"explosion"})
            w["explosion"] = rng.randint(*cls["explosion"])
        for need in cls.get("requires_any", []):
            pass
        if cls.get("requires_any") and not set(cls["requires_any"]) & set(w["keywords"]):
            w["keywords"] = sorted(set(w["keywords"]) | {rng.choice(cls["requires_any"])})
        hv = cls.get("heavier")
        if hv and (dmg > step(hv["damage_over"]) or w["ap"] > hv["ap_over"]):
            if "auto_max" in hv["then"]:
                w["keywords"] = [x for x in w["keywords"] if x != "auto"]
                w.pop("auto", None)
            if "requires_any" in hv["then"]:
                w["keywords"] = sorted(set(w["keywords"]) | {hv["then"]["requires_any"][0]})
        if check_ranged(w, "standard"):
            continue
        tr = rng.randint(0, 3)
        st = {"move": rng.randint(5, 7), "shoot": tr, "fight": rng.randint(0, min(4, tr + 1)),
              "physique": rng.randint(0, min(3, tr + 1)), "nerve": rng.randint(0, min(4, tr + 1)),
              "tech": rng.randint(0, 2), "wounds": 1, "size": 2}
        armour = rng.choice(["none", "flak", "composite", "void_plate"] + (["heavy"] if tr >= 2 else []))
        if armour == "heavy":
            st["move"] = min(st["move"], 6)
        t = {"id": f"bs_t{made}", "faction": "builder_sample", "name": f"Sample {made}", "role": "Built", "class": "trooper",
             "rank": "regular", "stats": st, "armour": armour, "weapon": w["id"], "weapon_options": [], "melee": "knife",
             "grenades": [], "gear": [], "skills": {}}
        t["stats"]["wounds"] = rng.randint(1, max_wounds(t))
        kk = dict(k, ranged={**k["ranged"], w["id"]: w})
        if check_troop(t, "standard", kk):
            continue
        content["weapons"]["ranged"].append({x: y for x, y in w.items() if x != "class"})
        content["troops"]["troops"].append(t)
        made += 1
    return content


def calibrate(variant_path, report_path):
    """Spearman between Troop Value and the simulator's duel score, for the generated troops and for all."""
    content = json.loads(Path(variant_path).read_text())
    ranged = {w["id"]: w for w in content["weapons"]["ranged"]}
    k = {"ranged": ranged, "melee": tvm.MELEE, "armour": tvm.ARMOUR, "gear": tvm.GEAR}
    names = {(t["faction"], t["name"]): t for t in content["troops"]["troops"]}
    faction_ids = {f["name"]: f["id"] for f in content["factions"]["factions"]}
    scores, fac = {}, None
    for line in Path(report_path).read_text().splitlines():
        if line.startswith("## "):
            fac = faction_ids.get(line[3:].strip())
        m = re.match(r"\| (.+?) \| .+? \| (\d+)% \|", line)
        if m and fac:
            t = names.get((fac, m.group(1).replace(" †", "").replace(" \\*", "").strip()))
            if t:
                scores[t["id"]] = int(m.group(2))
    tvm.RANGED = ranged
    try:
        rows = [(t["id"], t["faction"], tvm.tv(t), scores[t["id"]]) for t in content["troops"]["troops"] if t["id"] in scores]
    finally:
        install(None)
    built = [r for r in rows if r[1] == "builder_sample"]
    return tvm.spearman([r[2] for r in built], [r[3] for r in built]), tvm.spearman([r[2] for r in rows], [r[3] for r in rows]), built, rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pack", nargs="?")
    ap.add_argument("--check-core", action="store_true")
    ap.add_argument("--reference", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--variant")
    ap.add_argument("--n", type=int, default=60)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--calibrate", nargs=2, metavar=("VARIANT_JSON", "DUELS_MD"))
    a = ap.parse_args()
    if a.reference or a.check:
        text = reference()
        if a.check:
            if not FIXTURE.exists() or FIXTURE.read_text() != text:
                print(f"{FIXTURE.relative_to(ROOT)} is stale: run python3 tools/packs.py --reference", file=sys.stderr)
                sys.exit(1)
            print("Pack fixture current.")
            return
        FIXTURE.write_text(text)
        print(f"Wrote {FIXTURE.relative_to(ROOT)}")
        return
    if a.check_core:
        troop_errors, fits = check_core()
        print("\n".join(troop_errors) or "Every core troop is within the standard limits.")
        for w, f in fits.items():
            print(f"{w:18} {', '.join(f) or '-- fits no class'}")
        sys.exit(1 if troop_errors else 0)
    if a.calibrate:
        rho_built, rho_all, built, rows = calibrate(*a.calibrate)
        print(f"Spearman, generated troops: {rho_built:.2f} over {len(built)}; all troops: {rho_all:.2f} over {len(rows)}")
        return
    if a.variant:
        Path(a.variant).write_text(json.dumps(variant(a.n, a.seed), separators=(",", ":")))
        print(f"Wrote {a.variant} with {a.n} generated troops")
        return
    if not a.pack:
        ap.error("give a pack file, or --check-core, --reference, --check or --variant")
    p, k = load_pack(a.pack)
    errors = check_pack(p, k)
    print(f"{p.get('name')} ({p.get('mode')} mode): " + ("valid" if not errors else f"{len(errors)} error(s)"))
    for x in errors:
        print(f"  - {x}")
    for i, (v, r, parts) in price_pack(p, k).items():
        print(f"  {i:24} TV {v:4}  Req {r:3}   " + ", ".join(f"{n} {round(x, 1) if isinstance(x, float) else x}" for n, x in parts.items()))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
