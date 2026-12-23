"""Turn three national formats into one table of airport warnings.

An airport warning is one warning at one airport inside its area:
country, airport, id, level (lower or higher), issued, start, end, planned_end (as first announced), gust (m/s), text.
"""

from datetime import datetime, timezone

import pandas as pd
from shapely import STRtree
from shapely.geometry import Point, Polygon

from pipeline import canada, norway, usa
from pipeline.airports import load_stations
from pipeline.gusts import named_gust
from pipeline.web import CACHE

TABLE = CACHE / "warnings.parquet"


def chains(messages):
    """Group messages that replace one another, oldest first."""
    parent = {}

    def root(name):
        parent.setdefault(name, name)
        while parent[name] != name:
            parent[name] = parent[parent[name]]
            name = parent[name]
        return name

    for message in messages:
        for older in message["replaces"]:
            parent[root(message["id"])] = root(older)
    groups = {}
    for message in messages:
        groups.setdefault(root(message["id"]), []).append(message)
    return [sorted(group, key=lambda m: m["sent"]) for group in groups.values()]


def follow(versions):
    """One airport's view of a chain.

    `versions` is [(sent, block or None)], oldest first, where None means the airport was
    no longer covered. Returns (first block, issued, start, end), or None if never covered.
    """
    first = issued = end = None
    for sent, block in versions:
        if first is None:
            if block is not None:
                first, issued, end = block, sent, block["expires"]
        elif sent < end:
            end = block["expires"] if block is not None else sent
    if first is None:
        return None
    return first, issued, max(first["onset"], issued), end


def from_polygons(country, messages, airports):
    names = list(airports)
    tree = STRtree([Point(airports[n]["lon"], airports[n]["lat"]) for n in names])

    def inside(rings):
        shapes = [Polygon(ring).buffer(0) for ring in rings if len(ring) > 3]
        return {names[i] for shape in shapes for i in tree.query(shape, predicate="contains")}

    rows = []
    for chain in chains(messages):
        views = []
        for message in chain:
            covered = {}
            for block in message["blocks"]:
                if block["active"]:
                    covered.update(dict.fromkeys(inside(block["rings"]), block))
            views.append((message["sent"], covered))
        for airport in set().union(*(covered for _, covered in views)):
            first, issued, start, end = follow([(s, c.get(airport)) for s, c in views])
            rows.append(
                {
                    "country": country,
                    "airport": airport,
                    "id": chain[0]["id"],
                    "level": "lower" if first["color"] == "yellow" else "higher",
                    "issued": issued,
                    "start": start,
                    "end": end,
                    "planned_end": first["expires"],
                    "gust": named_gust(first["text"]),
                    "text": first["text"],
                }
            )
    return rows


def norway_rows(airports):
    messages = [
        {
            **m,
            "blocks": [{**m, "active": m["kind"] != "Cancel" and m["color"] != "green"}],
        }
        for m in norway.load()
    ]
    return from_polygons("NO", messages, airports)


def usa_rows(airports):
    by_zone = {}
    for name, info in airports.items():
        by_zone.setdefault(info["zone"], []).append(name)

    def when(value):
        return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)

    bulletins, rows = usa.Bulletins(), []
    for row in usa.load():
        part = usa.segment(bulletins.get(row["product_id"]), row["ugc"])
        issued = when(row["utc_prodissue"])
        for airport in by_zone[row["ugc"]]:
            rows.append(
                {
                    "country": "US",
                    "airport": airport,
                    "id": f"{row['wfo']}-{row['phenomena']}-{row['vtec_year']}-{row['eventid']}",
                    "level": "higher" if row["phenomena"] == "HW" else "lower",
                    "issued": issued,
                    "start": max(when(row["utc_issue"]), issued),
                    "end": when(row["utc_expire"]),
                    "planned_end": datetime.strptime(row["utc_init_expire"], "%Y%m%d%H%M").replace(
                        tzinfo=timezone.utc
                    ),
                    "gust": named_gust(part),
                    "text": part,
                }
            )
    return rows


def build():
    stations = load_stations()

    def of(country):
        return {k: v for k, v in stations.items() if v["country"] == country}

    rows = norway_rows(of("NO")) + from_polygons("CA", canada.load(), of("CA")) + usa_rows(of("US"))
    table = pd.DataFrame(rows).sort_values(["country", "issued", "airport"], ignore_index=True)
    for column in ("issued", "start", "end", "planned_end"):
        table[column] = pd.to_datetime(table[column], utc=True)
    table["withdrawn"] = table["end"] <= table["start"]
    table.to_parquet(TABLE)
    return table


if __name__ == "__main__":
    result = build()
    print(result.groupby(["country", "level"]).agg(n=("id", "size"), warnings=("id", "nunique"),
          airports=("airport", "nunique"), withdrawn=("withdrawn", "sum"),
          no_gust=("gust", lambda g: g.isna().sum()), gust=("gust", "median")))  # fmt: skip
