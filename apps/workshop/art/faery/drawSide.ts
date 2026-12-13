import { OUTLINE, type PartSpec } from '../bake';

const HAIR = '#323e63';
const SKIN = '#f6b78e';
const IRIS = '#57883c';

/** Right-facing default head. The origin is the neck joint. */
export const sideHead: PartSpec = {
  key: 'ws:faery:head:head.hair:side',
  w: 188,
  h: 200,
  ox: 96,
  oy: 181,
  draw(g) {
    g.translate(-96, -181);
    const fill = (path: string, color: string, outline = false): void => {
      const shape = new Path2D(path);
      if (outline) {
        g.strokeStyle = OUTLINE;
        g.lineWidth = 6;
        g.stroke(shape);
      }
      g.fillStyle = color;
      g.fill(shape);
    };
    const line = (path: string, color = OUTLINE, width = 2.5): void => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke(new Path2D(path));
    };
    const oval = (x: number, y: number, rx: number, ry: number, color: string): void => {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    };

    // Bun, loose strand and nape sit behind the head.
    fill('M 49 71 C 23 75 13 57 19 40 C 22 20 50 10 69 20 C 84 26 87 48 74 66 Z', HAIR, true);
    line('M 28 47 C 33 28 51 22 67 27 M 42 61 C 44 41 56 32 73 34', '#57668f', 3);
    line('M 72 50 C 68 32 80 13 96 18 C 105 21 107 32 102 36', OUTLINE, 3);
    fill('M 47 76 C 53 62 74 69 82 87 L 89 151 C 76 160 51 154 43 143 C 49 136 48 124 43 114 C 39 101 40 88 47 76 Z', HAIR, true);

    // The forehead, nose, lips and chin read directly in the silhouette.
    fill('M 111 67 C 136 64 152 79 154 99 C 155 107 153 113 157 119 L 169 132 Q 174 138 166 141 L 159 142 Q 155 143 159 148 Q 161 152 154 154 Q 159 160 154 163 Q 156 175 143 177 Q 127 177 115 170 L 111 185 Q 98 192 84 183 L 88 160 C 70 145 65 123 70 98 C 75 79 91 67 111 67 Z', SKIN, true);
    fill('M 88 149 Q 99 162 115 170 L 111 181 Q 99 177 88 166 Z', '#dd956e');
    fill('M 89 115 C 78 101 65 112 68 127 C 70 140 82 147 89 137 Z', SKIN, true);
    line('M 75 121 C 76 114 86 120 84 129 Q 78 126 79 133', '#a36056', 2);

    // Swooped fringe, with distinct locks and a small flower at the tie.
    fill('M 65 120 C 45 110 43 86 54 68 C 67 45 96 39 119 51 C 140 58 153 71 155 93 C 142 90 130 85 117 73 C 111 90 96 99 87 103 C 80 107 75 114 73 122 Z', HAIR, true);
    line('M 59 95 C 64 70 87 56 109 57 M 65 106 C 75 82 102 78 115 62 M 121 60 C 133 66 144 76 148 84', '#596b96', 3);
    fill('M 68 66 Q 55 63 55 53 Q 69 52 72 63 Q 78 55 86 59 Q 82 69 73 71 Z', '#527541', true);
    g.save();
    g.translate(71, 60);
    for (let petal = 0; petal < 6; petal++) {
      oval(0, -8, 4.4, 8.5, '#f7cd50');
      g.rotate(Math.PI / 3);
    }
    oval(0, 0, 4.4, 4.4, '#a96129');
    g.restore();

    fill('M 119 107 Q 132 100 144 108 Q 145 111 141 111 Q 133 107 122 111 Q 119 111 119 107 Z', OUTLINE);
    fill('M 118 122 Q 131 113 144 121 Q 136 133 123 127 Z', '#fff8e9');
    oval(137, 122, 5.5, 5.8, IRIS);
    oval(139, 122, 2.5, 3.7, OUTLINE);
    oval(140, 120, 1.4, 1.4, '#fff8e9');
    line('M 118 122 Q 131 113 144 121 L 147 117');
    line('M 156 140 Q 153 137 150 140', '#a36056', 1.6);
    fill('M 139 152 Q 147 153 157 150 Q 152 160 143 157 Z', '#d88370');
    line('M 139 152 Q 146 155 157 151', OUTLINE, 1.8);
  },
};
