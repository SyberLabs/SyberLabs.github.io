#!/usr/bin/env python3
"""Write the PorchLight demo's test fixtures and its recorded data from a checkout of PorchLight.

    python test/porchlight/make-fixtures.py <porchlight checkout> <this site's checkout>

It runs PorchLight's own Python (app/guardrails.py, app/llm.py, app/research.py, app/pipeline.py) with no
API key set, which is the repository's keyless demo mode, and writes:

    test/porchlight/fixtures.json            what the Python returns, for test/porchlight/rules.test.mjs
    mateo/porchlight/vendor/recorded.js      the repository's committed demo cache, for the page

Needs Python 3.11+ with pydantic, python-dotenv and httpx (PorchLight's own imports). Run it on a scratch copy of the
checkout: the pipeline cases write data/pins.json there. Never edit either output by hand.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

for key in ("TYPESAFE_API_KEY", "PARALLEL_API_KEY", "COMPOSIO_API_KEY", "NVIDIA_API_KEY", "LLM_API_KEY", "LLM_BASE_URL",
            "LLM_MODEL", "SHEET_ID", "GOOGLE_SHEET_ID", "SLACK_CHANNEL", "PARALLEL_MONITOR_WEBHOOK_URL"):
    os.environ.pop(key, None)
os.environ["DEMO_MODE"] = "1"

CHECKOUT = Path(sys.argv[1]).resolve()
SITE = Path(sys.argv[2]).resolve()
COMMIT = sys.argv[3] if len(sys.argv) > 3 else subprocess.run(
    ["git", "-C", str(CHECKOUT), "rev-parse", "--short=7", "HEAD"], capture_output=True, text=True).stdout.strip()
sys.path.insert(0, str(CHECKOUT))

from app import cache, config, guardrails, llm, pipeline, research, store  # noqa: E402
from app.models import CATEGORIES, Pin, RoutingCard, now_iso  # noqa: E402

EMERGENCY_NOTES = [
    "there is a gas leak on the corner", "streetlight is out", "Strong gas leak smell near the corner store",
    "I smell gas really strongly outside the corner store, the whole block reeks", "it smells of gas by the bus stop",
    "smelling gas near the school", "There is a fire in the trash can", "FIRE at 16th and Mission!",
    "fireworks debris all over the street", "campfire smell from the park", "someone fired a nail gun at the site",
    "smoke coming from the building next door", "the smoke shop sign is broken", "smoker's litter everywhere",
    "loud explosion heard near the substation", "a cyclist is injured on Valencia", "risk of injury from the broken glass",
    "multiple injuries reported", "this could injure someone", "man bleeding on the sidewalk",
    "person unconscious at the bus stop", "he is not breathing", "assault happening outside the bar",
    "someone has a gun", "gunshot sounds last night", "there was a shooting on 24th", "active shooter",
    "a man got stabbed", "break in in progress at the corner store", "breakin in progress", "crime in progress",
    "active threat near the school", "downed power line across the road", "downed line on Folsom",
    "live wire hanging from the pole", "someone is trapped in the elevator", "a child is drowning in the pool",
    "medical emergency at the plaza", "Deep pothole in the right lane, bikes are swerving around it.",
    "Loud generator running overnight behind the building, unclear who owns it.", "exposed wire, very unsafe",
    "car crash with people hurt", "a man collapsed and is not moving", "", "Fire hydrant leaking on Bryant",
    "\u00e9fire test", "fire\u00e9 test", "the FIRE\u2014it is spreading", "apartment fire next door",
    "Streetlight out at Valencia and 18th, very dark at night.", "Huge pothole on 24th St near Folsom, cars swerving.",
    "Fresh graffiti tags all over the mural on Balmy Alley.",
    "Big tree branch cracked and hanging over the sidewalk at 19th and Dolores.",
]

SCRUB_TEXTS = [
    "call bob@example.com please", "ring 415-555-0199 anytime", "(415) 555-0123 is my cell", "+1 415 555 0100",
    "1-415-555-0100", "415.555.0100", "4155550100", "12345678901234", "my SSN is 123-45-6789", "apt 4B, 3rd floor",
    "Apartment #12", "unit 7", "Suite 200", "ste. 5", "STE. 400 upstairs", "unit#5", "Unit # 5", "apt.3",
    "united front", "aptly named", "suite-life", "broken step on the stairs", "my apartment building's light is out",
    "  lots   of\n\nspace\there  ", "x" * 600, "\u00e9mail: jos\u00e9@ex\u00e4mple.com ok", "contact: a.b+c@d-e.co.uk.",
    "two phones 415-555-0101 and (628) 555-0102", "ID 123-45-6789 and 987-65-4321", "", "no personal data here",
    "tab\tand\u00a0nbsp\u2003em space", "ends with spaces   ", "\u0661\u0662\u0663-\u0664\u0665-\u0666\u0667\u0668\u0669 arabic digits",
    "Streetlight out at Valencia and 18th, very dark at night. reach me at 415-555-0199",
    "Streetlight out at Valencia and 18th, very dark at night. reach me at [phone removed]",
    "apartment fire next door", "a" * 495 + " bob@example.com", "\U0001F600" * 510,
]

CATEGORY_NOTES = [
    "streetlight out, very dark", "Street light flickering", "lamp post knocked over", "the light is out on my block",
    "light out", "it is dark at night here", "pothole on Folsom", "the road is cracked", "road crack near the school",
    "pavement is buckling", "sinkhole forming", "sidewalk slab lifted by tree roots", "missing curb ramp",
    "hard to pass with a wheelchair", "not accessible", "tripping hazard", "graffiti on the wall",
    "someone tagged the door", "tagging on the bus", "new tag on the mailbox", "tags everywhere", "hashtag painted",
    "spray paint on the fence", "illegal dumping", "mattress on the corner", "a couch on the curb", "trash pile",
    "construction debris", "abandoned sofa", "abandoned furniture", "tree fell", "branch hanging", "large limb down",
    "canopy blocking the sign", "roots breaking the path", "bus stop sign missing", "bus shelter broken", "muni stop",
    "transit pole bent", "bart entrance", "shelter glass shattered", "water pooling", "sewer smell", "hydrant open",
    "leak from the main", "flooding at the corner", "blocked drain", "catch basin clogged", "noise at night",
    "loud music", "music all night", "car alarm", "parking meter broken", "blocked driveway", "double parked truck",
    "doublepark", "abandoned car", "abandoned vehicle", "something else entirely", "Stop sign down on Mission Street",
    "exposed wire, very unsafe", "minor scratch", "small crack", "cosmetic damage", "faded paint", "slight lean",
    "dangerous hole", "hazard on the path", "live wire", "very deep hole", "blocking the whole sidewalk",
    "blocking the sidewalk", "", "Streetlight out at Valencia and 18th, very dark at night.",
    "Huge pothole on 24th St near Folsom, cars swerving.", "Fresh graffiti tags all over the mural on Balmy Alley.",
    "Big tree branch cracked and hanging over the sidewalk at 19th and Dolores.",
    "Loud generator running overnight behind the building, unclear who owns it.",
    "White van with two flat tires has not moved from this corner in over a week.",
]

URLS = [
    "https://www.sf.gov/report-problem-streetlight", "https://www.sfmta.com/services/enforcement-requests",
    "http://sf.gov", "https://example.io/form", "https://sf-report-center.example.net/streetlights", "", "not a url",
    "https://city.org/x", "https://city.us/x", "ftp://files.gov/x", "https://WWW.SF.GOV/Path", "https://sf.gov.evil.io/x",
    "https://evil.io/sf.gov", "//sf.gov/x", "https://user@sf.gov:8443/x", "https://[::1]:8443/x", "https://[bad/x",
    "https://a@b@city.gov/x", "HTTPS://City.GOV", "https://city.gov?x=1", "https://city.gov#top", "mailto:someone@city.gov",
    "https://[notip]/x", "https://[2001:db8::1]/x", " https://city.gov/x", "https://city.gov:443", "https://sf.gov./x",
]

RETAG = [
    ("[PIN-bx] Report: Huge pothole on 24th St near Folsom St", "a1b2c3", "road_pothole", "24th St and Folsom St"),
    ("Streetlight out", "0f0f0f", "streetlight", "Valencia St and 18th St"),
    ("", "abc123", "sidewalk_accessibility", ""), ("   ", "abc123", "tree", "the Mission"),
    ("[PIN-] x", "abc123", "other", "h"), ("[pin-old] lower case tag stays", "abc123", "other", "h"),
    ("[PIN-a][PIN-b] two tags", "abc123", "other", "h"), ("S" * 300, "abc123", "other", "h"),
]


def card_dict(card: RoutingCard) -> dict:
    return card.model_dump()


def route_entries() -> list[dict]:
    """Every routing card in the committed cache, in file order, with what the source check makes of it."""
    out = []
    for path in sorted(config.CACHE_DIR.glob("llm_route_*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        inp, value = raw["input"], raw["value"]
        card = llm._coerce(dict(value))
        allowed = {s["url"] for s in inp["snips"]}
        checked = guardrails.enforce_sources(card.model_copy(deep=True), allowed)
        verified, reason = guardrails.verify_card(checked)
        out.append({
            "file": path.name, "note": inp["note"], "hint": inp["hint"], "model": inp.get("model", ""),
            "prompt": inp.get("prompt"), "snippets": [{"url": s["url"]} for s in inp["snips"]],
            "card": card_dict(card), "checked": card_dict(checked), "verified": verified, "reason": reason,
        })
    return out


def tampered(entry: dict) -> list[dict]:
    """The source check on a recorded card that has been changed, as the page's two buttons change it."""
    allowed = [s["url"] for s in entry["snippets"]]
    cases = []
    variants = {
        "invented link on another site": lambda c: c.update(channel_url="https://sf-report-center.example.net/report"),
        "invented link on a cited site": lambda c: c.update(channel_url="https://www.sf.gov/a-page-that-was-never-returned"),
        "invented sources": lambda c: c.update(sources=[{"title": "City report centre", "url": "https://sf-report-center.example.net/report"}]),
        "no agency": lambda c: c.update(agency="  "),
        "no link": lambda c: c.update(channel_url=""),
        "link on an untrusted ending": lambda c: c.update(channel_url="https://report.example.io/x", sources=[{"title": "x", "url": "https://report.example.io/x"}]),
    }
    for name, change in variants.items():
        data = json.loads(json.dumps(entry["card"]))
        change(data)
        card = RoutingCard.model_validate(data)
        extra = ["https://report.example.io/x"] if name == "link on an untrusted ending" else []
        checked = guardrails.enforce_sources(card.model_copy(deep=True), set(allowed + extra))
        verified, reason = guardrails.verify_card(checked)
        cases.append({"name": f"{entry['file']}: {name}", "card": data, "allowed": allowed + extra,
                      "checked": card_dict(checked), "verified": verified, "reason": reason})
    return cases


