# Global Alert Verification: Wind Warnings Against the Wind That Came

When a weather service warns of gusts to 90 km/h, how often does that wind arrive? This project takes seven years of official wind warnings from Norway and the United States, and one month from Canada, and holds each one to the gust it named in its own text. The yardstick is the same everywhere: the wind recorded at airports inside the warned area. It then asks how much of that agreement is luck, how many windstorms came with no warning, and whether the outcome could be predicted at the moment a warning was issued.

Built with Python (pandas, shapely, scikit-learn) on the public warning archives of three national weather services and airport weather reports, and explored through a React and Astryx page.

> **What it's for:** seeing how far to trust the number in a wind warning, and where that number tends to run high or low.

**Live demo:** [halcyonvector.github.io/Global-Alert-Verification](https://halcyonvector.github.io/Global-Alert-Verification/)

![Opening view drawn like a woodblock print: two trees bent by the 39 m/s recorded at Bodø in January 2024, against the 35 m/s its warning named, with sheets of paper blowing past mountains](docs/screenshots/opening.png)

![Unwarned storms: a hundred trees standing for Norway's windstorms, most with a warning sheet caught in the branches and the bare red ones with none](docs/screenshots/grove.png)

---

## Disclaimer

This project is for personal and educational use. It is **not a warning service**, and nothing here is a reason to ignore a warning. Always follow your national weather service.

---

## Findings

8,139 checks, where one check is one warning at one airport. Norway and the US cover January 2019 to April 2026. Canada covers one month, 24 November to 22 December 2026.

| Country | Checks | Reached the named gust | Reached at least 80% of it | Expected by chance (80%) | Median share of the gust |
| --- | --- | --- | --- | --- | --- |
| Norway | 1,900 | 17% (14 to 19) | 53% (49 to 56) | 4% | 81% |
| United States | 6,151 | 27% (26 to 29) | 73% (71 to 74) | 8% | 90% |
| Canada | 88 | 28% (17 to 40) | 70% (59 to 83) | 9% | 88% |

Brackets hold 95% intervals from resampling whole days.

- **Most of the promised wind arrives, but seldom all of it.** A typical airport recorded 81% to 90% of the gust it was warned about. That is not proof of a false alarm: warnings often say the gusts are local, and an airport is one point on open ground.
- **The warnings are far better than luck.** On nearby days at the same airport and hours, the wind came within a fifth of the named gust only 4% to 9% of the time.
- **Stronger US warnings are harder to live up to.** High Wind Warnings reached their gust in 17% of checks (14 to 20), against 28% (27 to 30) for Wind Advisories. In Norway the full gust arrived about as often for orange and red, 20% (13 to 27), as for yellow, 16% (14 to 19), but the stronger warnings came close more often: 65% (55 to 74) against 52% (48 to 55).
- **Instruments matter.** US airports also log the peak of every hour, which Norway's do not. With those included, the US share that reached the gust rises from 27% to 38%. The table uses only what every country's reports contain.
- **The airport matters more than the country.** Among airports with at least 20 checks, the median share of the gust runs from 58% at Sogndal, Norway, to 115% at New Iberia, Louisiana.

### Windstorms with no warning

A windstorm is at least three hours with gusts as strong as the local warnings usually name.

| Country | Windstorms | Warned before | Warned after it began | Never warned | Median notice |
| --- | --- | --- | --- | --- | --- |
| Norway | 221 | 69% (60 to 76) | 3% | 29% (21 to 37) | 30 hours |
| United States | 1,130 | 60% (56 to 64) | 4% | 36% (32 to 40) | 21 hours |

- **About a third had no wind warning, but a few airports weigh heavily.** Four US airports supply 162 of the 408 US misses. Warnings there name low gusts, so ordinary windy days count as storms. Averaged over airports, the unwarned share is 29% in the US and 21% in Norway.
- **Some were covered by other warnings,** such as winter storm or thunderstorm warnings, which are not counted here.

### Could the outcome be predicted at issue time?

The target is whether the airport will reach at least 80% of the named gust. Models learned from 2019 to 2023, were tuned on 2024, and were tested on 1,589 checks from January 2025 to April 2026.

| Method | Error (Brier, lower is better) | Ranking (AUROC) | Error in Canada, never seen in training |
| --- | --- | --- | --- |
| Past rate for the country and level | 0.196 (0.186 to 0.206) | 0.56 | 0.209 |
| Logistic regression | 0.160 (0.149 to 0.172) | 0.77 | 0.170 |
| Boosted trees | 0.160 (0.149 to 0.171) | 0.77 | 0.175 |

- **Partly.** Logistic regression cut the error by 18%. Boosted trees did no better, so the simpler model leads.
- **Local history helps most.** The strongest inputs were how earlier warnings at the airport turned out and how unusual the named gust is there.
- **It ran a little too doubtful.** In the test period more warnings came true than it predicted.

Full output: [results/wind.json](results/wind.json) and [results/model.json](results/model.json).

---

## Features

### The scroll

- The page is one landscape, drawn like a woodblock print, that unrolls sideways. Scrolling, swiping, the arrow keys and the links along the water all move it.
- Wind recorded at an airport during one of six real warnings bends the trees and grass and carries the paper. It can be paused, and the page rests on the storm's peak for readers who prefer less motion.

### Results

- A hundred sheets per country land as far along as the share of the named gust that arrived.
- Two stacks for each kind of warning compare warned days with ordinary days at the same airports.
- A hundred trees per country stand for its windstorms, and the bare red ones had no wind warning.
- Ten kites show how well the model's stated chances matched what happened.

### Airports

- A map per country with a streamer at every airport, as long as its typical warning.
- The full record of each airport: every warning, the gust it named, the wind that came, and the model's estimate for the test period.
- The chosen airport and storm are kept in the address, so a view can be linked.

### Collection

- European wind warnings and Canadian ones disappear from their public servers, so a scheduled job saves them for a later study.

---

## Data Source

| Source | What it provides | Period |
| --- | --- | --- |
| [MET Norway MetAlerts](https://api.met.no/weatherapi/metalerts/2.0/documentation) | Norwegian gust warnings with outlines and texts | 2019 to April 2026 |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/request/gis/watchwarn.phtml) | US Wind Advisories and High Wind Warnings, with the original bulletins | 2019 to April 2026 |
| [Environment and Climate Change Canada Datamart](https://dd.weather.gc.ca/) | Canadian wind warnings | Last 30 days |
| [Mesonet airport archive](https://mesonet.agron.iastate.edu/request/download.phtml) | Wind and gust reports from airports in all three countries | Same periods |
| [MeteoAlarm](https://www.meteoalarm.org/) | European wind warnings, collected for later and not yet analysed | From the first collection |

### Cleaning and joining

- **Versions become one warning.** Updates, extensions and cancellations are linked into chains. The first version that covered the airport sets the gust, and later ones can only change the end.
- **The gust is read from free text** in Norwegian and English, in m/s, km/h, mph or knots. For a range, the lower number counts. 475 airport warnings gave no gust and were left out.
- **US bulletins are split by zone,** because one bulletin can name different gusts for different counties.
- **Airports are matched to areas** by outline in Norway and Canada and by forecast zone in the US.
- **Garbled reports are dropped.** A reading above 25 m/s that is more than twice anything else within three hours is a typing or sensor fault. Chico, California reported 59 m/s on a day with no storm.
- **Also left out:** 528 airport warnings withdrawn before they began, and 574 where the airport reported in under half of the hours.

---

## Tech Stack

- **Analysis:** Python 3.12, pandas, NumPy, PyArrow, shapely, scikit-learn, httpx, lxml
- **Dashboard:** React 19, Astryx, D3 geo, TypeScript, Vite
- **Automation:** GitHub Actions and GitHub Pages

---

## Prerequisites

- Python 3.12
- Node.js 24
- About 600 MB of disk space for a full rebuild. No accounts or keys are needed.

---

## Quick Start

To see the dashboard with the published results:

```bash
git clone https://github.com/HalcyonVector/Global-Alert-Verification.git
cd Global-Alert-Verification/web
npm ci
npm run dev
```

To rebuild everything from the sources, run these from the repository root. The first download is slow, because requests are spaced out, and is kept in `cache/`.

```bash
pip install -r requirements.txt
python -m pipeline.norway
python -m pipeline.canada
python -m pipeline.usa
python -m pipeline.airports stations
python -m pipeline.airports NO
python -m pipeline.airports CA
python -m pipeline.airports US
python -m pipeline.warnings
python -m pipeline.winds
python -m pipeline.score
python -m pipeline.model
python -m pipeline.site
```

Canada's server only holds 30 days, so a rebuild scores a different month there.

---

## Project Structure

```
pipeline/
  norway.py, usa.py, canada.py   download and parse each national record
  gusts.py                       read the named gust from the text
  airports.py                    choose stations and download their reports
  warnings.py                    link versions, match airports, build one table
  winds.py                       clean airport wind and find the peak in a window
  score.py                       grades, chance, intervals and windstorms
  model.py                       predict the outcome at issue time
  site.py, replays.json          write the file the dashboard reads
  collect.py                     save warnings that will not stay online
docs/wind_method.md              scoring rules, with dated changes
results/                         full output of the scoring and the model
tests/                           parsing, chaining, scoring and collection
web/                             the dashboard
```

---

## Architecture

```mermaid
flowchart LR
  A[National warning records] --> C[One table of airport warnings]
  B[Airport weather reports] --> D[Cleaned wind series]
  C --> E[Scoring and chance]
  D --> E
  E --> F[Prediction model]
  E --> G[data.json]
  F --> G
  G --> H[Dashboard on GitHub Pages]
  I[MeteoAlarm and Canada, four times a day] --> J[data branch]
```

The analysis runs on a computer and its results are committed. A push to `main` runs the tests, builds the page with the data inside it and publishes it. The collector is separate and writes only new warnings to the `data` branch.

---

## Validation

- **The rules came first.** The [scoring rules](docs/wind_method.md) were committed before any warning was compared with any wind. Three changes after the first run are listed there with their reasons.
- **The extremes were read by hand.** That is how the garbled gusts and the Canadian stations that are not airports were found.
- **The model never saw its test period while being tuned.** The test period was looked at twice, once before and once after two data faults were fixed.
- **33 automated tests** cover the parsers, version chains, grading, chance windows, windstorms and the collector.

```bash
pip install pytest
python -m pytest
```

---

## Honest Limitations

- **An airport is one point.** The wind may have arrived on a headland or a ridge nearby. "Fell short" means the airport did not see it.
- **Countries are not ranked.** Services write warnings differently: one may name the most likely gust and another the strongest possible one. Terrain differs too.
- **Canada is one month.** 88 checks from 18 days of weather in one winter, with no orange or red warning among them.
- **The US is a sample** of 160 airports drawn at random. 120 of them had a warning that could be scored.
- **Norway's older reports are sparser.** Many airports filed about half as many a year before 2022 or 2023 as they do now, which can miss a short peak and make a warning look worse.
- **Windstorms depend on local warning levels.** Where warnings name low gusts, more ordinary days count as storms.
- **The sources are not live.** The published numbers change only when the analysis is run again.

---

## Suggested Future Features

- Score European countries once each has 20 checks from the collected MeteoAlarm warnings.
- Add a second hazard that airports can judge, such as fog or snow, with its own rules written first.
- Publish the model's estimate for each new warning before the outcome is known, and score it in public.
- Compare the named gust with the forecast model available at the time.

---

## Author

**Sagnik**

GitHub: [@HalcyonVector](https://github.com/HalcyonVector)

---

## License

[MIT](LICENSE)
