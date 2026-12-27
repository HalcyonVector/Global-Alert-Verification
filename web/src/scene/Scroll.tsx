import { useEffect, useRef, useState } from 'react';
import type { FocusEvent, ReactNode } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { calmMotion } from '../data';
import { INK, dice, drawTree, grow, reeds, sheet } from './print';
import type { Pen } from './print';
import { spots } from './spots';
import { advance, air } from './wind';

const SHORE = 60; // the strip of water at the foot of the picture, which holds the navigation

interface Land {
  far: Path2D;
  near: Path2D;
  ground: Path2D;
  line: number[];
  step: number;
  tufts: { x: number; y: number; tall: number }[];
}

/** Hills are high where a scene has room for them and lie low behind the charts. */
function shapeLand(
  width: number,
  height: number,
  scenes: { middle: number; hills: number }[],
): Land {
  const roll = dice(7);
  const step = 14;
  const steps = Math.ceil(width / step) + 60;
  const tall = (x: number) => {
    let last = scenes[0];
    for (const next of scenes) {
      if (next.middle >= x) {
        const p = next.middle === last.middle ? 1 : (x - last.middle) / (next.middle - last.middle);
        return last.hills + (next.hills - last.hills) * (p * p * (3 - 2 * p));
      }
      last = next;
    }
    return last.hills;
  };
  const peaks = Array.from({ length: 5 }, (_, i) => ({
    f: 0.0013 * 2.1 ** i * (0.85 + roll() * 0.3),
    p: roll() * 7,
    a: 0.46 ** i,
  }));
  const ridge = (x: number) =>
    peaks.reduce((s, w) => s + Math.abs(((x * w.f + w.p) % 1) * 2 - 1) * w.a, 0) / 1.85;
  const waves = Array.from({ length: 7 }, (_, i) => ({
    f: (0.0011 + i * 0.0016) * (0.8 + roll() * 0.5),
    p: roll() * 7,
    a: 1 / (1 + i * 0.75),
  }));
  const noise = (x: number, shift: number) =>
    waves.reduce((s, w) => s + Math.sin(x * w.f + w.p + shift) * w.a, 0) / 2.6;
  const base = height - SHORE;
  const path = (f: (x: number) => number) => {
    const p = new Path2D();
    p.moveTo(-200, height);
    for (let i = -14; i < steps; i++) p.lineTo(i * step, f(i * step));
    p.lineTo(steps * step, height);
    p.closePath();
    return p;
  };
  const ground = (x: number) => base - height * 0.045 - noise(x * 1.7, 4) * height * 0.014;
  const line = Array.from({ length: steps }, (_, i) => ground(i * step));
  const tufts = [];
  for (let x = 20; x < width; x += 26 + roll() * 90)
    tufts.push({ x, y: ground(x) + 6 + roll() * 22, tall: 22 + roll() * 34 });
  return {
    far: path((x) => base - height * (0.09 + tall(x) * (0.02 + 0.5 * ridge(x) ** 1.3))),
    near: path(
      (x) =>
        base - height * (0.065 + tall(x) * (0.06 + 0.075 * Math.max(-0.6, noise(x * 1.35, 2)))),
    ),
    ground: path(ground),
    line,
    step,
    tufts,
  };
}

const loose = (() => {
  const roll = dice(31);
  return Array.from({ length: 46 }, (_, i) => ({
    x: roll(),
    y: roll(),
    size: 0.55 + roll() * 0.9,
    spin: roll() * 7,
    first: i > 13,
    tint: roll(),
  }));
})();
const TREES = [
  { at: 0.52, seed: 12, height: 0.6 },
  { at: 0.72, seed: 5, height: 0.46 },
].map((t) => ({ ...t, tree: grow(t.seed, 1000, 3, 4) }));

