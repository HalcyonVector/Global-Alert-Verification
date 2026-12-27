import { useEffect, useRef } from 'react';
import type { Pen } from './print';

export interface Box {
  w: number;
  h: number;
}
/** Draws one chart inside its box. `age` is seconds since a reader first saw it. */
export type Painter = (pen: Pen, box: Box, age: number, share: number, time: number) => void;
export interface Spot {
  node: HTMLElement;
  paint: Painter;
  left: number;
  top: number;
  w: number;
  h: number;
  seen: number | null;
}

export const spots = new Set<Spot>();

/** Reserve a box in the page that the landscape canvas draws into. */
export function useSpot(paint: Painter) {
  const ref = useRef<HTMLDivElement>(null);
  const spot = useRef<Spot | null>(null);
  if (spot.current) spot.current.paint = paint;
  useEffect(() => {
    const mine: Spot = { node: ref.current!, paint, left: 0, top: 0, w: 0, h: 0, seen: null };
    spot.current = mine;
    spots.add(mine);
    window.dispatchEvent(new Event('measure'));
    return () => void spots.delete(mine);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- later paint functions reach the spot through spot.current
  }, []);
  return ref;
}
