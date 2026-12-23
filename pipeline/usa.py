"""US National Weather Service wind warnings, from the Iowa Environmental Mesonet archive.

Two products are used: Wind Advisory (WI.Y) and High Wind Warning (HW.W). Each row is
one warning for one forecast zone, with its first issue time and how it ended. The
expected gust is only in the text, so the first bulletin of each warning is fetched too.
"""

import csv
import io
import re

from pipeline.airports import load_stations
from pipeline.web import CACHE, Client, run_all

SITE = "https://mesonet.agron.iastate.edu/"
FOLDER = CACHE / "usa"
YEARS = range(2019, 2027)
ZONE_LINE = re.compile(r"^[A-Z]{2}[CZ]\d{3}[A-Z0-9>\-\r\n]*?-\d{6}-\s*$", re.M)


def fetch():
    client = Client(pause=2, timeout=300)

    def year_file(year):
        end = f"{year + 1}-01-01T00:00Z" if year < 2026 else "2026-05-01T00:00Z"
        params = {
            "accept": "csv", "sts": f"{year}-01-01T00:00Z", "ets": end,
            "phenomena": "WI,HW", "significance": "Y,W", "limitps": "1",
        }  # fmt: skip
        return client.save(SITE + "cgi-bin/request/gis/watchwarn.py", FOLDER / f"{year}.csv", params)

    run_all([lambda y=y: year_file(y) for y in YEARS], workers=2)

    texts = Client(pause=0.15)
    names = sorted({row["product_id"] for row in load()})
    print(len(names), "US bulletins", flush=True)
    run_all(
        [
            lambda n=n: texts.save(f"{SITE}api/1/nwstext/{n}", FOLDER / "text" / f"{n}.txt")
            for n in names
        ],
        workers=4,
    )


def load():
    """Rows for the zones that hold a sampled airport."""
    zones = {s["zone"] for s in load_stations().values() if s["country"] == "US"}
    rows = []
    for year in YEARS:
        text = (FOLDER / f"{year}.csv").read_text(encoding="utf-8")
        rows += [row for row in csv.DictReader(io.StringIO(text)) if row["ugc"] in zones]
    return rows


def zones_in(line):
    """'COZ030>032-035-091500-' to {'COZ030', 'COZ031', 'COZ032', 'COZ035'}."""
    found, prefix = set(), ""
    for part in re.sub(r"\s", "", line).split("-"):
        if re.fullmatch(r"\d{6}", part) or not part:
            continue
        if part[0].isalpha():
            prefix, part = part[:3], part[3:]
        first, _, last = part.partition(">")
        if first.isdigit():
            found |= {f"{prefix}{n:03d}" for n in range(int(first), int(last or first) + 1)}
    return found


def segment(text, zone):
    """The part of a bulletin that covers one zone. Bulletins hold several, split by $$."""
    for part in text.split("$$"):
        header = ZONE_LINE.search(part)
        if header and zone in zones_in(header.group(0)):
            return part[header.end() :]
    return ""


def bulletin(name):
    path = FOLDER / "text" / f"{name}.txt"
    return path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""


if __name__ == "__main__":
    fetch()