def run_pipeline(pin_id: str, note: str, lat: float, lng: float, hint: str = "") -> dict:
    """One pin through the real pipeline with no keys, as POST /pins does it (scrub, store, run)."""
    stamp = now_iso()
    stored = guardrails.scrub(note)
    store.add(Pin(id=pin_id, created_at=stamp, updated_at=stamp, lat=lat, lng=lng, note=stored,
                  address_hint=hint, status="routing"))
    pin = pipeline.run(pin_id)
    assert pin is not None
    keep = ("note", "address_hint", "category", "severity", "summary", "agency", "channel", "channel_url",
            "already_reported", "status", "emergency", "needs_human_reason", "draft_subject", "draft_body")
    data = pin.model_dump()
    return {"pin_id": pin_id, "typed": note, "lat": lat, "lng": lng, "hint": hint,
            "pin": {k: data[k] for k in keep} | {"sources": data["sources"]},
            "trace": [{"step": t["step"], "tool": t["tool"], "ok": t["ok"], "detail": t["detail"]} for t in data["trace"]]}


def main() -> None:
    routes = route_entries()
    agency = {c: research.find_agency(c) for c in CATEGORIES}

    store.reset()
    pipeline_cases = [
        run_pipeline("f1x001", "Streetlight out at Valencia and 18th, very dark at night.", 37.76150, -122.42180),
        run_pipeline("f1x002", "Streetlight out at Valencia and 18th, very dark at night. reach me at 415-555-0199", 37.76150, -122.42180),
        run_pipeline("f1x003", "Strong gas leak smell near the corner store", 37.765, -122.4196),
        run_pipeline("f1x004", "Loud generator running overnight behind the building, unclear who owns it.", 37.76117, -122.42623),
        run_pipeline("f1x005", "Huge pothole on 24th St near Folsom, cars swerving.", 37.7523, -122.4144, "24th St and Folsom St"),
        run_pipeline("f1x006", "White van with two flat tires has not moved from this corner in over a week.", 37.76330, -122.41060),
    ]
    store.reset()

    fallback = []
    for i, (note, cat_hint) in enumerate([
        ("Loud generator running overnight behind the building, unclear who owns it.", "Dolores St and 18th St"),
        ("something else entirely", ""), ("Deep pothole, very unsafe", "near Valencia St and 24th St"),
        ("minor graffiti tag", "the Mission"), ("", "San Francisco"),
    ]):
        snippets = agency[llm.rule_category(note)]
        fallback.append({"pin_id": f"fb{i:04d}", "note": note, "hint": cat_hint, "snippets": snippets,
                         "card": card_dict(llm.fallback_card(f"fb{i:04d}", note, cat_hint, snippets))})

    retag = []
    for subject, pin_id, category, hint in RETAG:
        card = RoutingCard(category=category)  # type: ignore[arg-type]
        retag.append({"subject": subject, "pin_id": pin_id, "category": category, "hint": hint,
                      "out": llm._retag(subject, pin_id, card, hint)})

    verify = [{"name": f"{e['file']}: as recorded", "card": e["card"], "allowed": [s["url"] for s in e["snippets"]],
               "checked": e["checked"], "verified": e["verified"], "reason": e["reason"]} for e in routes]
    for entry in routes:
        verify += tampered(entry)

    fixtures = {
        "source": f"sykosyber/porchlight at {COMMIT}: app/guardrails.py, app/llm.py, app/research.py and "
                  "app/pipeline.py, run with no API key (the repository's keyless demo mode)",
        "prompt_version": llm.PROMPT_VERSION,
        "emergency_message": guardrails.EMERGENCY_MESSAGE,
        "emergency": [[n, guardrails.is_emergency(n)] for n in EMERGENCY_NOTES],
        "scrub": [[t, guardrails.scrub(t)] for t in SCRUB_TEXTS],
        "category": [[n, llm.rule_category(n), llm.rule_severity(n)] for n in CATEGORY_NOTES],
        "site": [[u, guardrails._host(u)] for u in URLS],
        "plausible": [[u, guardrails.url_is_plausible(u)] for u in URLS],
        "verify": verify, "fallback": fallback, "retag": retag, "pipeline": pipeline_cases,
    }
    target = SITE / "test" / "porchlight" / "fixtures.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(fixtures, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    triage = []
    for path in sorted(config.CACHE_DIR.glob("jev_triage_*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        triage.append({"note": raw["input"]["note"], **raw["value"]})

    recorded = {
        "SOURCE": {"repository": "sykosyber/porchlight", "commit": COMMIT, "license": "MIT"},
        "PROMPT_VERSION": llm.PROMPT_VERSION,
        "CATEGORIES": list(CATEGORIES),
        "AGENCY": agency,
        "ROUTES": [{k: e[k] for k in ("file", "note", "hint", "model", "prompt", "snippets", "card")} for e in routes],
        "TRIAGE": triage,
    }
    lines = [
        "// @ts-nocheck",
        f"// Generated by test/porchlight/make-fixtures.py from sykosyber/porchlight at {COMMIT} (MIT License; see LICENSE.txt",
        "// beside this page): the repository's committed demo cache (data/cache/), as its keyless demo mode reads it.",
        "// Never edit this file: regenerate it from the repository.",
    ]
    for name, value in recorded.items():
        lines.append(f"export const {name} = {json.dumps(value, ensure_ascii=False, indent=1)};")
    out = SITE / "mateo" / "porchlight" / "vendor" / "recorded.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"prompt version {llm.PROMPT_VERSION}; {len(routes)} routing cards, {len(triage)} model checks, "
          f"{sum(len(v) for v in fixtures.values() if isinstance(v, list))} fixture cases")


if __name__ == "__main__":
    main()
