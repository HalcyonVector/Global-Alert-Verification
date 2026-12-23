"""Environment Canada warnings. The public server keeps the last 30 days."""

import re
from datetime import datetime, timedelta, timezone

from lxml import etree

from pipeline.web import CACHE, Client, run_all

ROOT = "https://dd.weather.gc.ca/"
FOLDER = CACHE / "canada"
LINK = re.compile(r'href="([^"?/][^"]*)"')


def links(page):
    return LINK.findall(page.decode("utf-8", "replace")) if page else []


def fetch(days=30):
    """Save every warning bulletin (header WW). Statements on other topics are skipped."""
    client = Client(pause=0.1)
    today = datetime.now(timezone.utc).date()
    dates = [(today - timedelta(days=n)).strftime("%Y%m%d") for n in range(1, days + 1)]

    def listing(url):
        return [url + name for name in links(client.get(url))]

    level = [f"{ROOT}{d}/WXO-DD/alerts/cap/{d}/" for d in dates]
    for _ in range(3):  # office, hour, file
        found = run_all([lambda u=u: listing(u) for u in level], workers=8)
        level = [url for group in found for url in group]
    files = [u for u in level if u.rsplit("/", 1)[1].startswith("T_WW") and u.endswith(".cap")]
    print(len(level), "Canadian files,", len(files), "warning bulletins", flush=True)
    run_all(
        [lambda u=u: client.save(u, FOLDER / "cap" / u.rsplit("/", 1)[1]) for u in files], workers=8
    )


def parse_cap(data):
    """One warning message. It can hold several blocks, such as one for areas where the
    warning is in effect and one for areas where it has ended. Only wind blocks in
    English are kept, because every message repeats them in French."""
    root = etree.fromstring(data, etree.XMLParser(resolve_entities=False, no_network=True))

    def text(node, name):
        return (node.findtext(f"{{*}}{name}") or "").strip()

    blocks = []
    for info in root.findall("{*}info"):
        if not text(info, "language").startswith("en"):
            continue
        extra = {
            text(p, "valueName").rsplit(":", 1)[-1]: text(p, "value")
            for p in info.findall("{*}parameter")
        }
        if text(info, "event") != "wind" or extra.get("Alert_Type") != "warning":
            continue
        rings = []
        for node in info.iterfind("{*}area/{*}polygon"):
            points = [pair.split(",") for pair in (node.text or "").split()]
            rings.append([(float(lon), float(lat)) for lat, lon in points])
        blocks.append(
            {
                "active": not text(info, "headline").endswith("ended"),
                "color": extra.get("Colour", ""),
                "onset": _time(text(info, "onset") or text(info, "effective")),
                "expires": _time(extra.get("Event_End_Time") or text(info, "expires")),
                "text": text(info, "description"),
                "rings": rings,
            }
        )
    return {
        "id": text(root, "identifier"),
        "sent": _time(text(root, "sent")),
        "replaces": [ref.split(",")[1] for ref in text(root, "references").split() if "," in ref],
        "blocks": blocks,
    }


def _time(value):
    """Times end in -00:00 or Z, and both mean UTC."""
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def load():
    messages = [parse_cap(p.read_bytes()) for p in sorted((FOLDER / "cap").glob("*.cap"))]
    return [m for m in messages if m["blocks"]]


if __name__ == "__main__":
    fetch()
