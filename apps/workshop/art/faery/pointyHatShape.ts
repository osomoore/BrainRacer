import { POINTY_HAT } from './config';
import type { FaeryView } from './lineupParts';

type Point = readonly [x: number, y: number];
type Curve = readonly [start: Point, control: Point, end: Point];

function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function pointAt([a, b, c]: Curve, t: number): Point {
  return mix(mix(a, b, t), mix(b, c, t), t);
}

function segment(curve: Curve, from: number, to: number): Curve {
  const start = pointAt(curve, from);
  const [a, b, c] = curve;
  const first = mix(a, b, from);
  const second = mix(b, c, from);
  const control: Point = [
    start[0] + (second[0] - first[0]) * (to - from),
    start[1] + (second[1] - first[1]) * (to - from),
  ];
  return [start, control, pointAt(curve, to)];
}

export function pointyHatCrownAt(view: FaeryView, t: number): Point {
  return pointAt(POINTY_HAT.crown[view], t);
}

const xy = (point: Point): string => point.join(' ');
const quad = ([, control, end]: Curve): string => `Q ${xy(control)} ${xy(end)}`;

export function pointyHatPaths(view: FaeryView) {
  const crown = POINTY_HAT.crown[view];
  const [back, near] = POINTY_HAT.coneContact;
  const base = segment(crown, near, back);
  const left: Curve = [base[2], [-36, -123], [-22, -158]];
  const right: Curve = [[16, -161], [19, -128], base[0]];
  const tip = 'Q -8 -194 28 -195 Q 15 -182 16 -161';
  const coneTop = `${quad(left)} ${tip} ${quad(right)}`;
  const rim = view === 'front'
    ? 'Q 79 -66 59 -59 Q -4 -51 -66 -62 Q -77 -69 -69 -77'
    : 'Q 79 -66 61 -59 Q 7 -53 -68 -61 Q -80 -66 -74 -75';
  const [leftBandT, rightBandT] = POINTY_HAT.bandContact;
  const leftBand = segment(left, 0, leftBandT);
  const rightBand = segment(right, rightBandT, 1);
  const bandTop: Curve = [leftBand[2], [base[1][0], base[1][1] - POINTY_HAT.bandRise], rightBand[0]];
  // Trace the outer edges once. The base is an exact section of the brim arc.
  return {
    brim: `M ${xy(crown[0])} ${quad(crown)} ${rim} Z`,
    cone: `M ${xy(base[2])} ${coneTop} ${quad(base)} Z`,
    band: `M ${xy(base[2])} ${quad(leftBand)} ${quad(bandTop)} ${quad(rightBand)} ${quad(base)} Z`,
    outline: `M ${xy(crown[0])} ${quad(segment(crown, 0, back))} ${coneTop} ${quad(segment(crown, near, 1))} ${rim} Z`,
    base,
  };
}
