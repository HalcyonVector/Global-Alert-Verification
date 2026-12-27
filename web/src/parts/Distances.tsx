import { useMemo, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { COUNTRY, count, percent } from '../data';
import type { Country, Data } from '../data';
import { INK, flight, sheet } from '../scene/print';
import { useSpot } from '../scene/spots';

const FAR = 160; // percent of the named gust at the right edge
const BIN = 5;
const COUNTRIES: Country[] = ['NO', 'US', 'CA'];
export const colourOf = (share: number) =>
  share >= 100 ? INK.prussian : share >= 80 ? INK.ochre : INK.sheet;

/** A post in the ground. The tall one stands at the gust the warning named. */
export function posts(
  pen: CanvasRenderingContext2D,
  x80: number,
  x100: number,
  y: number,
  tall: number,
) {
  pen.strokeStyle = INK.key;
  pen.lineWidth = 1;
  pen.setLineDash([2, 5]);
  pen.beginPath();
  pen.moveTo(x80, y);
  pen.lineTo(x80, y - tall * 0.72);
  pen.stroke();
  pen.setLineDash([]);
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(x100, y);
  pen.lineTo(x100, y - tall);
  pen.stroke();
}

export function Distances({ data }: { data: Data }) {
  const [on, setOn] = useState<{ row: number; bin: number } | null>(null);
  const rows = useMemo(
    () =>
      COUNTRIES.map((country) => {
        const all = data.spread[country];
        const heights = new Map<number, number>();
        // A hundred sheets stand for every check: the middle of each hundredth, in order.
        const sheets = Array.from({ length: 100 }, (_, i) => {
          const share = all[Math.min(all.length - 1, Math.floor(((i + 0.5) / 100) * all.length))];
          const bin = Math.min(FAR / BIN - 1, Math.floor(share / BIN));
          const level = heights.get(bin) ?? 0;
          heights.set(bin, level + 1);
          return { share, bin, level, wait: ((i * 37) % 100) / 55 };
        });
        const bins = Array<number>(FAR / BIN).fill(0);
        for (const v of all) bins[Math.min(bins.length - 1, Math.floor(v / BIN))]++;
        return {
          country,
          sheets,
          bins,
          group: data.wind.groups[country].all,
          middle: all[Math.floor(all.length / 2)],
        };
      }),
    [data],
  );

  const spot = useSpot((pen, { w, h }, age, share, time) => {
    const row = h / 3;
    const step = w / (FAR / BIN);
    const thick = Math.min(9, (row - 46) / 15);
    rows.forEach((r, i) => {
      const y = row * (i + 1) - 26;
      pen.strokeStyle = INK.key;
      pen.lineWidth = 1.4;
      pen.beginPath();
      pen.moveTo(0, y);
      pen.lineTo(w, y);
      pen.stroke();
      posts(pen, w * (80 / FAR), w * (100 / FAR), y, row - 40);
      r.sheets.forEach((s, k) => {
        const at = flight(
          (s.bin + 0.5) * step,
          y - thick * (s.level + 0.5) - 1,
          age,
          s.wait + i * 0.35,
          w * 0.9,
        );
        if (at.p <= 0) return;
        const lively =
          s.level + 1 === r.sheets.filter((o) => o.bin === s.bin).length
            ? Math.sin(time * 5 + k) * share * 1.6
            : 0;
        sheet(
          pen,
          at.x,
          at.y,
          step - 3,
          thick + (1 - at.p) * 7,
          at.angle,
          (1 - at.p) * 6 + lively,
          colourOf(s.share),
          on?.row === i && on.bin === s.bin ? 2 : 0.9,
        );
      });
    });
  });

  return (
    <VStack as="section" className="scene" id="distance" data-hills="0.12">
      <VStack className="words">
        <Heading level={2} className="plate">
          Most sheets land just short
        </Heading>
        <Text as="p" display="block" className="say">
          Each row lets go a hundred sheets, one for every hundredth of a country’s checks. The
          further right a sheet lands, the more of the promised gust the airport felt. The solid
          post is the full promise, the dotted one four fifths of it.
        </Text>
        <VStack as="ul" className="tints">
          <li>
            <i className="tint t-short" />
            Fell short
          </li>
          <li>
            <i className="tint t-close" />
            Close, at least 80%
          </li>
          <li>
            <i className="tint t-reached" />
            Reached
          </li>
        </VStack>
        <Text as="p" display="block" size="sm" color="secondary" className="tell" hasTabularNumbers>
          {on
            ? `${COUNTRY[rows[on.row].country]}, ${on.bin * BIN}${on.bin === FAR / BIN - 1 ? '% or more' : ` to ${(on.bin + 1) * BIN - 1}%`} of the named gust: ${count(rows[on.row].bins[on.bin])} checks`
            : 'Point at a pile for the exact number of checks.'}
        </Text>
      </VStack>
      <VStack className="wide with-side">
        <VStack
          ref={spot}
          className="spot rows"
          onPointerLeave={() => setOn(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setOn({
              row: Math.min(2, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * 3))),
              bin: Math.min(
                FAR / BIN - 1,
                Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * (FAR / BIN))),
              ),
            });
          }}
        >
          {rows.map((r, i) => (
            <VStack key={r.country} className="row-label" style={{ top: `${(i / 3) * 100}%` }}>
              <Heading level={3} className="row-name">
                {COUNTRY[r.country]}
              </Heading>
              <Text display="block" size="sm" color="secondary">
                {count(r.group.scored)} checks at {r.group.airports} airports
              </Text>
            </VStack>
          ))}
          <VStack className="scale" aria-hidden="true">
            {[0, 40, 80, 100, 140].map((v) => (
              <span key={v} style={{ left: `${(v / FAR) * 100}%` }}>
                {v}%
              </span>
            ))}
          </VStack>
        </VStack>
        <VStack className="side">
          {rows.map((r) => (
            <VStack key={r.country} className="side-row">
              <Text display="block" className="figure" hasTabularNumbers>
                {percent(r.group.reached)}
              </Text>
              <Text display="block" size="sm">
                reached the gust, {percent(r.group.close)} at least came close. Half stopped below{' '}
                {r.middle}%.
              </Text>
            </VStack>
          ))}
        </VStack>
      </VStack>
    </VStack>
  );
}
