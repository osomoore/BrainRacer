import { OUTLINE, type PartSpec } from '../bake';
import { HAIR, IRIS, SKIN, headDetails } from './headDetails';

/** Right-facing default head. The origin is the neck joint. */
export const sideHead: PartSpec = {
  key: 'ws:faery:head:head.hair:side',
  w: 188,
  h: 200,
  ox: 96,
  oy: 181,
  draw(g) {
    g.translate(-96, -181);
    const { fill, line, oval, flower } = headDetails(g);

    // Bun, loose strand and nape sit behind the head.
    fill('M 49 71 C 23 75 13 57 19 40 C 22 20 50 10 69 20 C 84 26 87 48 74 66 Z', HAIR, true);
    line('M 28 47 C 33 28 51 22 67 27 M 42 61 C 44 41 56 32 73 34', '#57668f', 3);
    line('M 72 50 C 68 32 80 13 96 18 C 105 21 107 32 102 36', OUTLINE, 3);
    fill('M 47 76 C 53 62 74 69 82 87 L 89 151 C 76 160 51 154 43 143 C 49 136 48 124 43 114 C 39 101 40 88 47 76 Z', HAIR, true);

    // The visible mouth corner leads to the point where the lips meet on the silhouette.
    const lipJoin = '155 154';
    const lowerLipEdge = 'Q 157.5 155.6 156.5 158';
    fill(`M 111 67 C 136 64 152 79 154 99 C 155 107 153 113 157 119 L 169 132 Q 174 138 166 141 L 159 142 Q 153 143 155 147 Q 157.5 149.5 158.5 151.3 Q 158 153 ${lipJoin} ${lowerLipEdge} Q 155 161 153 163 Q 156 175 143 177 Q 127 177 115 170 L 111 185 Q 98 192 84 183 L 88 160 C 70 145 65 123 70 98 C 75 79 91 67 111 67 Z`, SKIN, true);
    fill('M 88 149 Q 99 162 115 170 L 111 181 Q 99 177 88 166 Z', '#dd956e');
    fill('M 89 115 C 78 101 65 112 68 127 C 70 140 82 147 89 137 Z', SKIN, true);
    line('M 75 121 C 76 114 86 120 84 129 Q 78 126 79 133', '#a36056', 2);

    // Swooped fringe, with distinct locks and a small flower at the tie.
    fill('M 65 120 C 45 110 43 86 54 68 C 67 45 96 39 119 51 C 140 58 153 71 155 93 C 142 90 130 85 117 73 C 111 90 96 99 87 103 C 80 107 75 114 73 122 Z', HAIR, true);
    line('M 59 95 C 64 70 87 56 109 57 M 65 106 C 75 82 102 78 115 62 M 121 60 C 133 66 144 76 148 84', '#596b96', 3);
    fill('M 68 66 Q 55 63 55 53 Q 69 52 72 63 Q 78 55 86 59 Q 82 69 73 71 Z', '#527541', true);
    flower(71, 60);

    fill('M 119 107 Q 132 100 144 108 Q 145 111 141 111 Q 133 107 122 111 Q 119 111 119 107 Z', OUTLINE);
    const eye = 'M 117 122 C 123 111 137 110 145 119 C 140 131 126 135 117 122 Z';
    fill(eye, '#fff8e9');
    g.save();
    g.clip(new Path2D(eye));
    oval(135, 121, 7, 8.5, IRIS);
    oval(136.5, 121, 4.1, 5.3, OUTLINE);
    oval(133.5, 117, 2, 2, '#fff8e9');
    g.restore();
    line('M 117 122 C 123 111 137 110 145 119 L 148 115');
    line('M 156 140 Q 153 137 150 140', '#a36056', 1.6);
    fill(`M 142 152 Q 149 154.2 ${lipJoin} ${lowerLipEdge} Q 150.5 159 145.5 155.8 Z`, '#e39983');
    fill(`M 142 151 C 145.5 153 150 153.8 ${lipJoin} C 150.5 155.5 145.5 155 142 152.1 Z`, '#4a303d');
  },
};
