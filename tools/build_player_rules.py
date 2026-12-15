#!/usr/bin/env python3
"""Build "Rules for players": the rulebook for someone playing a two-player game with their own faction.

Chapters 1-9 and 11-13, chapter 10's noise table, chapter 15's pricing and building sections and chapter 16,
typeset from rules/*.md, with the quick reference's play pages appended. Left out: the solo opponent and the
campaign (chapters 10 and 14), and the fan conversion factions (their profiles are on the site's Units page).
Development notes are removed and links to other files become chapter references, as docs/alpha/README.md does
for the alpha packet.

    python3 tools/build_player_rules.py     # needs pandoc, playwright with Chrome or Chromium, and pypdf

Writes docs/print/ImperatorBlack_rules-for-players.pdf; then run tools/build_guide.py to publish it with the guide.
"""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import pypdf
import yaml

ROOT = Path(__file__).resolve().parent.parent
RULES = ROOT / "rules"
OUT = ROOT / "docs" / "print" / "ImperatorBlack_rules-for-players.pdf"
QR = ROOT / "docs" / "print" / "ImperatorBlack_quick-reference.pdf"
QR_PAGES = [0, 1, 2, 4]          # page 4 (index 3) is the campaign after-action page
VERSION = yaml.safe_load((ROOT / "content" / "core.yaml").read_text())["version"]
SITE = "https://campberj.github.io/imperator-black/"


def chapter(n):
    return next(RULES.glob(f"{n:02d}-*.md")).read_text()


def sections(text, keep):
    """Keep the chapter's title and opening, and only the ## sections named in keep (in their own order)."""
    parts = re.split(r"(?m)^(?=## )", text)
    head, rest = parts[0], parts[1:]
    return head + "".join(p for p in rest if p.splitlines()[0][3:].strip() in keep)


def drop_subsection(text, title):
    return re.sub(rf"(?ms)^### {re.escape(title)}\n.*?(?=^##+ |\Z)", "", text)


def replace(text, old, new):
    if old not in text:
        raise SystemExit(f"build_player_rules: expected text not found (rules changed?): {old[:70]!r}")
    return text.replace(old, new)


def noise_chapter():
    c10 = chapter(10)
    table = re.search(r"(?ms)^<!-- table:behaviors\.noise -->\n(.*?)^<!-- /table -->", c10).group(1)
    return ("# 10. Noise\n\n"
            "Chapter 10 is the solo opponent, which a two-player game doesn't use (chapter 16). Raids and missions still "
            "use its noise rules: noise raises the alert track (chapter 13), and in a raid it can raise the alarm "
            "(chapter 16).\n\n" + table)


def clean(text):
    text = re.sub(r"<!-- /?table[^>]*-->\n?", "", text)
    text = re.sub(r"\[([^\]]+)\]\((?:\.\./)?(?:rules/)?(\d\d)-[a-z0-9-]+\.md(?:#[^)]*)?\)", lambda m: m.group(1), text)
    text = text.replace("(chapter 14)", "(campaign rules, not in this book)")
    text = re.sub(r"`([^`]*)`", r"\1", text)
    return text


def chapters():
    out = []
    for n in range(1, 10):
        t = chapter(n)
        if n == 9:
            t = sections(t, {"Reading a profile", "Building a force", "Gear", "Skills", "Generic forces"})
            t = re.sub(r"(?ms)^\| Fireteam \| Type \| Models \| Role \|.*?(?=\n\n)", "", t)
            t = replace(t, "The fireteams below are **standard fireteams**: ready-made ones that follow their types. Field one as it stands, or build your own to the type.",
                        "Each faction's **standard fireteams** (ready-made ones that follow their types) are on the site's Fireteams page. Field one as it stands, or build your own to the type.")
            t = re.sub(r"(?m)^The proof-of-concept campaign starts with the \*\*Boarding element\*\*.*\n", "", t)
            t = replace(t, " Cards are printed in `docs/print/ImperatorBlack_generic-cards.pdf`.", "")
            t = re.sub(r"(?m)^\*\*As opposition:\*\*.*\n", "", t)
        out.append(t)
    out.append(noise_chapter())
    c11 = chapter(11)
    c11 = replace(c11, "The app's layout generator follows exactly these steps and tables, so a deck from the app is one the paper procedure could have rolled.\n", "")
    c11 = re.sub(r" \(\[deck sheet\]\([^)]*\)\)", "", c11)
    out.append(c11)
    out.append(chapter(12))
    c13 = chapter(13)
    c13 = replace(c13, "The app's mission generator follows exactly these steps and tables.\n", "")
    c13 = drop_subsection(c13, "Other oppositions")
    c13 = replace(c13, " It is printed as `ImperatorBlack_mission-ship-42-sheet.pdf` in `docs/print/missions/`, made by `tools/generate_mission.py ship --seed 42 --vessel freighter --mission capture --tier 1`.", "")
    c13 = replace(c13, "(`ImperatorBlack_mission-dashboard.pdf`, or the last page of a generated mission sheet)", "(a printed aid, or the last page of a mission sheet)")
    out.append(c13)
    c15 = chapter(15)
    c15 = c15[:c15.index("\n## Troop values")] + "\n\nEvery troop's Troop Value is on its card and on the site's Units page; the unit builder prices custom troops.\n"
    c15 = replace(c15, "*Draft (Phase 7). The costs are Proposed until they have been tested in play.*", "*Draft. The costs are Proposed until they have been tested in play.*")
    c15 = replace(c15, "and the simulator's duels price it best on this row.", "and it prices best on this row in testing.")
    c15 = replace(c15, " (see `docs/design/air-and-void.md`)", "")
    out.append(c15)
    out.append(chapter(16))
    return [clean(t) for t in out]


