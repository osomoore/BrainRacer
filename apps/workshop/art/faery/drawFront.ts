import { OUTLINE, type PartSpec } from '../bake';
import { HAIR, IRIS, SKIN, headDetails } from './headDetails';

/** Front-facing portrait for comparing the paint pass across views. */
export const frontHead: PartSpec = {
  key: 'ws:faery:head:head.hair:front',
  w: 188,
  h: 200,
  ox: 94,
  oy: 181,
  draw(g) {
    g.translate(-94, -181);
    const { fill, line, oval, flower } = headDetails(g);

    fill('M 61 62 C 48 48 57 23 76 18 C 95 12 113 20 121 34 C 128 48 116 61 102 65 Z', HAIR, true);
    line('M 59 48 C 53 31 45 25 38 28 C 30 31 31 41 34 44', OUTLINE, 3);
    line('M 63 41 C 71 25 92 22 107 29 M 76 49 C 84 34 105 32 116 38', '#57668f', 3);
    fill('M 44 83 C 52 61 136 60 145 85 C 156 111 142 130 149 145 Q 143 157 125 153 L 61 153 Q 43 157 39 146 C 46 132 36 114 44 83 Z', HAIR, true);

    fill('M 79 157 L 109 157 L 109 185 Q 94 192 79 184 Z', SKIN, true);
    fill('M 79 161 L 109 161 L 109 176 Q 96 185 79 174 Z', '#dd956e');
    fill('M 52 116 C 39 107 34 116 39 130 C 42 139 48 144 58 141 Z', SKIN, true);
    fill('M 136 116 C 149 107 154 116 149 130 C 146 139 140 144 130 141 Z', SKIN, true);
    line('M 43 122 Q 48 119 51 130 M 145 122 Q 140 119 137 130', '#a36056', 2);

    fill('M 94 64 C 125 64 142 83 141 111 C 141 132 135 149 120 161 Q 104 176 94 176 Q 84 176 68 161 C 53 149 47 132 47 111 C 46 83 63 64 94 64 Z', SKIN, true);
    fill('M 46 119 C 30 101 41 72 59 60 C 74 50 95 45 115 52 C 143 59 152 82 144 119 Q 139 110 136 100 C 121 98 104 87 97 72 C 89 87 62 88 55 106 Q 51 115 46 119 Z', HAIR, true);
    line('M 45 97 C 55 73 76 65 93 60 M 48 106 C 60 82 81 80 95 66 M 105 60 C 122 64 136 76 141 91', '#596b96', 3);
    fill('M 56 70 Q 44 65 44 55 Q 56 54 61 66 Q 67 58 75 61 Q 72 72 63 76 Z', '#527541', true);
    flower(58, 66);

    for (const direction of [1, -1]) {
      g.save();
      g.translate(direction === 1 ? 0 : 188, 0);
      g.scale(direction, 1);
      fill('M 55 106 Q 68 96 81 104 Q 85 107 81 109 Q 68 104 58 110 Q 54 111 55 106 Z', OUTLINE);
      fill('M 56 119 C 63 109 77 109 84 121 C 79 133 62 134 56 119 Z', '#fff8e9');
      oval(71, 121, 7.6, 8.5, IRIS);
      oval(71, 121, 4.3, 5.3, OUTLINE);
      oval(68, 117, 2, 2, '#fff8e9');
      line('M 53 115 L 56 119 C 63 109 77 109 84 121');
      g.restore();
    }

    line('M 87 138 Q 90 141 94 140 Q 98 141 101 138', '#a36056', 1.9);
    fill('M 81 151 Q 94 154 107 151 Q 102 160 94 160 Q 86 160 81 151 Z', '#d88370');
    line('M 81 151 Q 94 157 107 151', OUTLINE, 1.8);
  },
};
