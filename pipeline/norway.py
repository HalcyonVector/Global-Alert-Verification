"""MET Norway wind warnings from the MetAlerts archive (January 2019 to April 2026).

The archive index is GeoJSON, one request per month. It has no sent time and no
link between a warning and its updates, so each CAP file is fetched as well.
The trigger level in these files is a mean wind before 2023 and a gust after, so it is
not used. See docs/wind_method.md.
"""

import json
from datetime import datetime

from lxml import etree

from pipeline.web import CACHE, Client, run_all

URL = "https://api.met.no/weatherapi/metalerts/2.0/"
FOLDER = CACHE / "norway"
FIRST, LAST = (2019, 1), (2026, 4)


def months():
    year, month = FIRST
    while (year, month) <= LAST:
        yield f"{year}-{month:02d}"
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)


def fetch():
    client = Client(pause=0.15)

    def index(period):
        params = {"period": period, "geographicDomain": "land", "event": "wind"}
        return client.save(URL + "archive.json", FOLDER / "index" / f"{period}.json", params)

    run_all([lambda p=p: index(p) for p in months()], workers=4)
    wanted = [(p, f["properties"]["id"]) for p in months() for f in _features(p)]
    print(len(wanted), "Norwegian wind messages", flush=True)

    def cap(period, name):
        params = {"period": period, "cap": name}
        return client.save(URL + "archive", FOLDER / "cap" / f"{name}.xml", params)

    run_all([lambda p=p, n=n: cap(p, n) for p, n in wanted], workers=4)


def _features(period):
    path = FOLDER / "index" / f"{period}.json"
    return json.loads(path.read_text(encoding="utf-8"))["features"]


def parse_cap(data):
    root = etree.fromstring(data, etree.XMLParser(resolve_entities=False, no_network=True))

    def text(node, name):
        return (node.findtext(f"{{*}}{name}") or "").strip()

    blocks = root.findall("{*}info")
    info = next((b for b in blocks if text(b, "language").startswith("no")), blocks[0])
    extra = {text(p, "valueName"): text(p, "value") for p in info.findall("{*}parameter")}
    # "2; yellow; Moderate"
    color = extra.get("awareness_level", ";").split(";")[1].strip()
    rings = []
    for node in info.iterfind("{*}area/{*}polygon"):
        points = [pair.split(",") for pair in (node.text or "").split()]
        rings.append([(float(lon), float(lat)) for lat, lon in points])
    return {
        "id": text(root, "identifier"),
        "sent": datetime.fromisoformat(text(root, "sent")),
        "kind": text(root, "msgType"),
        "replaces": [ref.split(",")[1] for ref in text(root, "references").split() if "," in ref],
        "incident": text(root, "incidents"),
        "onset": datetime.fromisoformat(text(info, "onset") or text(info, "effective")),
        "expires": datetime.fromisoformat(text(info, "expires")),
        "color": color,
        "text": text(info, "description"),
        "rings": rings,
    }


def load():
    return [parse_cap(p.read_bytes()) for p in sorted((FOLDER / "cap").glob("*.xml"))]


if __name__ == "__main__":
    fetch()
