/** Overhead shapes for obstacle keys that previously used the generic boulder. */
export const extraObstacleArt = {
  crate(c: CanvasRenderingContext2D): void {
    c.fillStyle = '#654331';
    c.fillRect(11, 11, 106, 106);
    c.fillStyle = '#b77b48';
    c.fillRect(17, 17, 94, 94);
    c.fillStyle = '#885535';
    for (const y of [39, 62, 85]) c.fillRect(24, y, 80, 4);
    c.strokeStyle = '#e2ab68';
    c.lineWidth = 11;
    c.strokeRect(22, 22, 84, 84);
    c.beginPath();
    c.moveTo(23, 103);
    c.lineTo(103, 23);
    c.stroke();
  },
  fence(c: CanvasRenderingContext2D): void {
    c.fillStyle = '#654331';
    c.fillRect(2, 55, 124, 18);
    c.fillStyle = '#bb8956';
    c.fillRect(5, 58, 118, 12);
    for (const x of [9, 53, 97]) {
      c.fillStyle = '#654331';
      c.fillRect(x, 53, 22, 22);
      c.fillStyle = '#e2ab68';
      c.fillRect(x + 4, 57, 14, 14);
    }
  },
  flower(c: CanvasRenderingContext2D): void {
    for (const [color, r] of [['#973e62', 26], ['#f4819e', 21]] as const) {
      c.fillStyle = color;
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        c.beginPath();
        c.arc(64 + 30 * Math.cos(a), 64 + 30 * Math.sin(a), r, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = '#ffd86c';
    c.beginPath();
    c.arc(64, 64, 21, 0, Math.PI * 2);
    c.fill();
  },
  vine(c: CanvasRenderingContext2D): void {
    c.strokeStyle = '#244e38';
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(15, 105);
    c.bezierCurveTo(32, 16, 79, 99, 113, 21);
    c.stroke();
    for (const [x, y, angle] of [[30, 60, -1], [52, 83, 0.8], [76, 45, 0.6], [98, 65, -1]]) {
      c.fillStyle = '#244e38';
      c.beginPath();
      c.ellipse(x, y, 24, 15, angle, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#72aa4d';
      c.beginPath();
      c.ellipse(x, y, 21, 11, angle, 0, Math.PI * 2);
      c.fill();
    }
  },
};
