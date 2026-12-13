import { OUTLINE } from '../bake';

export const HAIR = '#323e63';
export const SKIN = '#f6b78e';
export const IRIS = '#57883c';

export function headDetails(g: CanvasRenderingContext2D) {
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
  const flower = (x: number, y: number): void => {
    g.save();
    g.translate(x, y);
    for (let petal = 0; petal < 6; petal++) {
      oval(0, -8, 4.4, 8.5, '#f7cd50');
      g.rotate(Math.PI / 3);
    }
    oval(0, 0, 4.4, 4.4, '#a96129');
    g.restore();
  };
  return { fill, line, oval, flower };
}
