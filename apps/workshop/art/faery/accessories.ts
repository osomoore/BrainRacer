import { headDetails } from './headDetails';
import { EXTRA_ART_ANCHOR, LANTERN_BODY } from './fit';
import type { FaeryView } from './lineupParts';
import { paintedWornPart, type FaeryPaintPart, type WearableBounds } from './wornParts';

const HAT = [-112, -217, 224, 187] as const;
const LANTERN = [-9, 60, 88, 120] as const;
const EXTRA = [-155, 85, 145, 115] as const;
// Grown to fit the umbrella's new grip + size (see `wornExtras`'s `held('umbrella', ...)` below): the hand now
// grips higher up the straight shaft, and the whole umbrella is scaled up ~12%, both of which push the canopy
// further up and the hook a little further down than the old art. Canvas 2D silently clips anything drawn
// outside these bounds (there is no autosizing), so this must grow in step with that drawing.
const UMBRELLA = [-170, -150, 230, 320] as const;
const NAVY = '#1b1b3a';

export function wornHats(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  const hat = (name: string, subject: string, draw: FaeryPaintPart['spec']['draw']) =>
    paintedWornPart(view, `head.${name}`, HAT, subject, (g) => {
      g.translate(front ? 0 : -6, 0);
      draw(g);
    });
  return [
    hat('leafBonnet', 'isolated woodland bonnet sewn from overlapping sage green leaves, pale veins, rounded leafy brim and a small berry clasp, no head or face', (g) => {
      const { fill, line, oval } = headDetails(g);
      fill(front
        ? 'M -55 -63 Q -67 -108 -43 -127 Q -6 -150 32 -126 Q 56 -111 54 -69 L 43 -61 Q 20 -81 6 -104 Q -17 -73 -50 -60 Z'
        : 'M -58 -64 Q -71 -108 -42 -130 Q -11 -147 25 -128 Q 49 -110 48 -74 L 42 -65 Q 17 -76 4 -96 Q -19 -74 -57 -63 Z',
      '#729d59', true);
      fill('M -48 -73 Q -51 -108 -19 -126 Q 4 -135 18 -123 Q -8 -95 -48 -73 Z', '#8ab764');
      fill('M -49 -68 Q -18 -92 6 -111 Q 27 -86 51 -73 L 48 -62 Q 21 -70 6 -98 Q -21 -70 -53 -59 Z', '#608747', true);
      line('M -45 -81 Q -24 -111 -3 -123 M -34 -86 L -34 -105 M 34 -83 Q 30 -108 17 -119', '#cee09b', 3);
      oval(-34, -83, 7, 6, '#ce725f');
    }),
    hat('woolenCap', 'isolated soft knitted mauve winter beanie, pale ribbed fold and round pom pom, cozy thick knit, no head or face', (g) => {
      const { fill, line, oval } = headDetails(g);
      fill('M -57 -69 Q -61 -112 -41 -131 Q -19 -150 13 -138 Q 46 -126 52 -79 L 50 -65 Q 0 -76 -57 -62 Z', '#a36787', true);
      fill('M -10 -137 Q -25 -150 -15 -165 Q -8 -179 7 -173 Q 24 -171 25 -153 Q 24 -141 12 -134 Z', '#edcbd5', true);
      oval(6, -160, 8, 6, '#fff0ed');
      fill(front
        ? 'M -58 -82 Q 0 -94 52 -82 L 53 -66 Q 0 -78 -57 -64 Z'
        : 'M -58 -82 Q 4 -95 52 -77 L 48 -63 Q -2 -79 -57 -64 Z',
      '#d89eb0', true);
      line('M -44 -80 L -44 -68 M -27 -84 L -27 -72 M -9 -86 L -9 -75 M 9 -85 L 9 -74 M 27 -84 L 27 -71 M 43 -81 L 43 -69', '#edc1ce', 3);
    }),
    hat('pointyHat', 'isolated friendly pointed faery hat, plum felt with curled conical tip, wide soft brim, gold band and tiny star pin, no head or face', (g) => {
      const { fill, line } = headDetails(g);
      // The brim is drawn first and the cone second so the cone's base paints over the brim where they
      // overlap (not the other way around, 2026-12-17). That only works because the cone's base is a real
      // curve now, not a straight chord: a chord used to close the path from the right base point straight
      // back to the left one, which met the brim's own curved edge at a sharp kink no matter which shape was
      // on top (user-reported, 2026-12-17). The closing `Q` below follows the brim's own upward arc (compare
      // its `-14 -89`/`-14 -90` control points) so the two curves share a tangent and meet without a seam.
      fill(front
        ? 'M -69 -77 Q -14 -89 66 -77 Q 79 -66 59 -59 Q -4 -51 -66 -62 Q -77 -69 -69 -77 Z'
        : 'M -74 -75 Q -14 -90 71 -75 Q 79 -66 61 -59 Q 7 -53 -68 -61 Q -80 -66 -74 -75 Z',
      '#624572', true);
      fill('M -47 -78 Q -36 -123 -22 -158 Q -8 -194 28 -195 Q 15 -182 16 -161 Q 19 -128 44 -76 Q -2 -90 -47 -78 Z', '#745687', true);
      fill('M -45 -93 Q -4 -82 39 -91 L 46 -75 Q 0 -67 -48 -77 Z', '#dbaf65', true);
      fill('M 13 -97 L 17 -91 L 24 -89 L 18 -86 L 15 -79 L 11 -85 L 4 -88 L 10 -91 Z', '#ffe1a4', true);
      line('M -25 -121 Q -13 -157 8 -175 M -57 -69 Q -10 -62 53 -66', '#aa85b5', 3);
    }),
    hat('helmet', 'isolated practical fairy helmet, rounded brushed blue gray metal shell, reinforced bronze rivets and open face edge, no head or face', (g) => {
      const { fill, line, oval } = headDetails(g);
      fill(front
        ? 'M -55 -62 Q -67 -100 -45 -127 Q -23 -150 5 -142 Q 54 -137 58 -77 L 49 -65 Q 17 -81 0 -79 Q -19 -80 -48 -62 Z'
        : 'M -56 -59 Q -69 -103 -45 -127 Q -24 -147 10 -141 Q 50 -132 57 -77 L 47 -66 Q 20 -82 -7 -79 L -35 -61 Z',
      '#818ea6', true);
      fill('M -54 -83 Q 0 -106 54 -87 L 57 -75 Q 4 -92 -53 -70 Z', '#aeb8cb', true);
      line('M -42 -94 Q -34 -125 -8 -136 M 4 -135 Q 32 -128 44 -100', '#d0dbea', 3);
      for (const x of [-40, -15, 12, 38]) oval(x, -82 - (16 - Math.min(16, Math.abs(x))) * 0.4, 3, 3, '#c8a46b');
    }),
  ];
}

