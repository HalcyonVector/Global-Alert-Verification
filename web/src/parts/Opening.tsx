import { useEffect, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { COUNTRY, calmMotion, count, fromUrl, toUrl } from '../data';
import type { Data } from '../data';
import { air, letBlow } from '../scene/wind';

const clock = (minute: number) =>
  new Date(minute * 60000).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });

export function Opening({ data }: { data: Data }) {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      data.replays.findIndex((r) => r.airport === fromUrl('replay')),
    ),
  );
  const storm = data.replays[index];
  const [now, setNow] = useState({ speed: 0, minute: storm.wind[0][0] });
  useEffect(() => {
    letBlow(storm, calmMotion());
    const read = () => setNow({ speed: air.speed, minute: air.minute });
    read();
    const timer = window.setInterval(read, 200);
    return () => window.clearInterval(timer);
  }, [storm]);
  const say = (ms: number) => `${Math.round(ms * storm.scale)}\u00a0${storm.unit}`;
  return (
    <VStack as="section" className="scene opening" id="top" data-hills="1">
      <VStack className="words">
        <Heading level={1} className="name">
          Global Alert Verification
        </Heading>
        <Text as="p" display="block" className="say">
          A wind warning is a promise on a sheet of paper. This scroll follows {count(data.total)}{' '}
          of them, from three countries, as far as the wind really carried them.
        </Text>
        <VStack className="storm">
          <Text as="p" display="block" className="aloft" hasTabularNumbers>
            {storm.name}, {clock(now.minute)}: <strong>{say(now.speed)}</strong> of the{' '}
            {say(storm.gust)} it was warned of.
          </Text>
          <Text as="p" display="block" size="sm" color="secondary">
            This recorded wind is bending the trees. {storm.note} At its strongest, the wind reached{' '}
            {Math.round(storm.ratio * 100)}% of the named gust.
          </Text>
          <Selector
            label="Wind that moves the picture"
            value={String(index)}
            onChange={(v) => {
              if (!v) return;
              toUrl('replay', data.replays[Number(v)].airport);
              setIndex(Number(v));
            }}
            options={data.replays.map((r, i) => ({
              value: String(i),
              label: `${r.title}, ${COUNTRY[r.country]}`,
            }))}
          />
        </VStack>
      </VStack>
    </VStack>
  );
}
