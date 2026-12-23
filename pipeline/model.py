"""Estimate, when a warning is issued, whether an airport under it will come close to the gust.

Writes results/model.json and cache/predictions.parquet. Rules are in docs/wind_method.md.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from pipeline import winds
from pipeline.airports import load_stations
from pipeline.score import CLOSE, SCORED, minutes
from pipeline.web import CACHE

RESULT = Path("results/model.json")
PREDICTIONS = CACHE / "predictions.parquet"
DAY = 1440
PRIOR = 8  # past warnings needed before an airport's own record outweighs the average
FEATURES = [
    "gust", "level", "lead", "length", "recent", "recent3", "stretch", "record", "seen_before",
    "elevation", "season_x", "season_y", "norway",
]  # fmt: skip
NAMES = {
    "gust": "Gust named in the warning",
    "level": "Warning level",
    "lead": "Hours between issue and start",
    "length": "Length of the warning",
    "recent": "Strongest wind in the last 6 hours",
    "recent3": "Strongest wind in the last 3 days",
    "stretch": "How unusual the gust is for this airport",
    "record": "How earlier warnings here turned out",
    "seen_before": "Number of earlier warnings here",
    "elevation": "Height of the airport",
    "season": "Time of year",
    "norway": "Country",
}


def daily_peaks(airport):
    days = airport.minute // DAY
    edges = np.flatnonzero(np.diff(days, prepend=days[0] - 1))
    return days[edges], np.maximum.reduceat(airport.body, edges)


def features(rows, airports, stations):
    """Everything here uses only reports and outcomes from before the warning was issued."""
    rows = rows.sort_values("issued", ignore_index=True)
    issued = minutes(rows["issued"]).to_numpy()
    ends = minutes(rows["end"]).to_numpy()
    out = pd.DataFrame(index=rows.index)
    out["gust"] = rows["gust"]
    out["level"] = (rows["level"] == "higher").astype(float)
    out["lead"] = rows["lead"].clip(0, 72)
    # As first announced. The real end would give away warnings that were cancelled early.
    out["length"] = ((rows["planned_end"] - rows["start"]).dt.total_seconds() / 3600).clip(0, 48)
    out["norway"] = (rows["country"] == "NO").astype(float)
    angle = 2 * np.pi * rows["issued"].dt.day_of_year / 365.25
    out["season_x"], out["season_y"] = np.cos(angle), np.sin(angle)
    out["elevation"] = [stations[a]["elevation"] for a in rows["airport"]]

    hit = (rows["ratio"] >= CLOSE).to_numpy(float)
    recent, recent3, stretch, record, seen = [], [], [], [], []
    peaks = {name: daily_peaks(airports[name]) for name in rows["airport"].unique()}
    where = rows.groupby("airport").indices
    for i, (name, now, gust) in enumerate(zip(rows["airport"], issued, rows["gust"])):
        airport = airports[name]
        recent.append(airport.window(now - 360, now)[0])
        recent3.append(airport.window(now - 3 * DAY, now)[0])
        days, peak = peaks[name]
        past = peak[: np.searchsorted(days, now // DAY)]
        stretch.append((past < CLOSE * gust).mean() if len(past) >= 30 else np.nan)
        same = where[name]
        done = same[ends[same] < now]
        before = np.flatnonzero(ends < now) if len(done) < PRIOR else None
        average = hit[before].mean() if before is not None and len(before) >= 50 else 0.5
        record.append((hit[done].sum() + PRIOR * average) / (len(done) + PRIOR))
        seen.append(len(done))
    out["recent"], out["recent3"], out["stretch"] = recent, recent3, stretch
    out["record"], out["seen_before"] = record, np.minimum(seen, 50)
    return rows, out[FEATURES].astype(float), hit


def calibration(p, y, bins=10):
    edges = np.quantile(p, np.linspace(0, 1, bins + 1))
    place = np.clip(np.searchsorted(edges, p, side="right") - 1, 0, bins - 1)
    return [
        {
            "said": round(float(p[place == b].mean()), 4),
            "seen": round(float(y[place == b].mean()), 4),
            "n": int((place == b).sum()),
        }
        for b in range(bins)
        if (place == b).any()
    ]


def judge(p, y, days):
    """Brier score and AUROC, with day-resampled intervals for the Brier score."""
    error = (p - y) ** 2
    rng = np.random.default_rng(1)
    unique, place = np.unique(days, return_inverse=True)
    sums = np.bincount(place, error)
    counts = np.bincount(place)
    picks = rng.integers(0, len(unique), (2000, len(unique)))
    spread = sums[picks].sum(1) / counts[picks].sum(1)
    return {
        "brier": round(float(brier_score_loss(y, p)), 4),
        "brier_ci": [round(float(v), 4) for v in np.percentile(spread, [2.5, 97.5])],
        "auroc": round(float(roc_auc_score(y, p)), 4) if len(set(y)) > 1 else None,
    }


def main():
    airports, stations = winds.load(), load_stations()
    rows = pd.read_parquet(SCORED).dropna(subset=["ratio"])
    rows, x, y = features(rows, airports, stations)
    year = rows["issued"].dt.year.to_numpy()
    canada = (rows["country"] == "CA").to_numpy()
    train, tune = (year <= 2023) & ~canada, (year == 2024) & ~canada
    fit, test = train | tune, (year >= 2025) & ~canada
    middle = x[train].median()

    def linear(c):
        return make_pipeline(StandardScaler(), LogisticRegression(alpha=1 / c, max_iter=2000))

    def trees(leaves, rate, rounds):
        return HistGradientBoostingClassifier(
            max_leaf_nodes=leaves, learning_rate=rate, max_iter=rounds,
            min_samples_leaf=40, l2_regularization=5, random_state=0,
        )  # fmt: skip

    def tune_score(model, table):
        return brier_score_loss(y[tune], model.fit(table[train], y[train]).predict_proba(table[tune])[:, 1])

    filled = x.fillna(middle)
    best_c = min([0.01, 0.1, 1, 10], key=lambda c: tune_score(linear(c), filled))
    grid = [(n, r, k) for n in (4, 8, 16) for r in (0.03, 0.08) for k in (80, 160, 300)]
    best_tree = min(grid, key=lambda g: tune_score(trees(*g), x))

    keys = rows["country"] + rows["level"]
    rates = pd.Series(y[fit]).groupby(keys[fit].to_numpy()).mean()
    chances = {
        "past_rate": keys.map(rates).fillna(y[fit].mean()).to_numpy(),
    }
    line = linear(best_c).fit(filled[fit], y[fit])
    chances["logistic"] = line.predict_proba(filled)[:, 1]
    chosen = trees(*best_tree).fit(x[fit], y[fit])
    chances["trees"] = chosen.predict_proba(x)[:, 1]

    day = rows["day"].to_numpy()
    result = {
        "rows": {"train": int(train.sum()), "tune": int(tune.sum()), "test": int(test.sum())},
        "settings": {"logistic_c": best_c, "trees": best_tree},
        "test": {}, "by_country": {}, "canada": {}, "calibration": {},
        "base_rate": round(float(y[test].mean()), 4),
    }  # fmt: skip
    for name, p in chances.items():
        result["test"][name] = judge(p[test], y[test], day[test])
        result["canada"][name] = judge(p[canada], y[canada], day[canada])
        for country in ("NO", "US"):
            here = test & (rows["country"] == country).to_numpy()
            result["by_country"].setdefault(country, {"n": int(here.sum())})[name] = judge(
                p[here], y[here], day[here]
            )
        if name != "past_rate":
            result["calibration"][name] = calibration(p[test], y[test])
    result["canada"]["n"], result["canada"]["base_rate"] = int(canada.sum()), round(y[canada].mean(), 4)

    # How much worse the test score gets when one input is shuffled.
    rng = np.random.default_rng(2)
    base = brier_score_loss(y[test], chances["logistic"][test])
    groups = {**{f: [f] for f in FEATURES if not f.startswith("season")}, "season": ["season_x", "season_y"]}
    weight = {}
    for name, columns in groups.items():
        losses = []
        for _ in range(10):
            mixed = filled[test].copy()
            mixed[columns] = mixed[columns].to_numpy()[rng.permutation(len(mixed))]
            losses.append(brier_score_loss(y[test], line.predict_proba(mixed)[:, 1]) - base)
        weight[name] = round(float(np.mean(losses)), 5)
    result["importance"] = [
        {"name": NAMES[k], "loss": v} for k, v in sorted(weight.items(), key=lambda kv: -kv[1])
    ]
    rows.assign(close=y, test=test, **{f"p_{k}": v for k, v in chances.items()}).drop(
        columns="text"
    ).to_parquet(PREDICTIONS)
    RESULT.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
