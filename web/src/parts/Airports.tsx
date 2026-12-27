import { ViewTransition, startTransition, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { geoAlbers, geoConicConformal, geoConicEqualArea, geoPath } from 'd3-geo';
import type { GeoPermissibleObjects } from 'd3-geo';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { COUNTRY, GRADE, count, day, fromUrl, grade, percent, speed, toUrl } from '../data';
import type { Country, Data, Place } from '../data';
import land from '../land.json';

const SIZE: Record<Country, [number, number]> = { NO: [560, 620], US: [820, 520], CA: [760, 600] };
const PROJECT = {
  NO: () => geoConicConformal().rotate([-16, 0]).parallels([60, 70]),
  US: () => geoAlbers(),
  CA: () => geoConicEqualArea().rotate([96, 0]).parallels([50, 70]),
};
const TOO_FEW = 5;
const FIRST: Record<Country, string> = { NO: 'ENBO', US: 'DDC', CA: 'CYYT' };
const FAR_NORTH: { id: string; spot: [number, number] } = { id: 'ENSB', spot: [110, 90] };
const LINE = 34; // length of a streamer that flew the whole promise

const outline = (country: Country) =>
  land[country] as unknown as { land: GeoPermissibleObjects; borders?: GeoPermissibleObjects };

function Map({
  country,
  places,
  chosen,
  onChoose,
}: {
  country: Country;
  places: Place[];
  chosen: string;
  onChoose: (id: string) => void;
}) {
  const [width, height] = SIZE[country];
  const drawn = useMemo(() => {
    const projection = PROJECT[country]().fitExtent(
      [
        [14, 24],
        [width - 40, height - 14],
      ],
      outline(country).land as never,
    );
    const path = geoPath(projection);
    return {
      land: path(outline(country).land) ?? '',
      borders: outline(country).borders ? (path(outline(country).borders!) ?? '') : '',
      marks: places
        .map((p) => ({
          place: p,
          spot: p.id === FAR_NORTH.id ? FAR_NORTH.spot : projection([p.lon, p.lat])!,
        }))
        .filter((m) => m.spot),
    };
  }, [country, places, width, height]);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="map"
      role="group"
      aria-label={`Airports in ${COUNTRY[country]}. The list above the map holds the same airports.`}
    >
      {[13, 8, 4].map((w, i) => (
        <path key={w} d={drawn.land} className={`shoal s${i}`} strokeWidth={w * 2} />
      ))}
      <path d={drawn.land} className="isle" />
      {drawn.borders && <path d={drawn.borders} className="borders" />}
      {country === 'NO' && (
        <text x={FAR_NORTH.spot[0]} y={FAR_NORTH.spot[1] + 22} textAnchor="middle">
          Svalbard, much further north
        </text>
      )}
      {drawn.marks.map(({ place, spot }) => {
        const end = Math.min(1.3, place.median) * LINE;
        return (
          <g
            key={place.id}
            transform={`translate(${spot[0].toFixed(1)} ${spot[1].toFixed(1)})`}
            onClick={() => onChoose(place.id)}
            className={`port ${place.id === chosen ? 'chosen' : ''} ${place.n < TOO_FEW ? 'few' : ''}`}
          >
            <title>{`${place.name}: median ${percent(place.median)} of the named gust, ${place.n} checks`}</title>
            <circle r="11" className="hit" />
            <path d={`M0 0Q${end * 0.5} ${-7} ${end} -3`} className="string" />
            <circle r="2.4" />
            <path
              d={`M${end - 4} -7l9 1.5l-1 6l-9 -1.5z`}
              className={`slip ${grade(place.median)}`}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Every warning at one airport, oldest at the top, let go from the left and landed as far as the wind carried it. */
function Record({ place }: { place: Place }) {
  const [on, setOn] = useState<number | null>(null);
  const [w, h] = [420, 380];
  const x = (share: number) => (Math.min(1.6, share) / 1.6) * w;
  const gap = Math.min(16, (h - 34) / place.log.length);
  const row = on === null ? null : place.log[on];
  return (
    <VStack className="record">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`${place.n} warnings at ${place.name}: ${place.reached} reached the named gust and ${place.close - place.reached} came close.`}
        onPointerLeave={() => setOn(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.floor((((e.clientY - box.top) / box.height) * h - 14) / gap);
          setOn(i >= 0 && i < place.log.length ? i : null);
        }}
      >
        <line x1={x(0.8)} x2={x(0.8)} y1="8" y2={h - 18} className="post80" />
        <line x1={x(1)} x2={x(1)} y1="2" y2={h - 18} className="post100" />
        <text x={x(0.8) - 6} y={h - 3} textAnchor="middle">
          80%
        </text>
        <text x={x(1) + 6} y={h - 3} textAnchor="middle">
          Named gust
        </text>
        {place.log.map((r, i) => (
          <g
            key={i}
            transform={`translate(${x(r[3]).toFixed(1)} ${(14 + (i + 0.5) * gap).toFixed(1)})`}
            className={on === i ? 'on' : ''}
          >
            <rect
              x="-9"
              y={-Math.max(2, Math.min(5, gap * 0.8))}
              width="18"
              height={Math.max(3, Math.min(10, gap * 1.5))}
              transform={`rotate(${((i * 53) % 24) - 12})`}
              className={`slip blown ${grade(r[3])}`}
              style={{ '--i': Math.min(i, 70) } as CSSProperties}
            />
          </g>
        ))}
      </svg>
      <Text display="block" size="sm" color="secondary" className="tell" hasTabularNumbers>
        {row
          ? `${day(row[0])}: warned of ${speed(row[1], place.country)}, recorded ${speed(row[2], place.country)}. ${GRADE[grade(row[3])]}.${row[5] === null ? '' : ` The model gave it ${percent(row[5])} to come close.`}`
          : 'One sheet for each warning, oldest at the top. Point at one to read it.'}
      </Text>
    </VStack>
  );
}

export function Airports({ data }: { data: Data }) {
  const linked = data.places.find((p) => p.id === fromUrl('airport'));
  const [country, setCountry] = useState<Country>(linked?.country ?? 'NO');
  const [picked, setPicked] = useState(linked?.id ?? FIRST.NO);
  const places = useMemo(() => data.places.filter((p) => p.country === country), [data, country]);
  const place = places.find((p) => p.id === picked) ?? places[0];
  const choose = (id: string) => {
    toUrl('airport', id);
    startTransition(() => setPicked(id));
  };
  return (
    <VStack as="section" className="scene" id="airports" data-hills="0.05">
      <VStack className="words map-words">
        <Heading level={2} className="plate">
          Some places fall short again and again
        </Heading>
        <Text as="p" display="block" className="say">
          Every airport flies a streamer as long as its typical warning: the share of the named gust
          that arrived.
        </Text>
        <SegmentedControl
          label="Country"
          value={country}
          onChange={(v) => {
            toUrl('airport', FIRST[v as Country]);
            startTransition(() => {
              setCountry(v as Country);
              setPicked(FIRST[v as Country]);
            });
          }}
        >
          {(['NO', 'US', 'CA'] as const).map((c) => (
            <SegmentedControlItem key={c} value={c} label={COUNTRY[c]} />
          ))}
        </SegmentedControl>
        <Selector
          label="Airport"
          hasSearch
          value={place.id}
          onChange={(v) => v && choose(v)}
          searchPlaceholder="Find an airport…"
          options={[...places]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((p) => ({ value: p.id, label: p.region ? `${p.name}, ${p.region}` : p.name }))}
        />
      </VStack>
      <ViewTransition key={country} enter="map-in" exit="map-out" default="none">
        <VStack className="map-box">
          <Map country={country} places={places} chosen={place.id} onChoose={choose} />
        </VStack>
      </ViewTransition>
      <ViewTransition key={place.id} enter="card-in" exit="card-out" default="none">
        <VStack className="place" aria-live="polite">
          <Heading level={3} className="place-name">
            {place.name}
          </Heading>
          <Text as="p" display="block">
            {place.n < TOO_FEW
              ? `Only ${place.n} ${place.n === 1 ? 'check' : 'checks'} here, so read this as a list and not a rate.`
              : `A typical warning brought ${percent(place.median)} of the wind it named. ${count(place.reached)} of ${count(place.n)} reached the gust, ${count(place.close - place.reached)} more came close.`}
            {place.storms > 0 &&
              ` It had ${place.storms} ${place.storms === 1 ? 'windstorm' : 'windstorms'}, ${place.unwarned || 'none'} without a wind warning.`}
          </Text>
          <Record place={place} />
        </VStack>
      </ViewTransition>
    </VStack>
  );
}
