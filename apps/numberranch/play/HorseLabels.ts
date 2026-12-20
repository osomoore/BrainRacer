import { Vector3, type Camera } from 'three';
import { wildHorseLook } from '../art/horseLooks';
import { NUMBERRANCH, PASTURE_VIEW } from '../config';
import type { Horse } from '../logic/horse';

export class HorseLabels {
  private readonly paint: CanvasRenderingContext2D | null;
  private readonly point = new Vector3();
  private readonly occupied: { x: number; y: number; width: number }[] = [];
  private readonly widths = new Map<number, number>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.paint = canvas.getContext('2d');
  }

  clear(): void {
    this.paint?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(camera: Camera, left: number, width: number, horses: readonly Horse[],
    modelHeight: number, priority: Horse | undefined, player: number): void {
    const { paint, point, occupied } = this;
    if (!paint) return;
    const height = this.canvas.height;
    const font = NUMBERRANCH.minTextPx;
    const badgeHeight = font + 8;
    occupied.length = 0;
    paint.save();
    paint.beginPath();
    paint.rect(left, 0, width, height);
    paint.clip();
    paint.font = `bold ${font}px system-ui`;
    paint.textAlign = 'center';
    paint.textBaseline = 'middle';
    const label = (horse: Horse, selected: boolean) => {
      const horseHeight = modelHeight * wildHorseLook(horse.number, horse.id).height * horse.radius * 2 / PASTURE_VIEW.units;
      point.set(horse.x / PASTURE_VIEW.units, horseHeight + 0.22, horse.y / PASTURE_VIEW.units).project(camera);
      const x = left + (point.x + 1) * width / 2;
      const y = (1 - point.y) * height / 2;
      if (x < left || x > left + width || y < 0 || y > height) return;
      const text = String(horse.number);
      let badgeWidth = this.widths.get(horse.number);
      if (badgeWidth === undefined) {
        badgeWidth = Math.ceil(paint.measureText(text).width) + 16;
        this.widths.set(horse.number, badgeWidth);
      }
      if (x - badgeWidth / 2 < left || x + badgeWidth / 2 > left + width ||
          y < badgeHeight / 2 || y > height - badgeHeight / 2) return;
      if (occupied.some(other => Math.abs(other.x - x) < (other.width + badgeWidth) / 2 + 4
          && Math.abs(other.y - y) < badgeHeight + 4)) return;
      occupied.push({ x, y, width: badgeWidth });
      paint.fillStyle = selected ? '#' + PASTURE_VIEW.riderColors[player].toString(16) : '#19271e';
      paint.fillRect(x - badgeWidth / 2, y - badgeHeight / 2, badgeWidth, badgeHeight);
      paint.fillStyle = selected ? '#19271e' : '#fff8df';
      paint.fillText(text, x, y);
    };
    if (priority) label(priority, true);
    for (const horse of horses) if (horse !== priority) label(horse, false);
    paint.restore();
  }
}