function grain() {
  const tile = document.createElement('canvas');
  tile.width = 420;
  tile.height = 260;
  const pen = tile.getContext('2d')!;
  const roll = dice(3);
  pen.strokeStyle = INK.bark;
  for (let y = 0; y < 260; y += 3) {
    pen.globalAlpha = 0.025 + roll() * 0.05;
    pen.lineWidth = 0.6 + roll();
    pen.beginPath();
    pen.moveTo(0, y);
    pen.bezierCurveTo(140, y + (roll() - 0.5) * 5, 280, y + (roll() - 0.5) * 5, 420, y);
    pen.stroke();
  }
  return tile;
}

export interface Stop {
  id: string;
  label: string;
}

/** One landscape, unrolled sideways as the reader scrolls. Everything that moves is moved by the same wind. */
export function Scroll({
  stops,
  children,
  after,
}: {
  stops: Stop[];
  children: ReactNode;
  after: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const stopsBar = useRef<HTMLDivElement>(null);
  const [blowing, setBlowing] = useState(() => !calmMotion());
  const [here, setHere] = useState(stops[0].id);

  const goTo = (id: string, smooth = true) => {
    const scene = document.getElementById(id);
    if (!scene || !track.current) return;
    window.scrollTo({
      top: track.current.offsetTop + scene.offsetLeft,
      behavior: smooth && !calmMotion() ? 'smooth' : 'instant',
    });
  };

  useEffect(() => {
    air.blowing = blowing;
  }, [blowing]);

  useEffect(() => {
    const link = stopsBar.current?.querySelector<HTMLElement>('[aria-current]');
    if (link)
      stopsBar.current!.scrollTo({
        left: link.offsetLeft - 20,
        behavior: calmMotion() ? 'instant' : 'smooth',
      });
  }, [here]);

  useEffect(() => {
    const node = canvas.current!;
    const pen = node.getContext('2d')!;
    const world = layer.current!;
    const calm = calmMotion();
    const wood = pen.createPattern(grain(), 'repeat')!;
    let width = 0;
    let height = 0;
    let land: Land;
    let scenes: { id: string; left: number; middle: number; hills: number }[] = [];
    let current = '';
    let frame = 0;
    let before = performance.now();
    let clock = 0;

    const measure = () => {
      width = node.clientWidth;
      height = node.clientHeight;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      node.width = Math.round(width * sharp);
      node.height = Math.round(height * sharp);
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      const long = world.scrollWidth;
      track.current!.style.height = `${long - width + height}px`;
      scenes = [...world.querySelectorAll<HTMLElement>('.scene')].map((s) => ({
        id: s.id,
        left: s.offsetLeft,
        middle: s.offsetLeft + s.offsetWidth / 2,
        hills: Number(s.dataset.hills ?? 0.2),
      }));
      land = shapeLand(long, height, scenes);
      const origin = world.getBoundingClientRect();
      for (const spot of spots) {
        const box = spot.node.getBoundingClientRect();
        Object.assign(spot, {
          left: box.left - origin.left,
          top: box.top - origin.top,
          w: box.width,
          h: box.height,
        });
      }
    };

    const hill = (p: Pen, path: Path2D, x: number, colour: string | CanvasGradient) => {
      p.save();
      p.translate(-x, 0);
      p.fillStyle = colour;
      p.fill(path);
      p.strokeStyle = INK.key;
      p.lineWidth = 1.2;
      p.stroke(path);
      p.restore();
    };

    const backdrop = (p: Pen, x: number) => {
      p.fillStyle = INK.paper;
      p.fillRect(0, 0, width, height);
      const top = p.createLinearGradient(0, 0, 0, height * 0.17); // the graded blue band printers wiped by hand
      top.addColorStop(0, 'rgba(29,63,102,0.92)');
      top.addColorStop(0.3, 'rgba(48,88,122,0.6)');
      top.addColorStop(1, 'rgba(143,176,180,0)');
      p.fillStyle = top;
      p.fillRect(0, 0, width, height * 0.17);
      const low = p.createLinearGradient(0, height * 0.55, 0, height * 0.86);
      low.addColorStop(0, 'rgba(214,166,69,0)');
      low.addColorStop(1, 'rgba(214,150,80,0.34)');
      p.fillStyle = low;
      p.fillRect(0, height * 0.55, width, height * 0.4);
      const peak = p.createLinearGradient(0, height * 0.3, 0, height * 0.8); // blue at the summits, wiped to paper below
      peak.addColorStop(0, '#5d8297');
      peak.addColorStop(0.55, '#b3c2b8');
      peak.addColorStop(1, '#dcd8bd');
      hill(p, land.far, x, peak);
      hill(p, land.near, x, INK.moss);
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const real = Math.max(0, (now - before) / 1000);
      const gap = Math.min(0.06, real); // the wind never jumps
      before = now;
      const from = track.current!.offsetTop;
      const end = track.current!.offsetHeight - height;
      const x = Math.min(end, Math.max(0, window.scrollY - from));
      if (window.scrollY > from + end + height) return;
      clock += Math.min(1, real); // arrivals keep real time, however slow the screen
      advance(gap);
      const { share, time } = air;
      world.style.transform = `translate3d(${-x}px,0,0)`;
      marker.current!.style.transform = `scaleX(${end ? x / end : 0})`;

      backdrop(pen, x);
      const ground = (at: number) =>
        land.line[Math.max(0, Math.min(land.line.length - 1, Math.round(at / land.step)))];
      const phone = width < 700;
      TREES.forEach((t, i) => {
        const at = width * (phone ? 0.2 + i * 0.3 : t.at);
        if (at - x < -width * 0.7) return;
        pen.save();
        pen.translate(at - x, ground(at) + 16);
        const size = (height * t.height * (phone ? 0.72 : 1)) / 1000;
        pen.scale(size, size);
        drawTree(pen, t.tree, 0, 0, share, time + i, INK.bark, i ? INK.prussian : INK.moss, 15);
        pen.restore();
      });
      hill(pen, land.ground, x, INK.earth);
      pen.fillStyle = INK.prussian;
      pen.fillRect(0, height - SHORE, width, SHORE);
      pen.save();
      pen.translate(-x, 0);
      reeds(pen, land.tufts, x, x + width, share, time);
      pen.restore();

      for (const spot of spots) {
        const left = spot.left - x;
        if (left > width + 40 || left + spot.w < -40) continue;
        if (spot.seen === null && left < width * 0.72 && left + spot.w > width * 0.2)
          spot.seen = clock;
        pen.save();
        pen.translate(left, spot.top);
        spot.paint(pen, spot, calm ? 1e6 : spot.seen === null ? 0 : clock - spot.seen, share, time);
        pen.restore();
      }

      // Loose sheets. Many cross the opening, and a few follow the reader high in the sky, clear of the text.
      const near = Math.max(0, 1 - x / (width * 0.8));
      for (const s of loose) {
        if (s.first && near <= 0) continue;
        if (air.blowing) {
          s.x += gap * share * share * (0.16 + s.size * 0.2) * Math.min(1, 1100 / width);
          s.spin += gap * share * (1.2 + s.size);
          if (s.x > 1.1) {
            s.x = -0.1;
            s.y = Math.random();
          }
        }
        const drop = (1 - Math.min(1, share)) * 0.1;
        const y = s.first
          ? height * (0.1 + s.y * 0.6 + drop) + Math.sin(s.spin * 1.3) * 16
          : height * (0.025 + s.y * 0.05) + Math.sin(s.spin * 1.3) * 5;
        pen.globalAlpha = s.first ? near : 1;
        const turn = Math.cos(s.spin);
        sheet(
          pen,
          s.x * width,
          y,
          34 * s.size * (0.45 + 0.55 * Math.abs(turn)),
          24 * s.size * (s.first ? 1 : 0.7),
          Math.sin(s.spin) * 0.8,
          9 * s.size * turn,
          s.tint > 0.86 ? INK.ochre : INK.sheet,
          1,
        );
        pen.globalAlpha = 1;
      }
      pen.fillStyle = wood;
      pen.fillRect(0, 0, width, height - SHORE);

      const at = [...scenes].reverse().find((s) => s.left <= x + width * 0.4);
      if (at && at.id !== current) {
        current = at.id;
        setHere(at.id);
      }
    };

    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(world);
    watcher.observe(node);
    window.addEventListener('measure', measure);
    void document.fonts.ready.then(measure);
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        event.preventDefault();
        window.scrollBy({ top: event.deltaX, behavior: 'instant' });
      }
    };
    // A sideways swipe or the arrow keys unroll the picture too, not only the vertical scroll.
    let finger = { x: 0, y: 0, sideways: false };
    const touch = (event: TouchEvent) => {
      const { clientX, clientY } = event.touches[0];
      finger = { x: clientX, y: clientY, sideways: false };
    };
    const swipe = (event: TouchEvent) => {
      const { clientX, clientY } = event.touches[0];
      const dx = finger.x - clientX;
      if (!finger.sideways && Math.abs(dx) < Math.abs(finger.y - clientY) + 4) return;
      event.preventDefault();
      window.scrollBy({ top: dx, behavior: 'instant' });
      finger = { x: clientX, y: clientY, sideways: true };
    };
    const keys = (event: KeyboardEvent) => {
      if (
        event.target !== document.body ||
        (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')
      )
        return;
      event.preventDefault();
      window.scrollBy({
        top: event.key === 'ArrowRight' ? 160 : -160,
        behavior: calm ? 'instant' : 'smooth',
      });
    };
    node.parentElement!.addEventListener('wheel', wheel, { passive: false });
    world.addEventListener('touchstart', touch, { passive: true });
    world.addEventListener('touchmove', swipe, { passive: false });
    window.addEventListener('keydown', keys);
    const jump = () => goTo(window.location.hash.slice(1), false);
    window.addEventListener('hashchange', jump);
    if (window.location.hash) goTo(window.location.hash.slice(1), false);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      window.removeEventListener('measure', measure);
      node.parentElement?.removeEventListener('wheel', wheel);
      world.removeEventListener('touchstart', touch);
      world.removeEventListener('touchmove', swipe);
      window.removeEventListener('keydown', keys);
      window.removeEventListener('hashchange', jump);
    };
  }, []);

  // Keyboard focus can land on a control that is still rolled up, so unroll to it.
  const follow = (event: FocusEvent) => {
    const box = event.target.getBoundingClientRect();
    if (box.left < 0 || box.right > window.innerWidth)
      window.scrollBy({ top: box.left - window.innerWidth * 0.3, behavior: 'instant' });
  };

  return (
    <>
      <VStack ref={track} className="track">
        <VStack className="stage">
          <canvas ref={canvas} className="land" aria-hidden="true" />
          <VStack ref={layer} as="main" id="main" className="roll" onFocus={follow}>
            {children}
          </VStack>
          <VStack className="shore">
            <VStack as="nav" ref={stopsBar} className="stops" aria-label="Along the scroll">
              {stops.map((s) => (
                <Link
                  key={s.id}
                  href={`#${s.id}`}
                  type="inherit"
                  color="inherit"
                  aria-current={here === s.id ? 'location' : undefined}
                  onClick={(e: React.MouseEvent) => {
                    e.preventDefault();
                    window.history.replaceState(null, '', `#${s.id}`);
                    goTo(s.id);
                  }}
                >
                  {s.label}
                </Link>
              ))}
            </VStack>
            {here === stops[0].id && (
              <Text size="sm" className="hint">
                Scroll or swipe to unroll
              </Text>
            )}
            <Button
              label={blowing ? 'Pause the wind' : 'Let the wind blow'}
              variant="ghost"
              size="sm"
              onClick={() => setBlowing(!blowing)}
            />
            <VStack ref={marker} className="unrolled" aria-hidden="true" />
          </VStack>
        </VStack>
      </VStack>
      {after}
    </>
  );
}
