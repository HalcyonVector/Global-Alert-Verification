"""Save the warnings that cannot be fetched later: European wind warnings from
MeteoAlarm's live feeds, and Canadian ones, which their server drops after 30 days."""

import csv
import gzip
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from pipeline import canada
from pipeline.web import Client, run_all

FEED = "https://feeds.meteoalarm.org/api/v1/warnings/feeds-"
# Norway is left out because its full archive stays online.
COUNTRIES = """andorra austria belgium bosnia-herzegovina bulgaria croatia cyprus czechia denmark
estonia finland france germany greece hungary iceland ireland israel italy latvia lithuania
luxembourg malta moldova montenegro netherlands poland portugal republic-of-north-macedonia
romania serbia slovakia slovenia spain sweden switzerland ukraine united-kingdom""".split()
WIND = "1;"  # MeteoAlarm awareness type 1


def value(info, name):
    return next((p["value"] for p in info.get("parameter", []) if p["valueName"] == name), "")


def outline(area, shapes):
    """Keep the shape of an area that has no code, and return its key. Shapes repeat a lot, so each is stored once."""
    shape = {k: area[k] for k in ("areaDesc", "polygon", "circle") if area.get(k)}
    key = "shape:" + hashlib.sha256(json.dumps(shape, sort_keys=True).encode()).hexdigest()[:16]
    shapes[key] = shape
    return key


def wind_rows(country, feed, shapes):
    """One row per wind block, in English where the service writes it. Fills `shapes`."""
    for item in feed.get("warnings", []):
        alert = item["alert"]
        blocks = [i for i in alert.get("info", []) if value(i, "awareness_type").startswith(WIND)]
        languages = [i.get("language", "") for i in blocks]
        keep = next((v for v in languages if v.startswith("en")), languages[0] if blocks else "")
        for info in (i for i in blocks if i.get("language", "") == keep):
            areas = set()
            for area in info.get("area") or []:
                codes = {f"{code['valueName']}:{code['value']}" for code in area.get("geocode") or []}
                areas |= codes or {outline(area, shapes)}
            yield {
                "id": alert["identifier"],
                "country": country,
                "sent": alert["sent"],
                "type": alert.get("msgType", ""),
                "references": alert.get("references", ""),
                "level": value(info, "awareness_level"),
                "event": info.get("event", ""),
                "onset": info.get("onset") or info.get("effective", ""),
                "expires": info.get("expires", ""),
                "headline": info.get("headline", ""),
                "text": info.get("description", ""),
                "areas": sorted(areas),
            }


def add_new(rows, folder):
    """Append rows not stored yet, one file per month sent. Returns how many were new."""
    folder.mkdir(parents=True, exist_ok=True)
    stored = set()
    for path in sorted(folder.glob("*.jsonl")):
        for line in path.read_text(encoding="utf-8").splitlines():
            stored.add(line)
    new = 0
    for row in rows:
        line = json.dumps(row, ensure_ascii=False, sort_keys=True)
        if line in stored:
            continue
        stored.add(line)
        new += 1
        with (folder / f"{row['sent'][:7]}.jsonl").open("a", encoding="utf-8", newline="\n") as out:
            out.write(line + "\n")
    return new


def add_shapes(shapes, path):
    """Append the outlines not stored yet."""
    path.parent.mkdir(parents=True, exist_ok=True)
    old = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    stored = {json.loads(line)["key"] for line in old}
    with path.open("a", encoding="utf-8", newline="\n") as out:
        for key in sorted(shapes.keys() - stored):
            out.write(json.dumps({"key": key} | shapes[key], ensure_ascii=False) + "\n")


def europe(folder):
    client = Client(pause=0.5, retries=3, timeout=60)
    shapes = {}

    def one(country):
        try:
            feed = json.loads(client.get(FEED + country) or b"{}")
            return list(wind_rows(country, feed, shapes)), None
        except (RuntimeError, ValueError, KeyError) as exc:
            return [], f"{country}: {exc!r}"

    results = run_all([lambda c=c: one(c) for c in COUNTRIES], workers=4)
    failed = [error for _, error in results if error]
    add_shapes(shapes, folder / "shapes" / "shapes.jsonl")
    return add_new([row for rows, _ in results for row in rows], folder), failed


def canadian(folder, days=3):
    """Keep the wind bulletins of the last few days, whole and compressed."""
    canada.fetch(days)
    folder.mkdir(parents=True, exist_ok=True)
    new = 0
    for path in sorted((canada.FOLDER / "cap").glob("*.cap")):
        target = folder / (path.name + ".gz")
        data = path.read_bytes()
        if not target.exists() and canada.parse_cap(data)["blocks"]:
            target.write_bytes(gzip.compress(data, mtime=0))
            new += 1
    return new


def main(data):
    now = datetime.now(timezone.utc)
    log = data / "runs.csv"
    past = log.read_text(encoding="utf-8").splitlines() if log.exists() else []
    done_today = any(r.startswith(f"{now:%Y-%m-%d}") and r.split(",")[2] for r in past)
    added, failed = europe(data / "europe")
    canadian_new = "" if done_today else canadian(data / "canada")
    with log.open("a", encoding="utf-8", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        if not past:
            writer.writerow(["run", "europe_new", "canada_new", "feeds_failed"])
        writer.writerow([f"{now:%Y-%m-%dT%H:%MZ}", added, canadian_new, len(failed)])
    print(added, "new European rows,", canadian_new or 0, "new Canadian bulletins")
    print(*failed, sep="\n")
    # A few feeds are often down. Half of them down means something is wrong here.
    return len(failed) > len(COUNTRIES) // 2


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else "data")))
