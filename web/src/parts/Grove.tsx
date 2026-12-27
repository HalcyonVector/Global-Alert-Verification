import { useMemo } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { COUNTRY, count, percent } from '../data';
import type { Data } from '../data';
import { INK, dice, drawTree, grow, sheet } from '../scene/print';
import { useSpot } from '../scene/spots';

const KINDS = Array.from({ length: 5 }, (_, i) => grow(40 + i, 100, 1, 5));
const ROWS = 4;
const ACROSS = 25;

/** Each kind of tree is drawn once a frame, leafy and bare, and stamped wherever it stands. */
const stamps = KINDS.flatMap(() => [
  document.createElement('canvas'),
  document.createElement('canvas'),
]);
const WIDE = 2.1;
const HIGH = 1.45;
function stamp(kind: number, bare: boolean, tall: number, share: number, time: number) {
  const node = stamps[kind * 2 + Number(bare)];
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [Math.ceil(tall * WIDE * sharp), Math.ceil(tall * HIGH * sharp)];
  if (node.width !== w || node.height !== h) {
    node.width = w;
    node.height = h;
  }
  const pen = node.getContext('2d')!;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, w, h);
  pen.setTransform((tall * sharp) / 100, 0, 0, (tall * sharp) / 100, w * 0.3, h - 4);
  drawTree(
    pen,
    KINDS[kind],
    0,
    0,
    0.35 + share * 0.75,
    time + kind * 1.7,
    bare ? INK.vermilion : INK.bark,
    bare ? '' : INK.moss,
    5.5,
  );
  return node;
}

/** A hundred trees for a hundred windstorms. A tree with a sheet caught in it was warned. */
function Hundred({ country, data }: { country: 'NO' | 'US'; data: Data }) {
  const spells = data.wind.windstorms[country];
  const before = Math.round((spells.before / spells.count) * 100);
  const none = Math.round((spells.none / spells.count) * 100);
  const trees = useMemo(() => {
    const roll = dice(country === 'NO' ? 91 : 92);
    return Array.from({ length: 100 }, (_, i) => {
      const column = Math.floor(i / ROWS);
      return {
        kind: Math.floor(roll() * KINDS.length),
        column,
        row: i % ROWS,
        dx: (roll() - 0.5) * 0.3,
        tall: 0.82 + roll() * 0.24,
        state: i < before ? 'before' : i < 100 - none ? 'after' : 'none',
        wait: column * 0.09 + roll() * 0.4,
      };
    }).sort((a, b) => a.row - b.row);
  }, [country, before, none]);
  const spot = useSpot((pen, { w, h }, age, share, time) => {
    const step = w / (ACROSS + 1.2);
    const tall = Math.min((h / ROWS) * 0.78, step * 2.4);
    const drawn = KINDS.map((_, k) => [
      stamp(k, false, tall, share, time),
      stamp(k, true, tall, share, time),
    ]);
    for (const t of trees) {
      const rise = Math.min(1, Math.max(0, (age - t.wait) / 0.5));
      if (!rise) continue;
      const x = step * (t.column + 0.7 + t.dx + (t.row % 2) * 0.4);
      const y = tall * 1.6 + ((h - tall * 1.6 - 4) * t.row) / (ROWS - 1);
      const size = tall * t.tall * rise;
      const bare = t.state === 'none';
      pen.save();
      pen.translate(x, y);
      pen.scale(size, size);
      pen.drawImage(drawn[t.kind][Number(bare)], -WIDE * 0.3, -HIGH, WIDE, HIGH);
      pen.restore();
      if (!bare && age > t.wait + 0.8) {
        const caught = Math.min(1, (age - t.wait - 0.8) / 0.7);
        const go = 1 - (1 - caught) ** 3;
        sheet(
          pen,
          x + tall * 0.16 - (1 - go) * w * 0.5,
          y - tall * t.tall * 0.55 - (1 - go) * 50,
          tall * 0.26,
          tall * 0.19,
          0.25 + Math.sin(time * 5 + x) * 0.18 * share + (1 - go) * 5,
          2,
          t.state === 'after' ? INK.ochre : INK.sheet,
          0.9,
        );
      }
    }
  });
  return (
    <VStack className="grove">
      <VStack className="grove-words">
        <Heading level={3} className="row-name">
          {COUNTRY[country]}
        </Heading>
        <Text display="block">
          <strong className="bare">{percent(spells.none_share)} never warned</strong>,{' '}
          {percent(spells.before_share)} warned before, {percent(spells.after / spells.count)} once
          begun
        </Text>
        <Text display="block" size="sm" color="secondary">
          {count(spells.count)} windstorms at {spells.airports} airports. Typical notice{' '}
          {Math.round(spells.median_lead_hours)} hours.
        </Text>
      </VStack>
      <VStack
        ref={spot}
        className="spot trees"
        role="img"
        aria-label={`${COUNTRY[country]}: of 100 windstorms, ${before} were warned before they began, ${100 - before - none} after, ${none} never.`}
      />
    </VStack>
  );
}

export function Grove({ data }: { data: Data }) {
  const { NO, US } = data.wind.windstorms;
  return (
    <VStack as="section" className="scene" id="unwarned" data-hills="0.35">
      <VStack className="words">
        <Heading level={2} className="plate">
          A third of the storms sent no sheet ahead
        </Heading>
        <Text as="p" display="block" className="say">
          Now the other way round. Each tree is one in a hundred windstorms, meaning three hours or
          more with gusts as strong as local warnings usually name. A sheet in the branches is a
          wind warning. The bare red trees had none.
        </Text>
        <VStack as="ul" className="tints">
          <li>
            <i className="tint t-short" />
            Warned before it began
          </li>
          <li>
            <i className="tint t-close" />
            Warned once it had begun
          </li>
          <li>
            <i className="tint t-none" />
            Never warned
          </li>
        </VStack>
        <Text as="p" display="block" size="sm" color="secondary">
          A few airports weigh heavily. Four of them supply {US.none_from_top_4} of the {US.none} US
          misses, because warnings there name low gusts and ordinary windy days count as storms.
          Averaged over airports, {percent(US.none_share_typical_airport)} went unwarned in the US
          and {percent(NO.none_share_typical_airport)} in Norway. Some had a winter storm or
          thunderstorm warning, which is not counted here. Trees are rounded to whole ones.
        </Text>
      </VStack>
      <VStack className="wide groves">
        <Hundred country="NO" data={data} />
        <Hundred country="US" data={data} />
      </VStack>
    </VStack>
  );
}
