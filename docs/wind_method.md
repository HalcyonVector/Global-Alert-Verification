# Wind Study: Scoring Rules

Written and committed on 24 December 2026, before any warning was compared with a wind reading. Any later change is added at the end with its date and reason.

What was already known: how many warnings there are, what they say, and which airports report. No warning had been compared with any wind.

## Why wind, and why these three countries

Every airport in the world reports wind in the same format, so one yardstick works everywhere. Rain, snow and heat do not have that. The study needs warnings that have already ended, and only three national services were found to publish a past record without an account:

| Service | Record used | Warnings |
| --- | --- | --- |
| MET Norway | January 2019 to April 2026 | Wind gust warnings over land |
| US National Weather Service | January 2019 to April 2026 | Wind Advisory and High Wind Warning |
| Environment and Climate Change Canada | The last 30 days | Wind warnings |

## Why each warning is held to its own words

The first plan was to use each agency's published threshold. That does not work:

- **Canada** replaced its numeric criteria with impact guides, which give no wind speed.
- **The United States** gives typical values and leaves the rest "locally defined" ([NWSI 10-515](https://www.weather.gov/media/directives/010_pdfs/pd01005015curr.pdf)).
- **Norway** publishes a table by district and season and calls it approximate ([MET Norway](https://www.met.no/vaer-og-klima/ekstremvaervarsler-og-andre-farevarsler/vaerfenomener-som-kan-gi-farevarsel-fra-met/vind-over-land)). Its machine-readable trigger level is a mean wind in older warnings and a gust in newer ones, so it cannot be used.

All three do tell the public what gust to expect. That is the test: **did the wind reach the gust the warning named?**

## The named gust

- Read from the warning text. For a range such as "80 to 100 km/h", the lower number.
- "Up to 90 km/h" counts as 90.
- Where a text gives a second, higher figure for special places, the first general figure is used.
- A US bulletin covers several groups of zones. Only the part for the airport's own zone is read.
- A warning with no gust in its text is left out and counted.

## What is scored

One **airport warning**: one warning at one airport inside its area.

- US airports are 160 stations drawn at random with a fixed seed from full ASOS stations that have run since before 2018. Norway and Canada use every airport that reports.
- The first version of the warning that covered the airport sets the gust. Later versions can change when it ends.
- A warning withdrawn before it began is counted separately and not scored.
- The window runs from the stated start (or the time of issue, if later) to the end, with one hour added on each side.
- The airport must have reported in at least half of the hours in the window.

## Grades

The peak is the strongest wind the airport reported in the window.

- **Reached:** the peak was at least the named gust.
- **Close:** the peak was at least 80% of it.
- **Fell short:** anything less.

A warning covers a wide area and often says the gusts are local. An airport is one point, usually on flat ground. "Fell short" means the airport did not see it, not that nobody did.

## Same instruments

US airports log the peak gust of each hour. Norwegian airports report only what blew in the few minutes before each report, so they miss some peaks. The comparison between countries therefore uses only the wind and gust in the report body, for every country. The result with US hourly peaks added is given beside it.

## Chance

Windy places would match some warnings by luck. Each airport warning is compared with the same airport and clock hours on every day from 7 to 28 days before and after. The chance rate is the share of those windows that earn the same grade.

## Warnings that never came

A **windstorm** is a spell at one airport with gusts at its usual warning level in at least three separate clock hours, where spells less than 12 hours apart are joined. The usual level is the median gust named in warnings for that airport, which needs at least three warnings. The three-hour rule keeps out single thunderstorm gusts, which other warnings cover.

Each windstorm is one of: warned before it began, warned after it began, or not warned.

Canada is left out, because 30 days are too few.

## Uncertainty

Warnings issued on the same day describe the same weather, so the 95% intervals come from resampling whole days. A group with fewer than 20 scored airport warnings is described, not judged.

## Prediction

The model estimates, at the time of issue, whether an airport warning will be graded close or better. It sees nothing recorded after that time.

- Trained on 2019 to 2023, tuned on 2024, tested once on January 2025 to April 2026.
- Three contenders: always guessing the past rate for the country and level, logistic regression, and gradient boosted trees.
- Judged by Brier score, AUROC and calibration. Canada is not used in training and serves as a test on a country the model has never seen.

## Changes after the first run

24 December 2026. The first run was checked by reading its most extreme rows. That led to three changes. None was chosen for its effect on the rates.

- **Lone spikes are dropped.** Chico, California showed 59 m/s on a day with no storm, from one garbled report. A reading above 25 m/s that is more than twice anything else at that airport within three hours is now removed.
- **Canada now follows the rule as written.** The rule says airports, but the station list also held automatic stations, many on exposed islands such as Solander Island. Only airports (codes beginning CY or CZ) are kept.
- **The simpler model leads.** Logistic regression and boosted trees tied on the test period, so the page shows logistic regression. The test period has therefore been looked at twice, once before and once after the two data fixes above.