const LIGHTS = [
  { id: 'glowMoss', name: 'green moss in a round acorn lantern, soft green light', frame: '#805a3f', core: '#a2d473', glow: '#def0a1' },
  { id: 'moonBeam', name: 'a moon lantern with a silver crescent in its pale lilac glass', frame: '#6875a5', core: '#a0a9df', glow: '#f0ebff' },
  { id: 'starlight', name: 'a star lantern with gold trim and deep night blue glass', frame: '#a37c49', core: '#696caf', glow: '#ffe596' },
  { id: 'sunrise', name: 'a warm amber sunshine lantern with a golden radiant disc', frame: '#9d6948', core: '#e29d62', glow: '#ffe096' },
] as const;

export function wornLanterns(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  return LIGHTS.map(({ id, name, frame, core, glow }) =>
    paintedWornPart(view, `lantern.${id}`, LANTERN, `isolated miniature woodland fairy belt lantern, ${name}, single lantern, no hand or body`, (g) => {
      const { fill, line, oval } = headDetails(g);
      g.translate(LANTERN_BODY[view].x, LANTERN_BODY[view].y);
      line('M -11 -33 Q 1 -38 0 -16', NAVY, 6);
      line('M -11 -33 Q 1 -38 0 -16', frame, 3);
      fill('M -17 -12 Q -14 -20 -5 -22 L 8 -22 Q 16 -19 18 -12 L 17 15 Q 11 25 0 27 Q -12 25 -17 15 Z', frame, true);
      fill(front ? 'M -11 -10 L 11 -10 L 11 13 Q 3 21 0 21 Q -8 19 -11 13 Z'
        : 'M -11 -10 L 10 -12 L 13 12 Q 4 21 0 21 Q -10 18 -11 12 Z', core);
      line('M -17 -11 L 17 -11 M -16 15 Q 0 19 17 15', frame, 4);
      if (id === 'glowMoss') {
        oval(-5, 8, 5, 5, glow); oval(3, 4, 5, 7, glow); oval(6, 11, 4, 4, '#c1d88b');
      } else if (id === 'moonBeam') {
        fill('M 5 -7 Q -4 -3 -3 4 Q -1 11 7 10 Q -2 16 -7 9 Q -13 -1 5 -7 Z', glow);
      } else if (id === 'starlight') {
        fill('M 0 -8 L 3 0 L 9 3 L 3 6 L 0 14 L -3 6 L -9 3 L -3 0 Z', glow);
      } else {
        oval(0, 3, 6, 6, glow);
        line('M 0 -8 L 0 -5 M 0 11 L 0 14 M -10 3 L -7 3 M 7 3 L 10 3 M -7 -4 L -5 -2 M 5 8 L 7 10', glow, 2);
      }
    }));
}

