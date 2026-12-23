"""Score every airport warning by the rules in docs/wind_method.md.

Writes cache/scored.parquet and results/wind.json.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline import warnings, winds
from pipeline.web import CACHE

SCORED = CACHE / "scored.parquet"
STORMS = CACHE / "windstorms.parquet"
RESULT = Path("results/wind.json")

CLOSE = 0.8
SLACK = 60  # minutes added on each side of the window
COVERAGE = 0.5
SHIFTS = [d * 1440 for n in range(7, 29) for d in (n, -n)]
DAY = 1440
MINIMUM = 20
STORM_GAP, STORM_HOURS, USUAL_NEEDS = 12 * 60, 3, 3
RESAMPLES = 2000


def minutes(column):
    return column.dt.as_unit("s").astype("int64") // 60


def score(table, airports):
    """Add the peak, its ratio to the named gust and the chance rate to each row."""
    rows = []
    for row, start, end in zip(
        table.itertuples(), minutes(table["start"]) - SLACK, minutes(table["end"]) + SLACK
    ):
        airport = airports.get(row.airport)
        if airport is None:
            rows.append((np.nan,) * 6)
            continue
        body, peak, share = airport.window(start, end)
        if share < COVERAGE:
            rows.append((np.nan,) * 6)
            continue
        other = []
        for shift in SHIFTS:
            value, _, covered = airport.window(start + shift, end + shift)
            if covered >= COVERAGE:
                other.append(value / row.gust)
        other = np.array(other)
        rows.append(
            (
                body,
                peak,
                body / row.gust,
                peak / row.gust,
                (other >= 1).mean() if len(other) else np.nan,
                (other >= CLOSE).mean() if len(other) else np.nan,
            )
        )
    names = ["body", "peak", "ratio", "ratio_peak", "chance_reached", "chance_close"]
    return table.assign(**dict(zip(names, np.array(rows, dtype=float).reshape(-1, 6).T)))


def interval(values, days):
    """95% interval for a mean, resampling whole days."""
    frame = pd.DataFrame({"v": np.asarray(values, float), "d": np.asarray(days)}).dropna()
    by_day = frame.groupby("d")["v"].agg(["sum", "count"]).to_numpy()
    picks = np.random.default_rng(1).integers(0, len(by_day), (RESAMPLES, len(by_day)))
    total = by_day[picks].sum(axis=1)
    return [round(float(x), 4) for x in np.percentile(total[:, 0] / total[:, 1], [2.5, 97.5])]


def summary(group):
    """Rates for one group of scored rows."""
    out = {
        "scored": len(group),
        "warnings": int(group["id"].nunique()),
        "airports": int(group["airport"].nunique()),
        "days": int(group["day"].nunique()),
        "judged": len(group) >= MINIMUM,
    }
    if not out["judged"]:
        return out
    for name, ratio in (("", "ratio"), ("_with_peaks", "ratio_peak")):
        for grade, mark in (("reached", 1.0), ("close", CLOSE)):
            hit = (group[ratio] >= mark).astype(float)
            out[grade + name] = round(hit.mean(), 4)
            out[grade + name + "_ci"] = interval(hit, group["day"])
    for grade, mark in (("reached", 1.0), ("close", CLOSE)):
        chance = group[f"chance_{grade}"]
        out[f"chance_{grade}"] = round(chance.mean(), 4)
        gap = (group["ratio"] >= mark).astype(float) - chance
        out[f"gap_{grade}"] = round(gap.mean(), 4)
        out[f"gap_{grade}_ci"] = interval(gap, group["day"])
    out["median_ratio"] = round(group["ratio"].median(), 4)
    out["median_ratio_with_peaks"] = round(group["ratio_peak"].median(), 4)
    return out


def windstorms(table, airports):
    """Spells of wind at each airport's usual warning level, and whether a warning came first."""
    rows = []
    named = table.dropna(subset=["gust"])
    for (country, name), group in named[named["country"] != "CA"].groupby(["country", "airport"]):
        if len(group) < USUAL_NEEDS or name not in airports:
            continue
        usual = group["gust"].median()
        airport = airports[name]
        strong = airport.minute[airport.body >= usual]
        if not len(strong):
            continue
        starts = minutes(group["start"]).to_numpy() - SLACK
        ends = minutes(group["end"]).to_numpy() + SLACK
        issued = minutes(group["issued"]).to_numpy()
        for spell in np.split(strong, np.flatnonzero(np.diff(strong) >= STORM_GAP) + 1):
            if len(np.unique(spell // 60)) < STORM_HOURS:
                continue
            first, last = spell[0], spell[-1]
            over = (starts <= last) & (ends >= first)
            state = "none"
            if over.any():
                state = "before" if issued[over].min() <= first else "after"
            rows.append(
                {
                    "country": country,
                    "airport": name,
                    "start": first,
                    "hours": len(np.unique(spell // 60)),
                    "usual": usual,
                    "peak": airport.window(first, last)[0],
                    "state": state,
                    "lead": (first - issued[over].min()) / 60 if state == "before" else np.nan,
                }
            )
    storms = pd.DataFrame(rows)
    storms["day"] = storms["start"] // DAY
    return storms


def main():
    table = pd.read_parquet(warnings.TABLE)
    airports = winds.load()
    ready = table[table["gust"].notna() & ~table["withdrawn"]]
    ready = score(ready, airports)
    ready["day"] = minutes(ready["issued"]) // DAY
    ready["lead"] = (ready["start"] - ready["issued"]).dt.total_seconds() / 3600
    ready.to_parquet(SCORED)
    scored = ready.dropna(subset=["ratio", "chance_close"])
    storms = windstorms(table, airports)
    storms.to_parquet(STORMS)

    result = {"counts": {}, "groups": {}, "windstorms": {}}
    for country, part in table.groupby("country"):
        result["counts"][country] = {
            "airport_warnings": len(part),
            "warnings": int(part["id"].nunique()),
            "first_issued": part["issued"].min().isoformat(),
            "last_issued": part["issued"].max().isoformat(),
            "withdrawn": int(part["withdrawn"].sum()),
            "no_gust": int(part["gust"].isna().sum()),
            "too_few_reports": int(
                len(ready[ready["country"] == country]) - len(scored[scored["country"] == country])
            ),
            "scored": int((scored["country"] == country).sum()),
        }
        here = scored[scored["country"] == country]
        result["groups"][country] = {"all": summary(here)}
        for level in ("lower", "higher"):
            result["groups"][country][level] = summary(here[here["level"] == level])
    for country, part in storms.groupby("country"):
        result["windstorms"][country] = {
            "count": len(part),
            "airports": int(part["airport"].nunique()),
            **{s: int((part["state"] == s).sum()) for s in ("before", "after", "none")},
            "before_share": round((part["state"] == "before").mean(), 4),
            "before_ci": interval(part["state"] == "before", part["day"]),
            "none_share": round((part["state"] == "none").mean(), 4),
            "none_ci": interval(part["state"] == "none", part["day"]),
            # A few airports with low local warning levels can supply many of the misses.
            "none_share_typical_airport": round(
                part.groupby("airport")["state"].apply(lambda s: (s == "none").mean()).mean(), 4
            ),
            "none_from_top_4": int(part.loc[part["state"] == "none", "airport"].value_counts()[:4].sum()),
            "top_4": part.loc[part["state"] == "none", "airport"].value_counts().index[:4].tolist(),
            "median_lead_hours": round(part["lead"].median(), 1),
        }
    RESULT.parent.mkdir(exist_ok=True)
    RESULT.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
