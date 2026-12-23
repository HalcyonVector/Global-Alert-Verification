"""US National Weather Service wind warnings, from the Iowa Environmental Mesonet archive.

Two products are used: Wind Advisory (WI.Y) and High Wind Warning (HW.W). Each row is
one warning for one forecast zone, with its first issue time and how it ended. The
expected gust is only in the text, so the first bulletin of each warning is fetched too.
"""

import csv
import io
import re
from datetime import datetime

from pipeline.airports import load_stations
from pipeline.web import CACHE, Client, run_all

SITE = "https://mesonet.agron.iastate.edu/"
FOLDER = CACHE / "usa"
YEARS = range(2019, 2027)
HEADER = re.compile(r"^WWUS\d\d K[A-Z]{3} (\d{6})", re.M)
LOCAL_DATE = re.compile(r"\b(?:AM|PM) .{2,40}?\b([A-Z][a-z]{2}) (\d{1,2}) (\d{4})\s*$", re.M)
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

    texts = Client(pause=1, timeout=300)
    offices = sorted({row["product_id"].split("-")[3] for row in load()})
    print(len(offices), "US offices", flush=True)

    def office_file(name):
        params = {
            "pil": name, "sdate": f"{YEARS[0]}-01-01T00:00Z", "edate": "2026-05-01T00:00Z",
            "limit": "9999", "fmt": "text",
        }  # fmt: skip
        return texts.save(SITE + "cgi-bin/afos/retrieve.py", FOLDER / "office" / f"{name}.txt", params)

    run_all([lambda n=n: office_file(n) for n in offices], workers=3)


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


class Bulletins:
    """Finds a bulletin by its archive name, such as 202011020259-KCTP-WWUS71-NPWCTP.

    The saved office files hold every bulletin in one text. Each has a header with the day
    and time in UTC, and the local date further down, which settles the month and year.
    """

    def __init__(self):
        self.offices = {}

    def _office(self, name):
        if name not in self.offices:
            index = {}
            path = FOLDER / "office" / f"{name}.txt"
            text = path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""
            for part in text.split("\x01"):
                header, date = HEADER.search(part), LOCAL_DATE.search(part)
                if header and date:
                    day = datetime.strptime(" ".join(date.groups()), "%b %d %Y")
                    index.setdefault(header.group(1), []).append((day, part))
            self.offices[name] = index
        return self.offices[name]

    def get(self, product):
        stamp, _, _, name = product.split("-")[:4]
        sent = datetime.strptime(stamp, "%Y%m%d%H%M")
        for day, text in self._office(name).get(stamp[6:], []):
            if abs((day - sent).days) <= 2:
                return text
        return ""


if __name__ == "__main__":
    fetch()
