import json

from pipeline.collect import add_new, wind_rows


def info(kind, language, text="Gusts to 90 km/h"):
    return {
        "language": language,
        "description": text,
        "onset": "2026-12-19T17:00:00+00:00",
        "parameter": [
            {"valueName": "awareness_type", "value": kind},
            {"valueName": "awareness_level", "value": "2; yellow; Moderate"},
        ],
        "area": [{"geocode": [{"valueName": "EMMA_ID", "value": "IE001"}]}],
    }


def feed(*blocks, sent="2026-12-19T08:49:03+00:00"):
    return {"warnings": [{"alert": {"identifier": "a", "sent": sent, "info": list(blocks)}}]}


def test_only_wind_is_kept_and_english_is_preferred():
    rows = list(wind_rows("x", feed(info("1; Wind", "de"), info("1; Wind", "en-GB", "E"), info("3; Rain", "en"))))
    assert [r["text"] for r in rows] == ["E"]
    assert rows[0]["areas"] == ["EMMA_ID:IE001"]


def test_other_languages_are_kept_when_there_is_no_english():
    assert len(list(wind_rows("x", feed(info("1; Wind", "de"), info("1; Wind", "fr"))))) == 1


def test_type_ten_is_not_wind():
    assert not list(wind_rows("x", feed(info("10; Rain", "en"))))


def test_a_second_run_adds_nothing(tmp_path):
    rows = list(wind_rows("x", feed(info("1; Wind", "en"))))
    assert add_new(rows, tmp_path) == 1
    assert add_new(rows, tmp_path) == 0
    stored = (tmp_path / "2026-12.jsonl").read_text(encoding="utf-8").splitlines()
    assert json.loads(stored[0])["id"] == "a"
