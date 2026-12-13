import { circ, ell, fl, line, ol, poly, spec } from '../../common/draw';
import type { SideStage } from '../../common/side';

export function danceLight() {
  return spec('faery:ball:spotlight', 548, 776, (g) => {
    const beam = g.createLinearGradient(0, 18, 0, 708);
    beam.addColorStop(0, '#fff2ae00');
    beam.addColorStop(0.42, '#ffe69d22');
    beam.addColorStop(1, '#fff1ae63');
    g.beginPath();
    poly([[251, 16], [296, 16], [532, 714], [16, 714]])(g);
    g.fillStyle = beam;
    g.fill();
    const pool = g.createRadialGradient(274, 716, 14, 274, 716, 256);
    pool.addColorStop(0, '#fff3b7bc');
    pool.addColorStop(0.6, '#ffe99d7c');
    pool.addColorStop(1, '#ffdc7e00');
    g.beginPath();
    ell(274, 716, 255, 46)(g);
    g.fillStyle = pool;
    g.fill();
  }, 274, 716);
}

export function danceRug() {
  return spec('faery:ball:dance-rug', 596, 154, (g) => {
    ol(g, '#804463', ell(298, 76, 288, 66), 5);
    ol(g, '#a95676', ell(298, 75, 267, 53), 3);
    for (const [x, y] of [[69, 76], [298, 30], [527, 76], [298, 120]]) {
      fl(g, '#efba78', poly([[x - 16, y], [x, y - 5], [x + 16, y], [x, y + 5]]));
    }
  }, 298, 76);
}

export function palaceShutter() {
  return spec('faery:ball:shutter', 224, 344, (g) => {
    const door = (c: CanvasRenderingContext2D) => {
      c.moveTo(8, 337); c.lineTo(8, 104); c.quadraticCurveTo(8, 4, 112, 4);
      c.quadraticCurveTo(216, 4, 216, 104); c.lineTo(216, 337); c.closePath();
    };
    ol(g, '#715378', door, 5);
    g.save();
    g.beginPath(); door(g); g.clip();
    for (const x of [38, 74, 112, 150, 186]) line(g, x, 9, x, 340, x === 112 ? 6 : 3, '#513a61');
    line(g, 4, 242, 220, 242, 7, '#d6aa6e');
    g.restore();
    ol(g, '#f0c882', circ(95, 217, 7), 3);
    ol(g, '#f0c882', circ(129, 217, 7), 3);
  }, 112, 4);
}

export function palaceClock(stage: SideStage, x: number, y: number) {
  const scene = stage.scene;
  const root = stage.add('front', scene.add.container(x, y)).setName('faery-palace-clock');
  const face = spec('faery:ball:clock', 162, 162, (g) => {
    ol(g, '#d58b57', circ(81, 81, 75), 7);
    ol(g, '#ffedbd', circ(81, 81, 62), 4);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 - Math.PI / 2;
      const r = i % 3 === 0 ? 44 : 50;
      line(g, 81 + Math.cos(angle) * r, 81 + Math.sin(angle) * r,
        81 + 54 * Math.cos(angle), 81 + 54 * Math.sin(angle), i % 3 === 0 ? 5 : 3, '#5a4160');
    }
    fl(g, '#d88951', circ(81, 81, 7));
  }, 81, 81);
  const hand = (length: number, width: number, color: number) =>
    scene.add.rectangle(0, 0, width, length, color).setOrigin(0.5, 1);
  const hour = hand(34, 9, 0x705067);
  const minute = hand(52, 6, 0x3f3157);
  root.add([stage.put('front', face, 0, 0), hour, minute]);
  const setTime = (progress: number) => {
    hour.setAngle(-16 * (1 - progress));
    minute.setAngle(-155 * (1 - progress));
  };
  setTime(0);
  return setTime;
}
