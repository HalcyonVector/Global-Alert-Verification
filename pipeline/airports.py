"""Airport weather stations and their wind reports, from the Iowa Environmental Mesonet.

US stations are a fixed random sample. A station is used only if it is a full ASOS
(those report the peak wind of each hour), has a forecast zone and has run since 2018.
Norway and Canada use every airport that reports. In Canada those have codes that begin
with CY or CZ. The rest are automatic stations, many of them on exposed islands.
"""

import json
import random
import sys

from pipeline.web import CACHE, Client, run_all

SITE = "https://mesonet.agron.iastate.edu/"
FOLDER = CACHE / "airports"
SAMPLE, SEED = 160, 20261224
STATES = (
    "AL AZ AR CA CO CT DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY "
    "NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split()
PROVINCES = "AB BC MB NB NF NS NT NU ON PE QC SK YT".split()


def networks(country):
    if country == "NO":
        return ["NO__ASOS"]
    if country == "CA":
        return [f"CA_{p}_ASOS" for p in PROVINCES]
    return [f"{s}_ASOS" for s in STATES]


def fetch_stations():
    client = Client(pause=0.5)
    names = [n for c in ("NO", "CA", "US") for n in networks(c)]
    run_all(
        [
            lambda n=n: client.save(f"{SITE}geojson/network/{n}.geojson", FOLDER / "nets" / f"{n}.json")
            for n in names
        ],
        workers=4,
    )
    stations = {}
    for country in ("NO", "CA", "US"):
        rows = []
        for name in networks(country):
            path = FOLDER / "nets" / f"{name}.json"
            if path.exists():
                rows += json.loads(path.read_text(encoding="utf-8"))["features"]
        for row in _choose(country, rows):
            info = row["properties"]
            stations[info["sid"]] = {
                "country": country,
                "name": info["sname"],
                "region": info["state"] or "",
                "zone": info.get("ugc_zone") or "",
                "elevation": info["elevation"],
                "lon": row["geometry"]["coordinates"][0],
                "lat": row["geometry"]["coordinates"][1],
            }
    (FOLDER / "stations.json").write_text(json.dumps(stations, indent=1), encoding="utf-8")
    return stations


def _choose(country, rows):
    rows = [r for r in rows if r["properties"]["online"]]
    if country == "CA":
        return [r for r in rows if r["properties"]["sid"][:2] in ("CY", "CZ")]
    if country == "NO":
        return rows
    fit = [
        r
        for r in rows
        if r["properties"].get("ugc_zone")
        and r["properties"]["attributes"].get("IS_AWOS") != "1"
        and (r["properties"]["archive_begin"] or "9999") < "2018"
        and len(r["properties"]["sid"]) == 3
    ]
    fit.sort(key=lambda r: r["properties"]["sid"])
    return random.Random(SEED).sample(fit, min(SAMPLE, len(fit)))


def load_stations():
    return json.loads((FOLDER / "stations.json").read_text(encoding="utf-8"))


def fetch_reports(country):
    """One file per group of stations and year. The archive asks for few, slow requests."""
    client = Client(pause=4, timeout=600)
    names = sorted(s for s, v in load_stations().items() if v["country"] == country)
    if country == "CA":
        spans = [((2026, 11, 20), (2026, 12, 25))]
    else:
        spans = [((y, 1, 1), (y + 1, 1, 1) if y < 2026 else (2026, 5, 1)) for y in range(2019, 2027)]
    size = 200 if country == "CA" else 40
    for (y1, m1, d1), (y2, m2, d2) in spans:
        for n in range(0, len(names), size):
            params = {
                "station": names[n : n + size],
                "data": ["sknt", "gust", "peak_wind_gust"],
                "tz": "Etc/UTC", "format": "onlycomma", "latlon": "no",
                "missing": "empty", "report_type": ["3", "4"],
                "year1": y1, "month1": m1, "day1": d1, "year2": y2, "month2": m2, "day2": d2,
            }  # fmt: skip
            client.save(
                SITE + "cgi-bin/request/asos.py", FOLDER / "wind" / f"{country}_{y1}_{n}.csv", params
            )
            print(country, y1, n, flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "stations":
        chosen = fetch_stations()
        print({c: sum(s["country"] == c for s in chosen.values()) for c in ("NO", "CA", "US")})
    else:
        fetch_reports(sys.argv[1])
