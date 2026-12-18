import type { PartSpec } from '../bake';
import { headDetails } from './headDetails';

export type FaeryView = 'front' | 'side';
export type FaeryProfilePose = 'stand' | 'step' | 'hover';
type WandLook = 'sparkle' | 'shrink' | 'dazzle' | 'enlarge' | 'disenchant' | 'enchant';

const PEACH = '#ffbf91';
const SHADOW = '#d88f66';
const GREEN = '#5f9948';
const LIGHT_LEAF = '#86b55b';
const DARK_LEAF = '#316753';
const ICE = '#87bddb';
const LIGHT_ICE = '#d8eff8';
const DARK_ICE = '#427498';
const GOLD = '#ffcd64';
// Shadow cloak's own palette (must match wornParts.ts's `clothes.shadowCloak` draw exactly).
const CLOAK_CLOTH = '#494359';
const CLOAK_LINING = '#665572';
const PROFILE_TORSO = 'M -22 5 Q -15 0 11 2 Q 22 9 23 28 Q 27 43 17 55 Q 13 59 16 69 L 25 113 L -25 113 Q -22 72 -25 46 Z';

const PROFILE_LEGS: Record<Exclude<FaeryProfilePose, 'stand'>, readonly [string, string]> = {
  step: [
    'M -20 123 L 2 128 Q -6 165 -22 192 L -53 240 Q -56 247 -49 251 Q -47 256 -56 260 L -70 260 Q -78 257 -72 250 L -68 236 L -43 185 Z',
    'M -9 121 L 17 121 Q 29 158 39 186 L 53 239 Q 56 246 69 246 Q 79 250 76 257 Q 72 263 46 261 Q 38 260 38 253 L 36 241 L 14 188 Z',
  ],
  hover: [
    'M -19 124 L 5 125 Q -3 166 -18 188 Q -22 198 -31 202 L -49 221 Q -55 227 -53 235 Q -56 243 -63 238 Q -68 233 -63 222 L -59 214 L -41 184 Z',
    'M -9 124 L 17 120 Q 24 145 33 170 Q 37 181 31 191 L 15 226 Q 10 232 8 244 Q 5 251 -1 245 Q -11 237 -7 230 L 0 218 L 13 181 L 0 161 Z',
  ],
};

function part(view: FaeryView, name: string, draw: PartSpec['draw']): PartSpec {
  return { key: `ws:faery:lineup:${name}:${view}`, w: 370, h: 324, ox: 185, oy: 48, draw };
}