export function wornExtras(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  const held = (name: string, subject: string, draw: FaeryPaintPart['spec']['draw'], bounds: WearableBounds = EXTRA) =>
    paintedWornPart(view, `extra.${name}`, bounds, subject, (g) => {
      g.translate(EXTRA_ART_ANCHOR[view].x, EXTRA_ART_ANCHOR[view].y);
      draw(g);
    });
  return [
    held('bell', 'isolated tiny warm brass fairy handbell, round flared shape and small clapper, simple wooden loop, no hand', (g) => {
      const { fill, line, oval } = headDetails(g);
      line('M 0 2 Q -10 6 -9 14 Q -7 21 0 17 Q 6 13 1 6', NAVY, 6);
      line('M 0 2 Q -10 6 -9 14 Q -7 21 0 17 Q 6 13 1 6', '#b98046', 3);
      fill('M -16 35 Q -9 29 -9 20 Q -6 14 0 14 Q 8 14 10 20 Q 10 29 17 35 Q 7 47 -16 35 Z', '#e7ae56', true);
      oval(0, 41, 4, 4, '#8f5639');
      line('M -7 23 Q -8 30 -11 34 M -13 35 Q 0 40 13 35', '#ffe5a2', 2.8);
    }),
    held('loveNote', 'isolated cream fairy envelope with rose pink heart wax seal, folded paper and no writing, no hand', (g) => {
      const { fill, line } = headDetails(g);
      g.rotate(front ? -0.16 : -0.25);
      fill('M -18 -2 L 17 -2 L 17 26 L -18 26 Z', '#f5dfbb', true);
      line('M -16 1 L 0 14 L 15 1 M -16 23 L -6 13 M 15 23 L 6 13', '#bc9271', 2);
      fill('M 0 18 Q -11 12 -6 8 Q -2 6 0 9 Q 3 5 7 9 Q 11 12 0 18 Z', '#cc687d', true);
    }),
    held('umbrella', 'isolated open woodland fairy umbrella, broad purple flower petal canopy, light lilac edges, thin curved shaft, no hand, no person', (g) => {
      const { fill, line } = headDetails(g);
      const shaft = front ? -15 : -18;
      g.save();
      // The hand grips the straight shaft near its foot, close to the crook, not partway up toward the
      // canopy: shift the whole umbrella up a little less than before so a point nearer the hook lands at
      // the hand anchor (local 0,0), then scale the whole thing up a little for a slightly longer and
      // larger umbrella (the hook ends up a bit further below the grip, which reads correctly: it dangles
      // free rather than being held).
      g.translate(15, 3);
      g.scale(1.12, 1.12);
      // Front: the crook curves OUTWARD, away from her body — mirrored (about the x = -13 shaft join) from
      // the side's curve, which already opens the right way in profile and is left unchanged.
      const hook = front
        ? 'M -28 6 Q -31 21 -23 21 Q -13 23 -13 7'
        : 'M 2 6 Q 5 21 -3 21 Q -13 23 -13 7';
      line(`${hook} L ${shaft} -180`, NAVY, 7);
      line(`${hook} L ${shaft} -180`, '#9b6f55', 3);
      fill(front
        ? 'M -103 -166 Q -81 -224 -14 -226 Q 52 -224 76 -166 Q 58 -175 39 -163 Q 13 -174 -13 -160 Q -40 -174 -65 -164 Q -84 -174 -103 -166 Z'
        : 'M -108 -167 Q -90 -224 -19 -228 Q 45 -225 68 -165 Q 51 -175 30 -163 Q 7 -174 -18 -161 Q -44 -174 -68 -164 Q -89 -174 -108 -167 Z',
      '#a675bd', true);
      line('M -65 -166 Q -55 -213 -15 -224 Q 28 -212 39 -164 M -14 -223 L -13 -164', '#dcbde8', 3);
      line('M -101 -169 Q -77 -173 -65 -166 Q -39 -174 -13 -164 Q 14 -174 39 -166 Q 59 -175 74 -169', '#dcbde8', 2.2);
      g.restore();
    }, UMBRELLA),
    held('pixieDust', 'isolated tiny faery pouch filled with shimmering gold pixie powder, lilac fabric drawstring with knot, no hand', (g) => {
      const { fill, line, oval } = headDetails(g);
      fill('M -9 5 L 10 5 L 8 16 Q 22 30 16 39 Q 4 50 -14 41 Q -23 34 -9 16 Z', '#9872b6', true);
      fill('M -9 4 Q 0 0 10 4 L 8 11 L -7 11 Z', '#e7c47d', true);
      line('M -8 13 Q 3 18 11 11 Q 22 7 19 14 Q 17 20 10 16 M 6 17 L 17 24', '#f3d599', 2.5);
      oval(-5, 29, 3, 3, '#e6c988');
      oval(4, 34, 2.3, 2.3, '#f9e7a5');
    }),
    held('basket', 'isolated miniature wicker picnic basket, soft tan woven strands, curved handle and folded mint cloth, no hand', (g) => {
      const { fill, line } = headDetails(g);
      line('M -17 21 Q -18 0 -1 1 Q 16 0 16 21', NAVY, 7);
      line('M -17 21 Q -18 0 -1 1 Q 16 0 16 21', '#c08750', 3.5);
      fill('M -24 19 Q 0 12 24 19 L 19 38 Q 0 49 -19 38 Z', '#bf8850', true);
      fill('M -17 19 Q 1 14 18 19 L 12 33 L 4 31 L -2 33 Z', '#9abb9d', true);
      line('M -20 26 L -5 28 M -19 33 Q 0 41 20 33 M -11 30 L -9 40 M 1 33 L 1 42 M 11 31 L 10 39', '#e7b978', 2.8);
    }),
  ];
}
