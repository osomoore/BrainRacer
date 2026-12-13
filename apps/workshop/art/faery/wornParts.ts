import type { PartSpec } from '../bake';
import { headDetails } from './headDetails';
import type { FaeryView } from './lineupParts';

export interface FaeryPaintPart {
  id: string;
  spec: PartSpec;
  subject: string;
  paintSize: number;
}

export type WearableBounds = readonly [left: number, top: number, width: number, height: number];

export function wornPart(view: FaeryView, id: string, [left, top, w, h]: WearableBounds, draw: PartSpec['draw']): PartSpec {
  return { key: `ws:faery:worn:${id}:${view}`, w, h, ox: -left, oy: -top, draw };
}

export function paintedWornPart(view: FaeryView, id: string, bounds: WearableBounds, subject: string, draw: PartSpec['draw']): FaeryPaintPart {
  return { id, spec: wornPart(view, id, bounds, draw), subject, paintSize: 640 };
}

const DRESS: WearableBounds = [-112, -20, 224, 246];
const WINGS: WearableBounds = [-184, -64, 368, 226];
const FEET: WearableBounds = [-87, 187, 178, 89];

export function wornClothes(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  return [
    paintedWornPart(view, 'clothes.barkArmor', DRESS,
      'elf fairy armor made of layered brown tree bark plates, olive green fabric and acorn clasp, isolated garment, no body or face', (g) => {
        const { fill, line, oval } = headDetails(g);
        const brown = '#986435', dark = '#623f30', bark = '#bb8650', moss = '#59734a';
        if (front) {
          fill('M -34 7 L -19 -1 Q 0 12 19 -1 L 34 7 L 26 44 L 21 61 Q 41 97 47 136 L 25 147 L 2 137 L -25 147 L -47 136 Q -42 100 -21 61 L -26 44 Z', brown, true);
          fill('M -37 9 Q -52 13 -50 33 L -28 37 L -21 13 Z M 37 9 Q 52 13 50 33 L 28 37 L 21 13 Z', bark, true);
          fill('M -24 65 Q 0 76 24 65 L 31 83 Q 0 94 -31 83 Z', moss, true);
          fill('M -10 6 L 10 6 L 17 45 L 1 62 L -17 45 Z', bark, true);
          line('M -13 18 L -18 38 M 7 16 L 11 34 M -36 94 L -28 114 L -37 132 M -13 90 L -16 127 M 13 90 L 17 127 M 30 96 L 28 113 L 38 132', dark, 3);
          oval(0, 77, 6, 5, '#ddba73');
        } else {
          fill('M -26 7 Q -4 -5 15 4 L 24 19 L 16 57 Q 34 107 39 137 L 20 146 L 3 138 L -20 146 L -40 135 Q -34 84 -22 62 Z', brown, true);
          fill('M -26 69 Q -7 76 17 66 L 23 84 Q -5 93 -29 86 Z', moss, true);
          fill('M -23 9 Q -13 2 0 9 L 3 30 Q -12 42 -26 30 Z', bark, true);
          line('M 7 20 L 13 39 L 8 51 M -28 95 L -24 120 L -32 134 M -9 91 L -11 129 M 9 92 L 19 130', dark, 3);
          oval(15, 76, 5, 4, '#ddba73');
        }
      }),
    paintedWornPart(view, 'clothes.shadowCloak', DRESS,
      'isolated dark plum woodland cloak, matte quiet cloth, short shoulder cape over a dark knee length dress, plum lining and a small silver clasp, no person or face', (g) => {
        const { fill, line, oval } = headDetails(g);
        const cloth = '#494359', lining = '#665572', shade = '#302941';
        if (front) {
          fill('M -29 1 Q 0 12 29 1 Q 56 18 61 51 Q 52 64 41 61 Q 48 113 58 169 Q 30 183 0 174 Q -30 183 -58 169 Q -49 114 -41 61 Q -52 63 -61 51 Q -55 17 -29 1 Z', cloth, true);
          fill('M -25 22 Q -10 49 0 59 Q 10 49 25 22 Q 20 74 30 171 Q 13 178 0 169 Q -13 178 -30 171 Q -20 75 -25 22 Z', lining);
          fill('M -37 57 Q -30 98 -40 169 L -54 166 Q -49 113 -37 57 Z M 37 57 Q 30 98 40 169 L 54 166 Q 49 113 37 57 Z', shade);
          line('M -28 8 Q -16 23 0 30 Q 16 23 28 8 M -21 74 Q -26 120 -22 156 M 21 74 Q 26 120 22 156', '#8b7699', 2.7);
          oval(0, 32, 5, 5, '#cfc4d9');
        } else {
          fill('M -25 3 Q -8 -2 11 5 L 26 19 L 18 57 Q 22 118 36 169 Q 12 182 -20 171 Q -41 180 -72 157 Q -48 103 -41 57 L -56 53 Q -53 22 -25 3 Z', cloth, true);
          fill('M -41 49 Q -27 68 -25 168 Q -45 171 -65 155 Q -51 118 -41 49 Z', shade);
          fill('M 7 25 Q 2 91 23 171 Q 9 177 -1 172 Q -20 94 -11 35 Z', lining);
          line('M -23 8 Q -7 27 17 23 M -26 64 Q -25 113 -14 158 M 7 69 Q 12 121 25 156', '#8b7699', 2.7);
          oval(14, 25, 4.5, 5, '#cfc4d9');
        }
      }),
  ];
}

