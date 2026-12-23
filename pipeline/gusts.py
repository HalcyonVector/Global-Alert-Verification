"""Read the gust a warning tells people to expect. All results are in metres per second."""

import re

UNITS = [
    (r"m/s", 1.0),
    (r"mph", 0.44704),
    (r"km/h|kilomet(?:er|re)s? (?:per|an) hour", 1 / 3.6),
    (r"kt|knots", 0.514444),
]
UNIT = "(?:" + "|".join(pattern for pattern, _ in UNITS) + ")"
NUMBER = r"(\d{2,3})(?:[.,]\d)?"
RANGE = (
    rf"{NUMBER}(?:\s*{UNIT})?"
    rf"(?:\s*(?:to|and|og|til|-|–|/)\s*(?:to\s+|near\s+)?{NUMBER})?\s*({UNIT})"
)
WORD = r"(?:gust\w*|kast\w*|vindkast\w*|reaching)\b"

# In most texts the gust word comes first: "gusts up to 45 mph", "vindkast på 27-33 m/s".
# The last form allows a full stop between: "kraftige vindkast. Lokalt 25-30 m/s".
FORMS = [
    re.compile(rf"{WORD}(?:ca\.|[^\d.]){{0,70}}?{RANGE}", re.I),
    re.compile(rf"{RANGE}\s+(?:wind\s+|i\s+)?(?:gust|kast)", re.I),
    re.compile(rf"{WORD}[^\d]{{0,90}}?{RANGE}", re.I),
]


def named_gust(text):
    """The named gust, or the lower end of a named range. None when there is no number."""
    text = re.sub(r"\s+", " ", text)
    for form in FORMS:
        found = form.search(text)
        if found:
            low, high, unit = found.groups()
            scale = next(s for pattern, s in UNITS if re.fullmatch(pattern, unit, re.I))
            return min(int(n) for n in (low, high) if n) * scale
    return None
