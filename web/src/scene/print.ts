/** Things drawn the way a woodblock is cut: a flat colour, then a black keyline. */
export const INK = {
  key: '#23262e',
  paper: '#efe5cd',
  sheet: '#fbf6e9',
  prussian: '#1d3f66',
  water: '#8fb0b4',
  ochre: '#d6a645',
  moss: '#8a9668',
  earth: '#d9c496',
  ridge: '#b9c3b1',
  vermilion: '#bf3b26',
  bark: '#4a4034',
};
export type Pen = CanvasRenderingContext2D;

/** The same numbers on every visit, so the landscape never changes shape. */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One sheet of paper. `curl` bends it, `skew` tips it away from the viewer. */
export function sheet(
  pen: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  curl: number,
  fill: string,
  line = 1,
) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.beginPath();
  pen.moveTo(-w / 2, -h / 2);
  pen.quadraticCurveTo(0, -h / 2 - curl, w / 2, -h / 2);
  pen.lineTo(w / 2, h / 2);
  pen.quadraticCurveTo(0, h / 2 - curl, -w / 2, h / 2);
  pen.closePath();
  pen.fillStyle = fill;
  pen.fill();
  pen.strokeStyle = INK.key;
  pen.lineWidth = line;
  pen.stroke();
  if (w > 20 && h > 12) {
    pen.lineWidth = 0.7;
    pen.globalAlpha *= 0.55;
    pen.beginPath();
    for (const row of [-0.22, 0.02, 0.26]) {
      pen.moveTo(-w * 0.34, h * row - curl * 0.4);
      pen.quadraticCurveTo(
        0,
        h * row - curl * 0.85,
        w * (row > 0.2 ? 0.08 : 0.34),
        h * row - curl * 0.4,
      );
    }
    pen.stroke();
  }
  pen.restore();
}

interface Limb {
  from: number;
  turn: number;
  long: number;
  wide: number;
  give: number;
}
export interface Tree {
  limbs: Limb[];
  leaves: { at: number; dx: number; dy: number; size: number }[];
}

/** A tree grown once from a seed. `depth` sets how finely it branches. */
export function grow(seed: number, height: number, depth: number, crown = 5): Tree {
  const roll = dice(seed);
  const limbs: Limb[] = [];
  const leaves: Tree['leaves'] = [];
  const branch = (from: number, turn: number, long: number, wide: number, left: number) => {
    let last = from;
    const joints = left === depth && depth > 1 ? 14 : left === depth ? 7 : 3;
    for (let i = 0; i < joints; i++) {
      limbs.push({
        from: last,
        turn: i ? (roll() - 0.5) * (joints > 7 ? 0.15 : 0.3) : turn,
        long: long / joints,
        wide: wide * (1.25 - (i / joints) * 0.85 + (joints > 7 ? 0.7 * Math.exp(-i) : 0)),
        give: 0.05 + (depth - left) * 0.055,
      });
      last = limbs.length - 1;
      if (left > 0 && (left < depth || i > (joints > 7 ? 4 : 2)))
        branch(
          last,
          (roll() > 0.5 ? 1 : -1) * (0.45 + roll() * 0.5),
          long * (0.42 + roll() * 0.2),
          wide * 0.5,
          left - 1,
        );
      if (left === 0)
        for (let k = 0; k < crown; k++)
          leaves.push({
            at: last,
            dx: (roll() - 0.5) * long * 1.1,
            dy: (roll() - 0.5) * long * 0.8,
            size: 0.7 + roll() * 0.6,
          });
    }
  };
  branch(-1, 0, height, height * 0.036, depth);
  return { limbs, leaves };
}

/** Bend the tree to the wind and return where each limb ends. */
export function bend(tree: Tree, share: number, time: number) {
  const ends: { x: number; y: number; a: number }[] = [];
  const push = Math.min(1.3, share);
  tree.limbs.forEach((limb, i) => {
    const from = limb.from < 0 ? { x: 0, y: 0, a: -Math.PI / 2 } : ends[limb.from];
    let a = from.a + limb.turn;
    const shiver = Math.sin(time * (2.2 + push * 3) + i * 0.7) * 0.025 * push;
    a += (0.12 - a) * Math.min(0.6, limb.give * push * 1.25) + shiver; // turn towards downwind, a little below level
    ends.push({ x: from.x + Math.cos(a) * limb.long, y: from.y + Math.sin(a) * limb.long, a });
  });
  return ends;
}

export function drawTree(
  pen: Pen,
  tree: Tree,
  x: number,
  y: number,
  share: number,
  time: number,
  bark: string,
  leaf: string,
  leafSize = 5,
) {
  const ends = bend(tree, share, time);
  pen.save();
  pen.translate(x, y);
  pen.lineCap = 'round';
  for (const [colour, extra] of [
    [INK.key, 1.6],
    [bark, 0],
  ] as const) {
    pen.strokeStyle = colour;
    tree.limbs.forEach((limb, i) => {
      const a = limb.from < 0 ? { x: 0, y: 0 } : ends[limb.from];
      pen.lineWidth = Math.max(0.8, limb.wide + extra);
      pen.beginPath();
      pen.moveTo(a.x, a.y);
      pen.lineTo(ends[i].x, ends[i].y);
      pen.stroke();
    });
  }
  if (leaf) {
    pen.beginPath();
    for (const l of tree.leaves) {
      const e = ends[l.at];
      const drag = share * 9;
      const px = e.x + l.dx + drag;
      const py = e.y + l.dy;
      const s = l.size * leafSize;
      pen.moveTo(px + s, py);
      pen.ellipse(px, py, s, s * 0.42, share * 0.25 + l.dy * 0.02, 0, Math.PI * 2);
    }
    pen.fillStyle = leaf;
    pen.fill();
    pen.strokeStyle = INK.key;
    pen.lineWidth = 0.5;
    pen.stroke();
  }
  pen.restore();
}

/** Tufts of reed along a line, the first thing the wind reaches. */
export function reeds(
  pen: Pen,
  tufts: { x: number; y: number; tall: number }[],
  from: number,
  to: number,
  share: number,
  time: number,
) {
  pen.beginPath();
  for (const t of tufts) {
    if (t.x < from - 80 || t.x > to + 40) continue;
    for (let k = -3; k <= 3; k++) {
      const gust = share * (0.85 + 0.15 * Math.sin(time * 3.1 - t.x * 0.012 + k));
      const lean = k * 0.1 + Math.min(1.25, gust * 1.15);
      const tall = t.tall * (1 - Math.abs(k) * 0.09);
      const x = t.x + k * 3;
      pen.moveTo(x, t.y);
      pen.quadraticCurveTo(
        x + Math.sin(lean) * tall * 0.25,
        t.y - tall * 0.62,
        x + Math.sin(lean) * tall,
        t.y - Math.cos(lean) * tall,
      );
    }
  }
  pen.strokeStyle = INK.key;
  pen.lineWidth = 1.1;
  pen.stroke();
}

export const ease = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;

/** Where a sheet is on its way to its landing place, `age` seconds after its row was first seen. */
export function flight(x: number, y: number, age: number, wait: number, reach: number) {
  const p = ease((age - wait) / 1.5);
  return {
    p,
    x: x - (1 - p) * reach,
    y: y - Math.sin(Math.PI * p) * 46 - (1 - p) * 90,
    angle: (1 - p) * (4 + wait * 3) + Math.sin(p * 9) * 0.5 * (1 - p),
  };
}
