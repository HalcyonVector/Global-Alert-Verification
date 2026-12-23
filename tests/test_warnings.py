from datetime import datetime, timedelta

import pytest

from pipeline.gusts import named_gust
from pipeline.usa import segment, zones_in
from pipeline.warnings import chains, follow

T0 = datetime(2026, 1, 1)


def hours(n):
    return T0 + timedelta(hours=n)


@pytest.mark.parametrize(
    "text, expected",
    [
        ("lokalt kraftige vindkast på 27-33 m/s fra sør", 27),
        ("liten storm 22 m/s, med vindkast på 30-35 m/s", 30),
        ("kraftige vindkast på ca. 25 m/s fra sørvest, sterk kuling 20 m/s", 25),
        ("kan det bli mellom 27 og 35 m/s i kastene", 27),
        ("utrygt for kraftige vindkast. Lokalt 25-30 m/s", 25),
        ("Maximum wind gusts: southwesterly 80 to 100 km/h.", 80 / 3.6),
        ("Maximum wind gusts: 80 km/h, except 140 in areas prone", 80 / 3.6),
        ("Winds gusting between 70 and\n90 kilometres per hour", 70 / 3.6),
        ("100 km/h wind gusts over West Vancouver Island", 100 / 3.6),
        ("Northeast winds 25 to 35 mph with gusts up to 45 mph", 45 * 0.44704),
        ("winds averaging 15 to 25 mph with some gusts \n between 45 and to 50 mph", 45 * 0.44704),
        ("Damaging winds are expected.", None),
    ],
)
def test_named_gust(text, expected):
    found = named_gust(text)
    assert found is None if expected is None else found == pytest.approx(expected)


def test_zone_lists_expand():
    assert zones_in("PAZ019-025>027-\nMDZ001-021500-") == {
        "PAZ019", "PAZ025", "PAZ026", "PAZ027", "MDZ001",
    }  # fmt: skip


def test_segment_picks_the_part_for_the_zone():
    text = "TOP\nCOZ030-035-091500-\ngusts to 50 mph\n$$\nCOZ040>042-091500-\ngusts to 70 mph\n$$"
    assert "70 mph" in segment(text, "COZ041")
    assert "50 mph" in segment(text, "COZ035")
    assert segment(text, "COZ099") == ""


def test_chains_join_updates_in_order():
    messages = [
        {"id": "b", "sent": 2, "replaces": ["a"]},
        {"id": "x", "sent": 1, "replaces": []},
        {"id": "a", "sent": 1, "replaces": []},
        {"id": "c", "sent": 3, "replaces": ["b", "a"]},
    ]
    assert sorted([m["id"] for m in chain] for chain in chains(messages)) == [["a", "b", "c"], ["x"]]


def block(start, end):
    return {"onset": hours(start), "expires": hours(end)}


def test_update_moves_the_end_but_not_the_start():
    first = block(10, 20)
    assert follow([(hours(0), first), (hours(5), block(12, 24))]) == (
        first, hours(0), hours(10), hours(24),
    )  # fmt: skip


def test_cancelling_ends_the_warning_then():
    assert follow([(hours(0), block(10, 20)), (hours(15), None)])[3] == hours(15)


def test_cancelled_before_it_began_ends_before_it_starts():
    _, _, start, end = follow([(hours(0), block(10, 20)), (hours(5), None)])
    assert end < start


def test_message_after_the_end_changes_nothing():
    assert follow([(hours(0), block(1, 5)), (hours(9), None)])[3] == hours(5)


def test_airport_joining_later_uses_that_version():
    later = block(10, 20)
    assert follow([(hours(0), None), (hours(4), later)])[1] == hours(4)


def test_start_is_never_before_issue():
    assert follow([(hours(3), block(1, 9))])[2] == hours(3)
