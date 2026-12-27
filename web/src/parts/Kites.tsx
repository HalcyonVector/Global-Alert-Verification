import { Heading } from '@astryxdesign/core/Heading';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { count, percent } from '../data';
import type { Contender, Data } from '../data';
import { INK, ease } from '../scene/print';
import { useSpot } from '../scene/spots';

const NAMES: Record<Contender, string> = {
  past_rate: 'Past rate',
  logistic: 'Logistic',
  trees: 'Trees',
};

/** Ten groups of warnings, each a kite: pegged at the chance the model gave, flying as high as it came true. */
export function Kites({ data }: { data: Data }) {
  const { model } = data;
  const points = model.calibration.logistic;
  const gain = 1 - model.test.logistic.brier / model.test.past_rate.brier;
  const spot = useSpot((pen, { w, h }, age, share, time) => {
    const x = (v: number) => 44 + v * (w - 74);
    const y = (v: number) => h - 34 - v * (h - 74);
    pen.font = '15px "Alegreya Variable", Georgia, serif';
    pen.textBaseline = 'middle';
    pen.lineWidth = 0.7;
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      pen.strokeStyle = 'rgba(35,38,46,0.28)';
      pen.beginPath();
      pen.moveTo(x(0), y(v));
      pen.lineTo(x(1), y(v));
      pen.stroke();
      pen.fillStyle = INK.key;
      pen.textAlign = 'right';
      pen.fillText(`${v * 100}%`, x(0) - 6, y(v));
      pen.textAlign = 'center';
      pen.fillText(`${v * 100}%`, x(v), h - 14);
    }
    pen.strokeStyle = INK.key;
    pen.setLineDash([2, 6]);
    pen.lineWidth = 1.4;
    pen.beginPath();
    pen.moveTo(x(0), y(0));
    pen.lineTo(x(1), y(1));
    pen.stroke();
    pen.setLineDash([]);
    points.forEach((p, i) => {
      const up = ease((age - 0.3 - i * 0.16) / 1.6);
      if (up <= 0) return;
      const px = x(p.said);
      const py = y(p.seen * up);
      const s = Math.min(15, w * 0.03);
      const tilt = 0.25 + Math.sin(time * 1.7 + i * 1.3) * 0.12 * share;
      pen.lineWidth = 0.9;
      pen.strokeStyle = INK.key;
      pen.beginPath();
      pen.moveTo(px, y(0));
      pen.quadraticCurveTo(px + 5 + share * 12, (py + y(0)) / 2, px, py);
      pen.stroke();
      pen.save();
      pen.translate(px, py);
      pen.rotate(tilt);
      pen.beginPath(); // the tail
      pen.moveTo(0, s * 1.2);
      pen.bezierCurveTo(
        10 + share * 10,
        s * 1.8,
        -4 + Math.sin(time * 3 + i) * 7 * share,
        s * 2.5,
        12 + share * 12,
        s * 3,
      );
      pen.stroke();
      pen.beginPath();
      pen.moveTo(0, -s);
      pen.lineTo(s * 0.8, 0);
      pen.lineTo(0, s * 1.2);
      pen.lineTo(-s * 0.8, 0);
      pen.closePath();
      pen.fillStyle = INK.prussian;
      pen.fill();
      pen.lineWidth = 1.2;
      pen.stroke();
      pen.beginPath();
      pen.moveTo(0, -s);
      pen.lineTo(0, s * 1.2);
      pen.moveTo(-s * 0.8, 0);
      pen.lineTo(s * 0.8, 0);
      pen.lineWidth = 0.7;
      pen.stroke();
      pen.restore();
    });
  });
  const rows = (['past_rate', 'logistic', 'trees'] as const).map((id) => ({
    id,
    name: NAMES[id],
    brier: model.test[id].brier.toFixed(3),
    auroc: model.test[id].auroc?.toFixed(2) ?? '',
    canada: model.canada[id].brier.toFixed(3),
  }));
  return (
    <VStack as="section" className="scene" id="foresight" data-hills="0.02">
      <VStack className="words">
        <Heading level={2} className="plate">
          How far it will fly can be guessed, partly
        </Heading>
        <Text as="p" display="block" className="say">
          A logistic regression that knew only what was known when each warning went out cut the
          error by {percent(gain)} against quoting the past rate, on {count(model.rows.test)} checks
          from January 2025 to April 2026.
        </Text>
        <Text as="p" display="block" size="sm">
          It leaned most on how earlier warnings at the airport turned out, then on how unusual the
          named gust was for that place.
        </Text>
        <Table
          data={rows}
          idKey="id"
          density="compact"
          columns={[
            { key: 'name', header: 'Method' },
            { key: 'brier', header: 'Error', align: 'end' },
            { key: 'auroc', header: 'Ranking', align: 'end' },
            { key: 'canada', header: 'Canada', align: 'end' },
          ]}
        />
        <Text as="p" display="block" size="sm" color="secondary">
          Error is the Brier score, lower is better. Ranking is the AUROC, where 0.5 is a coin toss.
          Canada shows the error in a country the model never trained on.
        </Text>
      </VStack>
      <VStack className="wide">
        <VStack
          ref={spot}
          className="spot kites"
          role="img"
          aria-label={`How often the model was right. ${points.map((p) => `It said ${percent(p.said)}, it happened ${percent(p.seen)}`).join('; ')}`}
        />
        <Text as="p" display="block" size="sm" className="kite-note">
          Each kite is about 159 warnings. It is pegged at the chance the model gave of coming
          close, and flies as high as that came true. On the dotted line the two agree. Most fly
          above it, so the model was a little too doubtful.
        </Text>
      </VStack>
    </VStack>
  );
}
