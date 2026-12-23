import numpy as np
import pandas as pd
import pytest

from pipeline.score import DAY, interval, score, windstorms
from pipeline.winds import Airport, spikes

BASE = 30_000 * DAY  # a midnight, in minutes since 1970


def calm(days=80, value=5.0):
    """Hourly reports of a steady light wind."""
    minute = BASE - 40 * DAY + np.arange(days * 24) * 60
    return minute, np.full(len(minute), value)


def stamp(minute):
    return pd.Timestamp(minute * 60, unit="s", tz="UTC")


def warning(start=0, end=360, gust=20.0, issued=-600, country="US"):
    return {
        "country": country, "airport": "AAA", "id": "w", "level": "lower", "gust": gust,
        "issued": stamp(BASE + issued), "start": stamp(BASE + start), "end": stamp(BASE + end),
    }  # fmt: skip


def with_wind(at, value):
    minute, wind = calm()
    for hour in at:
        wind[minute == BASE + hour * 60] = value
    return {"AAA": Airport(minute, wind, wind)}


def test_ratio_uses_the_strongest_report_in_the_window():
    row = score(pd.DataFrame([warning()]), with_wind([3], 18.0)).iloc[0]
    assert row["ratio"] == pytest.approx(0.9)
    assert row["chance_close"] == 0


def test_wind_outside_the_window_does_not_count():
    row = score(pd.DataFrame([warning()]), with_wind([9], 30.0)).iloc[0]
    assert row["ratio"] == pytest.approx(0.25)


def test_a_place_that_is_always_windy_has_a_chance_rate_of_one():
    minute, wind = calm(value=25.0)
    row = score(pd.DataFrame([warning()]), {"AAA": Airport(minute, wind, wind)}).iloc[0]
    assert row["chance_reached"] == 1


def test_an_airport_that_went_silent_is_not_scored():
    minute, wind = calm()
    keep = (minute < BASE) | (minute > BASE + 600)
    table = score(pd.DataFrame([warning()]), {"AAA": Airport(minute[keep], wind[keep], wind[keep])})
    assert np.isnan(table["ratio"].iloc[0])


def storm_state(issued):
    rows = [warning(issued=issued)] + [warning(start=-9000, end=-8000, issued=-9500)] * 2
    return windstorms(pd.DataFrame(rows), with_wind([2, 3, 4], 22.0))["state"].tolist()


def test_windstorm_warned_before_or_after():
    assert storm_state(-600) == ["before"]
    assert storm_state(180) == ["after"]


def test_windstorm_with_no_warning():
    rows = [warning(start=-9000, end=-8000, issued=-9500)] * 3
    assert windstorms(pd.DataFrame(rows), with_wind([2, 3, 4], 22.0))["state"].tolist() == ["none"]


def test_interval_brackets_the_mean():
    rng = np.random.default_rng(0)
    values = rng.random(500) < 0.3
    low, high = interval(values, np.arange(500) // 5)
    assert low < values.mean() < high


def test_a_lone_spike_is_dropped_but_a_storm_is_kept():
    minute = np.arange(10) * 60
    calm_with_spike = np.array([5, 6, 5, 59, 6, 5, 6, 5, 6, 5.0])
    storm = np.array([12, 15, 20, 30, 28, 22, 15, 12, 10, 8.0])
    assert spikes(minute, calm_with_spike).tolist() == [False] * 3 + [True] + [False] * 6
    assert not spikes(minute, storm).any()
