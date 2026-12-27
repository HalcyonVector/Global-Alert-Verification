import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { percent } from '../data';
import type { Data } from '../data';
import { INK, flight, sheet } from '../scene/print';
import { useSpot } from '../scene/spots';

const FULL = 80; // sheets the tallest stack has room for

/** Two stacks for each kind of warning: sheets that came close on ordinary days, and under a warning. */
export function Ordinary({ data }: { data: Data }) {
  const g = data.wind.groups;
  const kinds = [
    ['Norway', 'yellow', g.NO.lower],
    ['Norway', 'orange or red', g.NO.higher],
    ['US', 'wind advisory', g.US.lower],
    ['US', 'high wind warning', g.US.higher],
    ['Canada', 'yellow', g.CA.lower],
  ] as const;
  const spot = useSpot((pen, { w, h }, age, share, time) => {
    const col = w / kinds.length;
    const wide = col * 0.36;
    const thick = (h - 20) / FULL;
    pen.strokeStyle = INK.key;
    pen.lineWidth = 1.4;
    pen.beginPath();
    pen.moveTo(0, h);
    pen.lineTo(w, h);
    pen.stroke();
    kinds.forEach(([, , group], i) => {
      const stacks = [
        [0.27, Math.round(group.chance_close * 100), INK.sheet],
        [0.7, Math.round(group.close * 100), INK.ochre],
      ] as const;
      stacks.forEach(([at, n, colour], k) => {
        for (let s = 0; s < n; s++) {
          const sway = Math.sin(s * 1.9 + i) * wide * 0.05;
          const to = flight(
            col * (i + at) + sway,
            h - thick * (s + 0.5),
            age,
            i * 0.25 + s * 0.022 + k * 0.3,
            w * 0.7,
          );
          if (to.p <= 0) continue;
          const lift = s === n - 1 ? 2 + Math.sin(time * 4 + i) * share * 5 : 0.6;
          sheet(
            pen,
            to.x,
            to.y,
            wide,
            thick + 0.6 + (1 - to.p) * 12,
            to.angle + Math.sin(s * 2.7) * 0.012,
            lift,
            colour,
            0.8,
          );
        }
      });
      if (age > 2.4 + i * 0.25) {
        // the 95% interval, as a bracket beside the stack
        const x = col * (i + 0.7) + wide * 0.62;
        const [low, high] = group.close_ci.map((v) => h - thick * v * 100);
        pen.lineWidth = 1.4;
        pen.beginPath();
        pen.moveTo(x - 3, low);
        pen.lineTo(x + 3, low);
        pen.moveTo(x, low);
        pen.lineTo(x, high);
        pen.moveTo(x - 3, high);
        pen.lineTo(x + 3, high);
        pen.stroke();
      }
    });
  });
  return (
    <VStack as="section" className="scene" id="luck" data-hills="0.1">
      <VStack className="words">
        <Heading level={2} className="plate">
          On an ordinary day, almost none fly that far
        </Heading>
        <Text as="p" display="block" className="say">
          Some airports are windy most weeks, so a warning there could match by luck. The white
          stack is how many sheets in a hundred came close at the same airports and hours on nearby
          days. The ochre stack is under a warning.
        </Text>
        <Text as="p" display="block" size="sm" color="secondary">
          Close means at least 80% of the named gust. Brackets are 95% intervals from resampling
          whole days. Canada had no orange or red wind warnings in its 30 days.
        </Text>
      </VStack>
      <VStack className="wide">
        <VStack ref={spot} className="spot stacks" />
        <VStack
          as="ul"
          className="stack-names"
          aria-label="Share of checks that came close, on ordinary days and under a warning"
        >
          {kinds.map(([place, level, group]) => (
            <VStack as="li" key={place + level}>
              <Text display="block" weight="bold" hasTabularNumbers>
                {percent(group.chance_close)}
                <span className="hidden"> on ordinary days,</span>{' '}
                <span aria-hidden="true">against</span> {percent(group.close)}
                <span className="hidden"> under a warning</span>
              </Text>
              <Text display="block" size="sm">
                {place}, {level}
              </Text>
            </VStack>
          ))}
        </VStack>
      </VStack>
    </VStack>
  );
}
