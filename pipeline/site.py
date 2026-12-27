"""Collect everything the page shows into web/public/data.json."""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline import warnings, winds
from pipeline.airports import load_stations
from pipeline.model import PREDICTIONS
from pipeline.score import CLOSE, SCORED, SLACK, STORMS, minutes

OUT = Path("web/public/data.json")
CASES = Path("pipeline/replays.json")
SPEED = {"NO": ("m/s", 1.0), "US": ("mph", 1 / 0.44704), "CA": ("km/h", 3.6)}


# The station list drops Norwegian letters and cuts some Canadian names short.
PROPER = {
    "ENAL": "Ålesund", "ENAN": "Andøya", "ENBN": "Brønnøysund", "ENBO": "Bodø", "ENBS": "Båtsfjord",
    "ENBV": "Berlevåg", "ENFL": "Florø", "ENHV": "Honningsvåg", "ENMS": "Mosjøen", "ENOL": "Ørland",
    "ENOV": "Ørsta-Volda", "ENRO": "Røros", "ENSR": "Sørkjosen", "ENST": "Sandnessjøen",
    "ENTC": "Tromsø", "CYAY": "St. Anthony", "CYDQ": "Dawson Creek", "CYGP": "Gaspé",
    "CYGR": "Îles-de-la-Madeleine", "CYGV": "Havre-Saint-Pierre", "CYHE": "Hope", "CYHU": "Montréal Saint-Hubert",
    "CYMX": "Montréal Mirabel", "CYNA": "Natashquan", "CYQB": "Québec City", "CYQY": "Sydney",
    "CYRQ": "Trois-Rivières", "CYUL": "Montréal Trudeau", "CYXJ": "Fort St. John", "CYYT": "St. John's",
    "CYYY": "Mont-Joli", "CYBW": "Springbank", "CZSP": "St. Peters, PEI", "ORD": "Chicago O'Hare",
    "DPA": "Chicago DuPage", "MYL": "McCall", "AIZ": "Lake Ozark", "PWC": "Pine River",
}  # fmt: skip


def tidy(name):
    """Station names come in capitals with short forms and remarks in brackets."""
    name = name.split("/")[0].split("(")[0].replace("_", " ").strip()
    words = [w.capitalize() if w.isupper() else w for w in name.split()]
    full = {"Intl": "International", "Muni": "Municipal", "Rgnl": "Regional", "Co": "County",
            "Ap": "Airport", "Afb": "AFB", "Arpt": "Airport", "Reg": "Regional"}  # fmt: skip
    words = [full.get(w, w) for w in words]
    while len(words) > 1 and words[-1] in {
        "Airport",
        "Municipal",
        "International",
        "Regional",
        "County",
        "Downtown",
        "Fld",
    }:
        words.pop()
    return " ".join(words)


def replay(case, scored, airports, stations):
    """One warning at one airport, with the wind before, during and after it."""
    rows = scored[(scored["airport"] == case["airport"])]
    rows = rows[rows["start"].dt.strftime("%Y-%m-%d") == case["day"]]
    row = rows.iloc[0]
    start, end = (int(minutes(rows[c]).iloc[0]) for c in ("start", "end"))
    airport = airports[case["airport"]]
    pad = max(180, (end - start) // 5)
    a, b = np.searchsorted(airport.minute, [start - SLACK - pad, end + SLACK + pad])
    unit, scale = SPEED[row["country"]]
    return {
        **{k: case[k] for k in ("title", "note")},
        "country": row["country"],
        "airport": case["airport"],
        "name": PROPER.get(case["airport"]) or tidy(stations[case["airport"]]["name"]),
        "level": row["level"],
        "issued": int(minutes(rows["issued"]).iloc[0]),
        "start": start,
        "end": end,
        "gust": round(row["gust"], 2),
        "unit": unit,
        "scale": round(scale, 5),
        "ratio": round(row["ratio"], 3),
        "wind": [[int(m), round(float(v), 1)] for m, v in zip(airport.minute[a:b], airport.body[a:b])],
    }


def main():
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    stations, airports = load_stations(), winds.load([c["airport"] for c in cases])
    scored = pd.read_parquet(SCORED).dropna(subset=["ratio", "chance_close"])
    storms = pd.read_parquet(STORMS)
    predicted = pd.read_parquet(PREDICTIONS)
    predicted = predicted[predicted["test"]]
    table = pd.read_parquet(warnings.TABLE)

    chance = predicted.set_index(["airport", "id", "issued"])["p_logistic"].to_dict()
    places = []
    for name, group in scored.groupby("airport"):
        info = stations[name]
        spells = storms[storms["airport"] == name]
        places.append(
            {
                "id": name,
                "name": PROPER.get(name) or tidy(info["name"]),
                "region": info["region"],
                "country": info["country"],
                "lon": round(info["lon"], 3),
                "lat": round(info["lat"], 3),
                "n": len(group),
                "median": round(group["ratio"].median(), 3),
                "reached": int((group["ratio"] >= 1).sum()),
                "close": int((group["ratio"] >= CLOSE).sum()),
                "storms": len(spells),
                "unwarned": int((spells["state"] == "none").sum()),
                # start day, named gust, peak, ratio, higher level, model estimate
                "log": [
                    [
                        r.start.strftime("%Y-%m-%d"),
                        round(r.gust, 1),
                        round(r.body, 1),
                        round(r.ratio, 2),
                        int(r.level == "higher"),
                        round(chance[key], 2) if (key := (name, r.id, r.issued)) in chance else None,
                    ]
                    for r in group.sort_values("start").itertuples()
                ],
            }
        )
    months = pd.to_datetime(storms["start"] * 60, unit="s")
    storms = storms.assign(year=months.dt.year, month=months.dt.month)
    data = {
        "wind": json.loads(Path("results/wind.json").read_text(encoding="utf-8")),
        "model": json.loads(Path("results/model.json").read_text(encoding="utf-8")),
        "total": len(scored),
        "warnings": int(table["id"].nunique()),
        "spread": {c: sorted((g["ratio"] * 100).round().astype(int).tolist()) for c, g in scored.groupby("country")},
        "months": [
            {"country": c, "month": int(m), **{s: int((g["state"] == s).sum()) for s in ("before", "after", "none")}}
            for (c, m), g in storms.groupby(["country", "month"])
        ],
        "places": places,
        "replays": [replay(case, scored, airports, stations) for case in cases],
    }
    OUT.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return data


if __name__ == "__main__":
    main()
    print(OUT.stat().st_size // 1024, "KB")
