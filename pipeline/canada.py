"""Environment Canada warnings. The public server keeps the last 30 days."""

import re
from datetime import datetime, timedelta, timezone

from pipeline.web import CACHE, Client, run_all

ROOT = "https://dd.weather.gc.ca/"
FOLDER = CACHE / "canada"
LINK = re.compile(r'href="([^"?/][^"]*)"')


def links(page):
    return LINK.findall(page.decode("utf-8", "replace")) if page else []


def fetch(days=30):
    """Save every warning bulletin (header WW). Statements on other topics are skipped."""
    client = Client(pause=0.1)
    today = datetime.now(timezone.utc).date()
    dates = [(today - timedelta(days=n)).strftime("%Y%m%d") for n in range(1, days + 1)]

    def listing(url):
        return [url + name for name in links(client.get(url))]

    level = [f"{ROOT}{d}/WXO-DD/alerts/cap/{d}/" for d in dates]
    for _ in range(3):  # office, hour, file
        found = run_all([lambda u=u: listing(u) for u in level], workers=8)
        level = [url for group in found for url in group]
    files = [u for u in level if u.rsplit("/", 1)[1].startswith("T_WW") and u.endswith(".cap")]
    print(len(level), "Canadian files,", len(files), "warning bulletins", flush=True)
    run_all(
        [lambda u=u: client.save(u, FOLDER / "cap" / u.rsplit("/", 1)[1]) for u in files], workers=8
    )


if __name__ == "__main__":
    fetch()
