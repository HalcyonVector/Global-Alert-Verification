export type Country = 'NO' | 'US' | 'CA';
export type Range = [number, number];

export interface Group {
  scored: number;
  warnings: number;
  airports: number;
  days: number;
  judged: boolean;
  reached: number;
  reached_ci: Range;
  close: number;
  close_ci: Range;
  reached_with_peaks: number;
  close_with_peaks: number;
  chance_reached: number;
  chance_close: number;
  gap_close: number;
  gap_close_ci: Range;
  median_ratio: number;
}
export interface Spells {
  count: number;
  airports: number;
  before: number;
  after: number;
  none: number;
  before_share: number;
  before_ci: Range;
  none_share: number;
  none_ci: Range;
  median_lead_hours: number;
  none_from_top_4: number;
  none_share_typical_airport: number;
}
export interface Judged {
  brier: number;
  brier_ci: Range;
  auroc: number | null;
}
export type Contender = 'past_rate' | 'logistic' | 'trees';
export interface Model {
  rows: { train: number; tune: number; test: number };
  test: Record<Contender, Judged>;
  canada: Record<Contender, Judged> & { n: number; base_rate: number };
  calibration: Record<'logistic' | 'trees', { said: number; seen: number; n: number }[]>;
  importance: { name: string; loss: number }[];
  base_rate: number;
}
/** Start day, named gust, peak, share of the gust, 1 for the higher level, model estimate. */
export type LogRow = [string, number, number, number, 0 | 1, number | null];
export interface Place {
  id: string;
  name: string;
  region: string;
  country: Country;
  lon: number;
  lat: number;
  n: number;
  median: number;
  reached: number;
  close: number;
  storms: number;
  unwarned: number;
  log: LogRow[];
}
export interface Replay {
  title: string;
  note: string;
  country: Country;
  airport: string;
  name: string;
  level: 'lower' | 'higher';
  issued: number;
  start: number;
  end: number;
  gust: number;
  unit: string;
  scale: number;
  ratio: number;
  wind: [number, number][];
}
export interface Data {
  wind: {
    counts: Record<
      Country,
      {
        airport_warnings: number;
        warnings: number;
        first_issued: string;
        last_issued: string;
        withdrawn: number;
        no_gust: number;
        too_few_reports: number;
        scored: number;
      }
    >;
    groups: Record<Country, Record<'all' | 'lower' | 'higher', Group>>;
    windstorms: Record<'NO' | 'US', Spells>;
  };
  model: Model;
  total: number;
  warnings: number;
  spread: Record<Country, number[]>;
  months: { country: 'NO' | 'US'; month: number; before: number; after: number; none: number }[];
  places: Place[];
  replays: Replay[];
}

export const COUNTRY: Record<Country, string> = { NO: 'Norway', US: 'United States', CA: 'Canada' };
export const UNIT: Record<Country, [string, number]> = {
  NO: ['m/s', 1],
  US: ['mph', 1 / 0.44704],
  CA: ['km/h', 3.6],
};

/** The chosen warning and airport live in the address, so a view can be linked. */
export const fromUrl = (key: string) => new URLSearchParams(window.location.search).get(key);
export function toUrl(key: string, value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(key, value);
  window.history.replaceState(null, '', url);
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;
export const count = (n: number) => n.toLocaleString('en-US');
export const speed = (ms: number, country: Country) =>
  `${Math.round(ms * UNIT[country][1])}\u00a0${UNIT[country][0]}`;
export const day = (iso: string) =>
  new Date(`${iso}T00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const grade = (ratio: number) => (ratio >= 1 ? 'reached' : ratio >= 0.8 ? 'close' : 'short');
export const GRADE = { reached: 'Reached', close: 'Close', short: 'Fell short' } as const;
export const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