export function wornWings(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  return [
    paintedWornPart(view, 'wings.butterfly', WINGS,
      'isolated monarch butterfly fairy wings, warm amber stained glass panels, burnt orange lower lobes and dark plum veins, no body or face', (g) => {
        const { fill, line, oval } = headDetails(g);
        for (const direction of front ? [-1, 1] : [-1]) {
          g.save();
          g.scale(direction, 1);
          fill('M 18 53 C 47 32 98 55 121 102 C 120 130 88 141 64 126 Q 37 114 18 68 Z', '#cb6442', true);
          fill('M 18 61 C 38 9 94 -37 146 -34 C 176 -28 173 11 147 44 Q 111 84 25 78 Z', '#e8974f', true);
          fill('M 28 62 Q 66 14 126 -21 Q 152 -33 157 -15 Q 148 16 112 40 Q 83 62 28 62 Z', '#ffd179');
          line('M 23 69 Q 97 45 153 -22 M 78 52 Q 92 21 108 4 M 105 33 L 144 25 M 29 74 Q 64 79 98 120 M 55 91 L 55 112', '#69445a', 4);
          oval(110, 100, 8, 10, '#f9b967');
          oval(126, 39, 6, 7, '#fff1be');
          oval(140, 24, 4, 5, '#fff1be');
          g.restore();
        }
      }),
    paintedWornPart(view, 'wings.feathery', WINGS,
      'isolated soft ivory fairy feather wings, layers of rounded down and long feather tips, subtle lilac undersides, no body or face', (g) => {
        const { fill, line } = headDetails(g);
        for (const direction of front ? [-1, 1] : [-1]) {
          g.save();
          g.scale(direction, 1);
          fill('M 15 57 C 58 10 102 -26 161 -21 Q 180 -16 163 3 L 143 16 Q 174 11 163 33 L 138 50 Q 161 46 147 65 L 117 79 Q 139 77 126 95 Q 94 124 44 104 Q 21 93 15 70 Z', '#e0ddec', true);
          fill('M 19 61 Q 83 3 153 -16 Q 163 -17 152 -5 Q 116 29 57 73 L 48 94 Q 25 87 19 61 Z', '#fcf5e2');
          line('M 34 67 Q 56 62 70 48 M 47 83 Q 98 62 148 25 M 67 94 Q 103 84 134 60 M 37 83 L 50 64 M 69 92 L 77 75', '#a59fbb', 3);
          g.restore();
        }
      }),
    paintedWornPart(view, 'wings.beetle', WINGS,
      'isolated armored emerald jewel beetle fairy wings, small beetle shell covers over pale olive membranous wings, glossy but friendly, no body or face', (g) => {
        const { fill, line, oval } = headDetails(g);
        for (const direction of front ? [-1, 1] : [-1]) {
          g.save();
          g.scale(direction, 1);
          fill('M 18 55 C 58 50 101 69 127 101 Q 126 127 101 134 Q 59 132 19 74 Z', '#a8c797', true);
          fill('M 15 52 C 32 13 86 -17 132 4 C 148 32 131 70 98 85 Q 46 98 18 72 Z', '#39856c', true);
          fill('M 27 50 Q 73 10 122 13 Q 130 24 120 41 Q 84 48 38 71 Z', '#64bf94');
          line('M 26 57 Q 69 39 115 26 M 34 68 Q 73 59 110 48 M 42 81 Q 67 86 95 74 M 50 94 Q 83 111 118 114', '#2d695d', 3.2);
          oval(113, 21, 5, 3, '#c8f0be');
          g.restore();
        }
      }),
  ];
}

