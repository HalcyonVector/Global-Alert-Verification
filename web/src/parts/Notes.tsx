import type { ReactNode } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { count, percent } from '../data';
import type { Data } from '../data';
import { Out, REPOSITORY } from '../Footer';
import { INK, dice, sheet } from '../scene/print';
import { useSpot } from '../scene/spots';

const EACH = 25; // checks behind one fallen sheet

const Note = ({ title, children }: { title: string; children: ReactNode }) => (
  <VStack className="note">
    <Heading level={3} className="row-name">
      {title}
    </Heading>
    <Text as="p" display="block">
      {children}
    </Text>
  </VStack>
);

export function Notes({ data }: { data: Data }) {
  const { counts, groups } = data.wind;
  const sum = (key: 'withdrawn' | 'no_gust' | 'too_few_reports') =>
    (['NO', 'US', 'CA'] as const).reduce((n, c) => n + counts[c][key], 0);
  const left = sum('withdrawn') + sum('no_gust') + sum('too_few_reports');
  const fallen = useSpot((pen, { w, h }, _age, share, time) => {
    const roll = dice(17);
    for (let i = 0; i < Math.round(left / EACH); i++) {
      const [x, y, turn, size] = [
        roll() * w,
        h * (0.1 + roll() * 0.8),
        (roll() - 0.5) * 1.2,
        0.8 + roll() * 0.5,
      ];
      sheet(
        pen,
        x,
        y,
        30 * size,
        13 * size,
        turn * 0.5,
        2 + Math.max(0, Math.sin(time * 3 + i)) * share * 5,
        INK.sheet,
        1,
      );
    }
  });
  return (
    <VStack as="section" className="scene" id="method" data-hills="0.5">
      <VStack className="words">
        <Heading level={2} className="plate">
          Read this before quoting a number
        </Heading>
        <Text as="p" display="block" className="say">
          What the sheets can and cannot tell you, and how they were counted.
        </Text>
      </VStack>
      <VStack className="notes">
        <Note title="Short is not false">
          A warning covers a wide area and often says the gusts are local. An airport is one point
          on open ground. The wind may have arrived on a headland nearby.
        </Note>
        <Note title="Held to its own words">
          Agencies set different thresholds, and Canada no longer publishes one. All three name the
          gust they expect, so that is the test. For a range, the lower number counts.
        </Note>
        <Note title="Instruments differ">
          US airports log the peak of every hour, Norwegian ones only the minutes before each
          report. The comparison uses what all three share. With logged peaks, the US share that
          reached the gust rises from {percent(groups.US.all.reached)} to{' '}
          {percent(groups.US.all.reached_with_peaks)}.
        </Note>
        <Note title="Canada is one month">
          Its server keeps 30 days, so {groups.CA.all.scored} checks come from {groups.CA.all.days}{' '}
          days of one winter. Norway and the US cover January 2019 to April 2026.
        </Note>
        <Note title="Left out">
          {count(left)} checks, the sheets lying on the ground here, one for every {EACH}. In{' '}
          {count(sum('withdrawn'))} the warning was withdrawn before it began,{' '}
          {count(sum('no_gust'))} named no gust and in {count(sum('too_few_reports'))} the airport
          reported too rarely. US airports are a random sample of 160.
        </Note>
        <Note title="The rules came first">
          They were{' '}
          <Out href={`${REPOSITORY}/blob/main/docs/wind_method.md`}>written and committed</Out>{' '}
          before any warning met any wind reading. The first run exposed garbled gusts and Canadian
          stations that are not airports, and led to three changes, each dated there.
        </Note>
      </VStack>
      <VStack ref={fallen} className="fallen" aria-hidden="true" />
    </VStack>
  );
}