export function lineupParts(view: FaeryView) {
  const front = view === 'front';
  const wings = part(view, 'wings', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      for (const direction of [-1, 1]) {
        g.save();
        g.scale(direction, 1);
        fill('M 13 40 C 44 8 97 -23 155 -24 C 159 18 104 62 27 65 Z', '#9acfa0', true);
        fill('M 24 60 C 74 44 115 57 136 92 C 106 123 53 112 20 80 Z', '#79b9a0', true);
        line('M 21 55 Q 75 31 145 -18 M 75 30 L 87 8 M 92 22 L 121 22 M 25 69 Q 79 70 128 92 M 75 76 L 89 96', '#d9efaf', 3);
        g.restore();
      }
    } else {
      fill('M -6 50 C -56 6 -102 -4 -148 5 C -139 45 -74 85 -8 70 Z', '#79b9a0', true);
      fill('M -8 53 C -36 12 -90 -22 -150 -26 C -146 29 -94 72 -18 73 Z', '#9acfa0', true);
      fill('M -14 68 C -62 51 -110 65 -131 100 C -91 128 -47 110 -12 85 Z', '#79b9a0', true);
      line('M -19 57 Q -83 28 -141 -19 M -72 32 L -85 9 M -96 17 L -124 16 M -21 76 Q -76 78 -124 100 M -70 81 L -89 104', '#d9efaf', 3);
    }
  });

  const dragonfly = part(view, 'dragonfly', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      for (const direction of [-1, 1]) {
        g.save();
        g.scale(direction, 1);
        fill('M 17 56 Q 54 59 117 68 Q 148 75 162 101 Q 141 112 110 103 Q 59 92 17 68 Z', '#9fc9eb', true);
        fill('M 16 53 Q 61 15 127 -18 Q 153 -29 173 -24 Q 174 -3 146 14 Q 89 48 18 65 Z', '#bce8e6', true);
        line('M 24 56 Q 103 18 161 -20 M 34 64 Q 108 79 153 96 M 86 29 L 98 7 M 112 14 L 141 13 M 91 78 L 112 94', '#f1f8fa', 2.5);
        g.restore();
      }
    } else {
      fill('M -13 58 Q -71 61 -119 67 Q -151 71 -168 86 Q -158 98 -129 97 L -18 75 Z', '#86b4da', true);
      fill('M -16 54 Q -76 17 -122 -11 Q -149 -25 -172 -22 Q -170 -2 -149 10 Q -88 48 -20 66 Z', '#a2d5dd', true);
      fill('M -14 59 Q -64 71 -122 82 Q -146 87 -159 104 Q -142 116 -113 108 Q -64 98 -16 75 Z', '#9fc9eb', true);
      fill('M -16 52 Q -73 13 -129 -21 Q -153 -35 -173 -32 Q -174 -11 -151 6 Q -91 47 -19 66 Z', '#bce8e6', true);
      line('M -25 57 Q -96 19 -161 -28 M -29 70 Q -95 84 -149 102 M -83 27 L -97 6 M -112 12 L -139 8 M -82 82 L -108 99', '#f1f8fa', 2.5);
    }
  });

  const body = part(view, 'body', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      for (const direction of [-1, 1]) {
        g.save();
        g.scale(direction, 1);
        fill('M 1 124 Q 23 121 38 133 L 34 186 Q 32 203 27 232 Q 25 239 30 242 Q 40 248 39 255 Q 36 261 17 261 Q 7 261 7 253 L 8 236 Q 6 204 10 184 Z', PEACH, true);
        fill('M 6 136 L 16 166 Q 10 201 15 232 L 9 247 L 8 236 Q 6 204 10 184 Z', SHADOW);
        g.restore();
      }
      fill('M -24 5 Q -44 4 -49 25 L -54 70 L -61 104 Q -66 109 -64 123 Q -60 133 -53 128 L -50 119 Q -46 123 -45 117 L -46 107 L -37 73 L -30 35 Z', PEACH, true);
      fill('M 24 5 Q 45 6 47 23 L 50 64 Q 58 79 72 82 Q 82 78 86 84 L 88 93 Q 86 102 76 102 L 66 98 Q 44 94 34 76 L 27 43 Z', PEACH, true);
      fill('M -27 6 Q 0 -5 27 6 Q 24 37 17 53 L 31 111 L -31 111 L -17 53 Q -24 37 -27 6 Z', PEACH, true);
      line('M -57 119 L -58 125 M 78 88 L 85 88', SHADOW, 2);
    } else {
      fill('M -18 125 L 5 125 L 2 186 L -11 237 Q -11 243 0 246 Q 9 250 6 257 L -27 257 Q -32 254 -28 247 L -27 229 L -23 184 Z', '#d99870', true);
      fill('M -11 120 L 18 120 Q 18 154 12 186 L 4 235 Q 3 242 14 244 Q 29 249 27 257 Q 23 262 -7 261 Q -15 258 -13 251 L -12 234 L -11 184 Z', PEACH, true);
      fill(PROFILE_TORSO, PEACH, true);
    }
  });

  const poseBody = (pose: Exclude<FaeryProfilePose, 'stand'>) => part(view, `body:${pose}`, (g) => {
    const { fill } = headDetails(g);
    const [farLeg, nearLeg] = PROFILE_LEGS[pose];
    fill(farLeg, '#d99870', true);
    fill(nearLeg, PEACH, true);
    fill(PROFILE_TORSO, PEACH, true);
  });
  const profileBodies = { stand: body, step: poseBody('step'), hover: poseBody('hover') };

  const leafDress = part(view, 'leafDress', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      fill('M -33 6 Q -20 0 -11 2 Q 0 16 11 2 Q 22 0 33 6 L 24 38 L 19 63 C 30 83 47 117 54 143 Q 40 152 25 150 L 13 160 L 0 153 L -15 160 L -26 151 Q -43 151 -53 143 C -48 115 -30 83 -19 63 L -24 38 Z', GREEN, true);
      fill('M -19 66 Q -9 69 0 64 Q -4 113 -15 154 L -27 145 L -45 143 Q -34 101 -19 66 Z', DARK_LEAF);
      fill('M 19 66 Q 9 70 0 64 Q 6 115 15 156 L 26 146 L 46 143 Q 34 99 19 66 Z', LIGHT_LEAF);
      line('M 1 21 L 0 62 M -17 31 L -1 44 L 17 31 M 0 76 L 0 143 M -12 93 L -22 139 M 13 95 L 24 139', '#b1cd77', 2.8);
      fill('M -21 60 Q 0 65 21 60 L 23 68 Q 0 75 -23 68 Z', DARK_LEAF, true);
    } else {
      fill('M -23 5 Q -9 0 7 1 Q 18 7 28 20 Q 31 33 24 48 L 11 62 Q 24 84 36 144 L 24 150 L 13 160 L 3 153 L -11 160 L -24 152 L -39 145 Q -32 100 -21 63 L -24 36 Z', GREEN, true);
      fill('M -21 66 L -9 70 Q -15 108 -11 156 L -25 148 L -35 144 Q -32 108 -21 66 Z', DARK_LEAF);
      fill('M 11 66 Q 21 92 31 143 L 23 146 L 13 154 Q 7 112 5 71 Z', LIGHT_LEAF);
      line('M -10 18 Q -1 28 13 29 M -9 76 Q -1 113 -1 145 M 9 92 L 17 141', '#b1cd77', 2.8);
      fill('M -22 61 Q -6 67 13 60 L 16 69 Q -6 75 -24 68 Z', DARK_LEAF, true);
    }
  });

  const winterDress = part(view, 'winterDress', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      fill('M -24 8 Q -44 4 -49 24 L -54 70 L -62 108 L -46 111 L -38 74 L -27 42 Z', DARK_ICE, true);
      fill('M 24 8 Q 44 5 47 23 L 50 62 Q 57 78 74 82 L 68 100 Q 43 94 33 76 L 24 42 Z', DARK_ICE, true);
      fill('M -33 7 L -13 -3 Q 0 6 13 -3 L 33 7 L 26 39 L 20 65 Q 38 106 56 166 Q 27 182 0 183 Q -28 182 -56 166 Q -41 106 -20 65 L -26 39 Z', ICE, true);
      fill('M -20 70 L -5 72 L -16 171 Q -34 170 -48 163 Q -36 115 -20 70 Z M 20 70 L 5 72 L 16 171 Q 34 170 48 163 Q 36 115 20 70 Z', '#6ba5cb');
      fill('M -13 -3 Q 0 5 13 -3 L 20 8 Q 0 24 -20 8 Z', LIGHT_ICE, true);
      fill('M -55 165 Q 0 181 55 165 L 56 171 Q 0 192 -55 171 Z', LIGHT_ICE, true);
      line('M -52 97 L -46 100 M 65 83 L 62 92 M -17 30 L 0 43 L 17 30 M -17 48 L 0 60 L 17 48 M -24 92 L 0 114 L 24 92 M -35 121 L 0 149 L 35 121', LIGHT_ICE, 3);
    } else {
      fill('M -20 6 L 7 -3 Q 20 2 29 20 Q 32 33 25 44 L 13 63 Q 29 107 40 167 Q 7 186 -43 170 Q -34 113 -22 66 L -25 35 Z', ICE, true);
      fill('M -21 72 L -8 72 L -11 172 Q -27 171 -37 166 Q -29 112 -21 72 Z', '#6ba5cb');
      fill('M -20 6 L 7 -3 L 17 5 Q 3 19 -19 16 Z', LIGHT_ICE, true);
      fill('M -43 169 Q 11 183 39 165 L 40 173 Q 8 192 -43 175 Z', LIGHT_ICE, true);
      line('M -18 89 L -2 107 L 22 94 M -26 117 L -6 140 L 31 122 M -31 145 L -10 164 L 35 146', LIGHT_ICE, 3);
    }
    line(front ? 'M -20 65 Q 0 74 20 65' : 'M -21 66 Q -3 74 14 64', DARK_ICE, 4);
  });

  const ballGown = part(view, 'ballGown', (g) => {
    const { fill, line, oval } = headDetails(g);
    const silk = '#9662a6';
    const shade = '#704983';
    const petal = '#c997ce';
    const gold = '#f8d58b';
    if (front) {
      fill('M -34 7 Q -24 -2 -15 4 Q 0 15 15 4 Q 24 -2 34 7 L 25 28 Q 24 48 18 62 C 37 80 58 141 74 223 Q 58 235 36 228 Q 17 238 0 231 Q -18 238 -36 228 Q -58 235 -74 223 C -57 141 -37 79 -18 62 Q -24 48 -25 28 Z', silk, true);
      fill('M -19 67 Q -2 76 19 67 C 23 110 34 180 35 225 Q 18 234 0 228 Q -19 234 -35 225 C -32 176 -25 111 -19 67 Z', petal);
      fill('M -19 69 Q -32 145 -36 225 Q -54 230 -70 221 C -57 153 -40 98 -19 69 Z M 19 69 Q 32 145 36 225 Q 54 230 70 221 C 57 153 40 98 19 69 Z', shade);
      line('M -30 10 Q 0 29 30 10 M -20 63 Q 0 77 20 63 M -19 72 Q -31 154 -34 225 M 19 72 Q 31 154 34 225 M -69 220 Q -53 228 -36 224 Q -18 234 0 227 Q 18 234 36 224 Q 53 228 69 220', gold, 3);
      oval(0, 70, 5.3, 6.2, gold);
      oval(0, 69, 2.2, 2.5, '#fff0b6');
    } else {
      fill('M -23 6 Q -10 0 6 2 Q 21 7 30 20 Q 33 33 26 47 Q 16 55 12 64 C 27 97 35 149 46 226 Q 31 236 13 229 Q -5 238 -28 229 Q -52 233 -67 223 Q -51 127 -22 64 Q -26 33 -23 6 Z', silk, true);
      fill('M 10 67 Q 30 136 42 224 Q 30 231 14 225 Q 8 142 -4 71 Z', petal);
      fill('M -21 67 Q -13 70 -8 73 Q -30 162 -29 225 Q -52 230 -63 222 C -48 140 -39 110 -21 67 Z', shade);
      line('M -22 9 Q -1 8 21 20 M -22 64 Q -4 74 13 65 M -8 72 Q -27 163 -28 225 M 10 73 Q 17 140 24 226 M -62 222 Q -50 228 -27 226 Q -5 234 13 225 Q 31 232 43 224', gold, 3);
      oval(13, 66, 4, 5.1, gold);
    }
  });

  const glass = part(view, 'glass', (g) => {
    const { fill, line } = headDetails(g);
    if (front) {
      for (const direction of [-1, 1]) {
        g.save();
        g.scale(direction, 1);
        fill('M 7 242 Q 15 246 27 241 Q 33 242 38 249 Q 44 258 34 261 Q 26 264 13 262 Q 6 261 6 254 Z', '#83c2e6', true);
        fill('M 11 245 Q 21 250 30 245 L 35 250 Q 23 255 9 252 Z', '#d7f1fa');
        line('M 10 256 Q 24 260 37 256 M 22 254 L 28 247', '#e7fbfe', 2);
        g.restore();
      }
    } else {
      fill('M -28 239 Q -21 242 -11 238 Q -8 243 1 247 Q 10 251 7 258 L -26 259 Q -33 257 -29 248 Z', '#76a8d0', true);
      fill('M -13 239 Q -5 244 5 240 Q 8 243 17 245 Q 31 248 28 257 Q 24 263 -6 262 Q -15 261 -14 253 Z', '#83c2e6', true);
      fill('M -12 242 Q -5 246 6 243 Q 17 249 25 250 Q 14 255 -13 251 Z', '#d7f1fa');
      line('M -10 256 Q 9 259 25 255 M 6 254 L 13 247', '#e7fbfe', 2);
    }
  });

  const wandColors: Record<WandLook, string> = {
    sparkle: '#b0794d', shrink: '#8563ad', dazzle: '#be8c47',
    enlarge: '#587f65', disenchant: '#647bac', enchant: '#aa678a',
  };
  const drawWand = (look: WandLook): PartSpec['draw'] => (g) => {
    const { fill, line } = headDetails(g);
    const grip = front ? 81 : 58;
    const tip = grip + 44;
    line(`M ${grip - 12} 103 L ${tip} 48`, '#1b1b3a', 9);
    line(`M ${grip - 12} 103 L ${tip} 48`, wandColors[look], 4.5);
    if (look === 'sparkle') {
      fill(`M ${tip} 34 L ${tip + 4} 44 L ${tip + 14} 48 L ${tip + 4} 52 L ${tip} 62 L ${tip - 4} 52 L ${tip - 14} 48 L ${tip - 4} 44 Z`, GOLD, true);
      fill(`M ${tip + 16} 27 L ${tip + 19} 34 L ${tip + 26} 37 L ${tip + 19} 40 L ${tip + 16} 46 L ${tip + 13} 40 L ${tip + 7} 37 L ${tip + 13} 34 Z`, '#fff2ad');
    } else if (look === 'shrink') {
      fill(`M ${tip} 35 L ${tip + 9} 47 L ${tip} 60 L ${tip - 9} 47 Z`, '#b58ee3', true);
      line(`M ${tip} 40 L ${tip - 4} 47 L ${tip} 53`, '#ead9ff', 2);
    } else {
      g.translate(tip, 48);
      const tips = {
        dazzle: ['M 0 -16 L 5 -6 L 15 -8 L 9 1 L 15 10 L 4 9 L 0 16 L -4 9 L -15 10 L -9 1 L -15 -8 L -5 -6 Z', '#f9bb58'],
        enlarge: ['M 0 -16 L 12 3 L 7 3 L 7 12 L -7 12 L -7 3 L -12 3 Z', '#8bc886'],
        disenchant: ['M 8 -13 Q -3 -7 -2 2 Q 0 10 10 10 Q 0 19 -9 8 Q -16 -4 -6 -12 Q 1 -16 8 -13 Z', '#c4dcf6'],
        enchant: ['M 0 12 Q -17 0 -12 -8 Q -7 -15 0 -8 Q 7 -15 12 -8 Q 17 0 0 12 Z', '#eca5c2'],
      } as const;
      const [shape, color] = tips[look];
      fill(shape, color, true);
    }
  };
  const wands: Record<WandLook, PartSpec> = {
    sparkle: part(view, 'wand', drawWand('sparkle')),
    shrink: part(view, 'shrink', drawWand('shrink')),
    dazzle: part(view, 'dazzle', drawWand('dazzle')),
    enlarge: part(view, 'enlarge', drawWand('enlarge')),
    disenchant: part(view, 'disenchant', drawWand('disenchant')),
    enchant: part(view, 'enchant', drawWand('enchant')),
  };

  const profileArm = part(view, 'profileArm', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -15 11 Q -5 5 2 15 Q 9 29 4 50 L 12 68 Q 25 79 47 81 Q 59 78 64 85 L 64 93 Q 62 102 52 101 L 45 97 Q 17 96 2 83 L -12 63 Q -21 46 -19 23 Z', PEACH, true);
    line('M 56 87 L 62 88', SHADOW, 2);
  });

  const profileSleeve = part(view, 'profileSleeve', (g) => {
    const { fill } = headDetails(g);
    fill('M -15 15 Q -5 6 3 18 Q 9 31 4 52 L 12 68 Q 27 79 49 81 L 46 97 Q 17 96 2 83 L -12 63 Q -20 46 -19 25 Z', DARK_ICE, true);
    fill('M 45 78 L 53 80 L 50 99 L 43 98 Z', LIGHT_ICE, true);
  });

  const profileBarkPad = part(view, 'barkPad', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -18 11 Q -7 4 4 15 L 8 30 Q -2 42 -18 35 L -24 25 Z', '#b8834e', true);
    line('M -16 17 Q -9 12 0 18 M -17 25 Q -9 20 2 26', '#74503a', 2.8);
  });

  // Shadow cloak's shoulder cape patches the bare `profileArm`/`profileWandArm` skin the same way
  // `profileSleeve`/`profileWandSleeve` do for the fur coat: same silhouette as those two (the sleeve's own
  // length/coverage already reads right there), just redrawn in the cloak's own cloth/lining colours so a
  // shadow-cloak faery doesn't show a bare shoulder and upper arm in profile (playtest: "still showing her
  // right shoulder uncovered... in the shadow cloak").
  const profileCloakSleeve = part(view, 'profileCloakSleeve', (g) => {
    const { fill } = headDetails(g);
    fill('M -15 15 Q -5 6 3 18 Q 9 31 4 52 L 12 68 Q 27 79 49 81 L 46 97 Q 17 96 2 83 L -12 63 Q -20 46 -19 25 Z', CLOAK_CLOTH, true);
    fill('M 45 78 L 53 80 L 50 99 L 43 98 Z', CLOAK_LINING, true);
  });

  const profileWandArm = part(view, 'profileWandArm', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -22 14 Q -9 9 -5 23 L -4 44 Q 7 55 26 61 Q 33 57 38 62 L 41 68 Q 40 76 32 77 L 24 73 Q 2 70 -12 59 Q -24 51 -25 29 Z', '#e2a47b', true);
    line('M 34 63 L 39 65', SHADOW, 2);
  });

  const profileWandSleeve = part(view, 'profileWandSleeve', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -22 14 Q -9 9 -5 23 L -4 44 Q 7 55 26 61 L 24 73 Q 2 70 -12 59 Q -24 51 -25 29 Z', DARK_ICE, true);
    line('M 21 61 L 20 71', LIGHT_ICE, 3);
  });

  // Wand-arm counterpart to `profileCloakSleeve` above, same shape as `profileWandSleeve`.
  const profileWandCloakSleeve = part(view, 'profileWandCloakSleeve', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -22 14 Q -9 9 -5 23 L -4 44 Q 7 55 26 61 L 24 73 Q 2 70 -12 59 Q -24 51 -25 29 Z', CLOAK_CLOTH, true);
    line('M 21 61 L 20 71', CLOAK_LINING, 3);
  });

  // Bark armor's wand-arm counterpart to `profileBarkPad` above: that pad already patches the off-hand
  // `profileArm`, but the same armour plate was missing on the wand-holding `profileWandArm`, so a wand-
  // holding faery in bark armor showed the same bare-shoulder gap as the shadow cloak did (found while fixing
  // that bug). Shifted to sit over `profileWandArm`'s own shoulder curve, which starts a little further out
  // and lower than `profileArm`'s (-22,14 vs -15,11).
  const profileWandBarkPad = part(view, 'wandBarkPad', (g) => {
    const { fill, line } = headDetails(g);
    fill('M -25 14 Q -14 7 -3 18 L 1 33 Q -9 45 -25 38 L -31 28 Z', '#b8834e', true);
    line('M -23 20 Q -16 15 -7 21 M -24 28 Q -16 23 -5 29', '#74503a', 2.8);
  });

  return {
    wings, dragonfly, body, profileBodies, leafDress, winterDress, ballGown, glass, wands,
    profileArm, profileSleeve, profileBarkPad, profileCloakSleeve,
    profileWandArm, profileWandSleeve, profileWandCloakSleeve, profileWandBarkPad,
  };
}