export function wornShoes(view: FaeryView): FaeryPaintPart[] {
  const front = view === 'front';
  const slipper = (id: string, subject: string, base: string, shine: string, bow: string) =>
    paintedWornPart(view, id, FEET, subject, (g) => {
      const { fill, line, oval } = headDetails(g);
      if (front) {
        for (const d of [-1, 1]) {
          g.save(); g.scale(d, 1);
          fill('M 7 242 Q 14 245 27 241 Q 35 244 39 251 Q 45 259 34 262 Q 23 264 12 262 Q 5 261 6 253 Z', base, true);
          line('M 9 247 Q 23 253 33 247 M 11 257 Q 23 260 36 257', shine, 2.5);
          oval(22, 247, 4, 3, bow);
          g.restore();
        }
      } else {
        fill('M -29 242 Q -21 245 -11 241 Q -6 245 3 248 Q 11 252 8 258 L -27 259 Q -33 257 -29 248 Z', base, true);
        fill('M -13 241 Q -5 245 5 241 Q 9 245 20 247 Q 31 251 28 258 Q 24 263 -7 262 Q -16 261 -14 252 Z', base, true);
        line('M -9 247 Q 4 252 15 245 M -10 257 Q 10 261 24 256', shine, 2.5);
        oval(15, 247, 4, 3, bow);
      }
    });
  return [
    slipper('shoes.ballet', 'pair of little pink ballet flats, satin with pale ribbons, no feet', '#d885a3', '#ffd4df', '#f6b5cd'),
    paintedWornPart(view, 'shoes.climbing', FEET, 'pair of snug brown leather woodland climbing boots, round toes, stitch detail, teal cuff and grippy flat sole, no feet', (g) => {
      const { fill, line } = headDetails(g);
      if (front) {
        for (const d of [-1, 1]) {
          g.save(); g.scale(d, 1);
          fill('M 6 207 Q 20 213 31 207 L 26 240 Q 29 244 38 249 Q 45 256 38 262 L 10 263 Q 3 261 5 250 Z', '#9c6a44', true);
          fill('M 6 207 Q 20 212 31 207 L 30 217 Q 18 224 5 217 Z', '#558d85', true);
          line('M 12 226 L 23 226 M 11 234 L 23 235 M 8 257 L 36 257', '#dfb285', 3);
          g.restore();
        }
      } else {
        fill('M -28 209 L -8 210 L -10 237 Q -3 245 4 248 Q 13 252 7 260 L -27 260 L -31 253 Z', '#79533d', true);
        fill('M -12 208 Q 0 214 11 208 L 6 238 Q 11 245 24 247 Q 38 252 28 262 L -9 263 Q -17 260 -16 252 Z', '#9c6a44', true);
        fill('M -12 208 Q 0 213 11 208 L 10 218 Q 0 223 -13 218 Z', '#558d85', true);
        line('M -5 227 L 6 226 M -7 236 L 3 234 M -12 257 L 27 257', '#dfb285', 3);
      }
    }),
    paintedWornPart(view, 'shoes.flippers', FEET, 'pair of friendly turquoise swimming fins, rubber foot cups and smooth wide fin blades, bright aqua accent, no feet', (g) => {
      const { fill, line } = headDetails(g);
      if (front) {
        for (const d of [-1, 1]) {
          g.save(); g.scale(d, 1);
          fill('M 8 238 Q 16 244 27 238 L 30 246 L 51 254 Q 58 260 50 266 Q 33 273 11 265 L 5 255 Z', '#388f9d', true);
          fill('M 14 251 Q 24 254 30 249 L 48 257 Q 52 260 45 263 Q 30 269 13 261 Z', '#68c7ce');
          line('M 25 257 L 45 261 M 17 256 L 19 263', '#cbf1df', 2.2);
          g.restore();
        }
      } else {
        fill('M -27 239 L -12 239 L -8 247 L 24 251 Q 33 254 30 260 L -27 261 L -32 253 Z', '#337080', true);
        fill('M -13 239 Q -7 244 5 239 L 11 248 L 53 254 Q 64 260 52 266 L -13 264 Q -19 261 -17 252 Z', '#388f9d', true);
        fill('M 4 253 L 49 257 Q 55 260 48 262 L 5 261 Z', '#68c7ce');
        line('M 12 256 L 46 259', '#cbf1df', 2.2);
      }
    }),
    slipper('shoes.ruby', 'pair of bright ruby red fairy slippers, simple flat closed toes, polished highlight and small gold bows, no feet', '#b94960', '#f99298', '#ffd280'),
  ];
}