FRONT = f"""<section class="cover">
<p class="kicker">Imperator Black</p>
<h1 class="title">Rules for players</h1>
<p class="sub">Two-player skirmish rules and the unit builder's rules · version {VERSION} · playtest draft</p>
</section>
<section class="about">
<h1 class="nochap">About this book</h1>
<p>This book holds the rules for playing Imperator Black against another player with your own faction: the core game (chapters 1 to 9), boarding decks and land tables (11 and 12), missions (13), how troops are priced and built (15) and the two-player rules (16).</p>
<p><b>Not in this book.</b> Chapter 10 is the solo opponent, which a two-player game doesn't use; only its noise table is here. Chapter 14 is the campaign. Where a rule mentions an enemy's behavior profile, drill or awareness, it is for solo play: chapter 16 says what replaces it.</p>
<p><b>Factions.</b> Every faction's profiles are on its unit cards and on the site's Units page. Build your own with the unit builder.</p>
<p><b>Proposed.</b> Rules marked Proposed are new and not yet settled by play. Note how they work at the table.</p>
<p><b>Online:</b> <a href="{SITE}#builder">unit builder</a> · <a href="{SITE}guide/">Build your faction guide</a> · <a href="{SITE}#units">Units</a> · <a href="{SITE}#reference">Reference</a></p>
<p class="small">The quick reference's play pages are at the back: print them for the table.</p>
</section>
"""

CSS = """
@page { size: Letter; margin: 0.7in 0.7in 0.75in; }
html { font: 10pt/1.45 "DejaVu Sans", "Helvetica Neue", Arial, sans-serif; color: #1d1f23; }
body { margin: 0; }
h1 { font-size: 20pt; margin: 0 0 10pt; color: #8a1c1c; break-before: page; }
h1.nochap, section.cover h1 { break-before: auto; }
h2 { font-size: 13pt; margin: 16pt 0 4pt; break-after: avoid; }
h3 { font-size: 11pt; margin: 12pt 0 3pt; break-after: avoid; }
p { margin: 0 0 6pt; } ul, ol { margin: 0 0 6pt; padding-left: 18pt; } li { margin-bottom: 2pt; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; font-size: 8.5pt; line-height: 1.3; }
thead th { background: #eee9e6; text-align: left; }
th, td { border-bottom: 0.5pt solid #c9c9c4; padding: 3pt 5pt; vertical-align: top; text-align: left; }
tr { break-inside: avoid; }
a { color: #8a1c1c; }
section.cover { height: 8.6in; display: flex; flex-direction: column; justify-content: center; }
.kicker { letter-spacing: .2em; font-weight: 700; color: #5d636e; margin: 0; }
.title { font-size: 40pt; margin: 6pt 0 10pt; color: #1d1f23; }
.sub { font-size: 12pt; color: #5d636e; }
section.about { break-before: page; }
.small { font-size: 9pt; color: #5d636e; }
"""


def html_body(md_chapters):
    parts = []
    for md in md_chapters:
        parts.append(subprocess.run(["pandoc", "-f", "gfm", "-t", "html5", "--wrap=none"], input=md, capture_output=True,
                                    text=True, check=True).stdout)
    return f"<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Imperator Black: Rules for players</title><style>{CSS}</style></head><body>{FRONT}{''.join(parts)}</body></html>"


def render(doc, pdf):
    from playwright.sync_api import sync_playwright
    chrome = next((p for p in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser") if os.path.exists(p)), None)
    with tempfile.TemporaryDirectory() as d:
        page_file = Path(d) / "rules.html"
        page_file.write_text(doc)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
            pg = b.new_page()
            pg.goto(page_file.as_uri())
            foot = ('<div style="font-size:7pt;color:#777;width:100%;padding:0 0.7in;display:flex;justify-content:space-between;">'
                    f'<span>Imperator Black · Rules for players · v{VERSION} · playtest draft</span><span class="pageNumber"></span></div>')
            pg.pdf(path=str(pdf), format="Letter", print_background=True, display_header_footer=True,
                   header_template="<div></div>", footer_template=foot, prefer_css_page_size=True, outline=True, tagged=True)
            b.close()


def main():
    md = chapters()
    with tempfile.TemporaryDirectory() as d:
        body = Path(d) / "body.pdf"
        render(html_body(md), body)
        w = pypdf.PdfWriter(clone_from=str(body))
        qr = pypdf.PdfReader(str(QR))
        first = len(w.pages)
        for i in QR_PAGES:
            w.add_page(qr.pages[i])
        w.add_outline_item("Quick reference", first)
        w.add_metadata({"/Title": "Imperator Black: Rules for players", "/Author": "Imperator Black"})
        with open(OUT, "wb") as f:
            w.write(f)
    text = "\n".join(p.extract_text() or "" for p in pypdf.PdfReader(str(OUT)).pages)
    leaks = [s for s in ("<!--", "docs/", "tools/", ".md", "content/", "Phase ", "the app ", "the app's") if s in text]
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(pypdf.PdfReader(str(OUT)).pages)} pages" + (f"; check these: {leaks}" if leaks else ""))
    if leaks:
        sys.exit(1)


if __name__ == "__main__":
    main()
