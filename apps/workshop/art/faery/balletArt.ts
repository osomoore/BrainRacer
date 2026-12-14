import { ell, fl, line, ol, spec } from '../../run/common/draw';
import type { FaeryProfilePose } from './lineupParts';

const slipper = (side: 'far' | 'near', pink: string, highlight: string) =>
  spec('faery:lateArt:ballet-' + side, 62, 40, (g) => {
    ol(g, pink, (c) => {
      c.moveTo(11, 20);
      c.quadraticCurveTo(11, 14, 17, 14);
      c.quadraticCurveTo(27, 18, 37, 12);
      c.quadraticCurveTo(41, 18, 50, 20);
      c.quadraticCurveTo(57, 21, 58, 28);
      c.quadraticCurveTo(58, 35, 40, 35);
      c.lineTo(14, 35);
      c.quadraticCurveTo(7, 33, 11, 20);
      c.closePath();
    }, 3.4);
    line(g, 13, 30, 46, 31, 2.1, highlight);
    line(g, 16, 19, 37, 16, 2, highlight);
    fl(g, '#f7bfd0', ell(42, 20, 5, 2.8, -0.3));
  }, 32, 31);

export const balletArt = {
  far: slipper('far', '#b77192', '#e7adc3'),
  near: slipper('near', '#d88da8', '#ffe2e5'),
} as const;

type FootFit = readonly [x: number, y: number, scale: number, angle: number];

/** An art check on the three existing barefoot profile poses, back shoe first. */
export const BALLET_FIT: Record<FaeryProfilePose, readonly [FootFit, FootFit]> = {
  stand: [[-11, 255, 0.76, -1], [7, 258, 0.92, 0]],
  step: [[-62, 258, 0.66, -1], [57, 259, 0.86, 0]],
  hover: [[-58, 225, 0.62, 99], [3, 234, 0.7, 108]],
};
