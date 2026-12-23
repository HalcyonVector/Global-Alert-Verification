"""Airport wind reports as arrays that can be searched by time. Speeds are in m/s."""

import numpy as np
import pandas as pd

from pipeline.airports import FOLDER
from pipeline.web import CACHE

TABLE = CACHE / "winds.parquet"
KNOT = 0.514444
IMPOSSIBLE = 60.0  # m/s. Anything above this at an airport is treated as a fault.
# A strong reading that stands alone is a garbled report, not a storm.
SPIKE, SPIKE_TIMES, SPIKE_MINUTES = 25.0, 2.0, 180


def spikes(minute, wind):
    """True for readings above 25 m/s that are over twice anything else within 3 hours."""
    minute, wind = np.asarray(minute), np.asarray(wind)
    out = np.zeros(len(wind), dtype=bool)
    for i in np.flatnonzero(wind > SPIKE):
        a, b = np.searchsorted(minute, [minute[i] - SPIKE_MINUTES, minute[i] + SPIKE_MINUTES + 1])
        others = wind[a:b][minute[a:b] != minute[i]]
        out[i] = not len(others) or wind[i] > SPIKE_TIMES * np.nanmax(others)
    return out


def build():
    parts = []
    for path in sorted((FOLDER / "wind").glob("*.csv")):
        part = pd.read_csv(path, dtype={"station": "category"}, na_values=["M", "T"])
        time = pd.to_datetime(part["valid"], utc=True)
        body = part[["sknt", "gust"]].max(axis=1) * KNOT
        peak = part[["sknt", "gust", "peak_wind_gust"]].max(axis=1) * KNOT
        table = pd.DataFrame(
            {
                "airport": part["station"].astype(str),
                "minute": time.dt.as_unit("s").astype("int64") // 60,
                "body": body.where(body <= IMPOSSIBLE),
                "peak": peak.where(peak <= IMPOSSIBLE),
            }
        )
        parts.append(table.dropna(subset=["body"]))
    table = pd.concat(parts).astype({"body": "float32", "peak": "float32", "minute": "int32"})
    table = table.sort_values(["airport", "minute"], ignore_index=True)
    bad = np.zeros(len(table), dtype=bool)
    for rows in table.groupby("airport").indices.values():
        for column in ("body", "peak"):
            bad[rows] |= spikes(table["minute"].to_numpy()[rows], table[column].to_numpy()[rows])
    print(int(bad.sum()), "lone spikes dropped")
    table = table[~bad].reset_index(drop=True)
    table.to_parquet(TABLE)
    return table


class Airport:
    """Reports of one airport, oldest first."""

    def __init__(self, minute, body, peak):
        self.minute = np.asarray(minute, dtype="int64")
        self.body = np.asarray(body)
        self.peak = np.asarray(peak)

    def window(self, start, end):
        """(strongest body wind, strongest wind with logged peaks, share of hours reported).

        Times are minutes since 1970. The first two are None without any report.
        """
        a, b = np.searchsorted(self.minute, [start, end + 1])
        if a == b:
            return None, None, 0.0
        hours = len(np.unique(self.minute[a:b] // 60))
        wanted = max(1.0, (end - start) / 60)
        return float(self.body[a:b].max()), float(self.peak[a:b].max()), min(1.0, hours / wanted)


def load(only=None):
    """All airports, or just the ones named in `only`."""
    table = pd.read_parquet(TABLE, filters=[("airport", "in", only)] if only else None)
    return {
        name: Airport(part["minute"], part["body"], part["peak"])
        for name, part in table.groupby("airport", observed=True)
    }


if __name__ == "__main__":
    print(len(build()), "reports")
