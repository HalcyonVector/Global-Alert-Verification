import type { Replay } from '../data';

/** The wind that moves the whole picture: one recorded storm, as a share of the gust its warning named. */
export const air = { share: 0.6, time: 0, blowing: true, minute: 0, speed: 0 };

const HOURS_PER_SECOND = 1.6;
let storm: Replay | null = null;

export const peakOf = (r: Replay) =>
  r.wind
    .filter(([t]) => t >= r.start - 60 && t <= r.end + 60)
    .reduce((a, b) => (b[1] > a[1] ? b : a));

function windAt(wind: Replay['wind'], minute: number) {
  let low = 0;
  let high = wind.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (wind[middle][0] < minute) low = middle + 1;
    else high = middle;
  }
  const [t2, v2] = wind[low];
  const [t1, v1] = wind[Math.max(0, low - 1)];
  return t2 === t1 ? v2 : v1 + (v2 - v1) * Math.min(1, Math.max(0, (minute - t1) / (t2 - t1)));
}

/** Start a storm at the beginning, or rest on its strongest moment for readers who prefer less motion. */
export function letBlow(next: Replay, calm: boolean) {
  storm = next;
  air.blowing = !calm;
  air.minute = calm ? peakOf(next)[0] : next.wind[0][0];
  air.speed = windAt(next.wind, air.minute);
  if (calm) air.share = air.speed / next.gust;
}

/** Move the storm on by `gap` seconds. Trees and paper follow with a little inertia. */
export function advance(gap: number) {
  if (!storm || !air.blowing) return;
  air.time += gap;
  air.minute += gap * HOURS_PER_SECOND * 60;
  if (air.minute > storm.wind[storm.wind.length - 1][0]) air.minute = storm.wind[0][0];
  air.speed = windAt(storm.wind, air.minute);
  air.share += (air.speed / storm.gust - air.share) * (1 - Math.exp(-gap / 0.35));
}
