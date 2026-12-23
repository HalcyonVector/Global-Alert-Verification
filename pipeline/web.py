"""Polite downloads that are kept on disk, so nothing is fetched twice."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx

CACHE = Path("cache")
HEADERS = {"User-Agent": "global-alert-verification/1.0 (student research)"}


class Client:
    """Spaces requests at least `pause` seconds apart, across all threads."""

    def __init__(self, pause=0.2, retries=4, timeout=90.0, transport=None):
        self.pause = pause
        self.retries = retries
        self.http = httpx.Client(
            timeout=timeout, headers=HEADERS, follow_redirects=True, transport=transport
        )
        self._lock = threading.Lock()
        self._next = 0.0

    def _wait(self):
        with self._lock:
            now = time.monotonic()
            start = max(now, self._next)
            self._next = start + self.pause
        time.sleep(start - now)

    def get(self, url, params=None):
        """Response bytes, or None when the server says the file does not exist."""
        error = None
        for attempt in range(self.retries):
            self._wait()
            try:
                response = self.http.get(url, params=params)
                if response.status_code == 404:
                    return None
                response.raise_for_status()
                return response.content
            except httpx.HTTPError as exc:
                error = exc
                time.sleep(3 * 2**attempt)
        raise RuntimeError(f"{url}: {error!r}")

    def save(self, url, path, params=None):
        """Download to `path` unless it is already there. Returns the path or None."""
        path = Path(path)
        if path.exists():
            return path
        data = self.get(url, params)
        if data is None:
            return None
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        part.write_bytes(data)
        part.replace(path)
        return path


def run_all(jobs, workers=6):
    """Run zero-argument jobs in threads and return their results in order."""
    with ThreadPoolExecutor(workers) as pool:
        return list(pool.map(lambda job: job(), jobs))
