import { Vector3, type OrthographicCamera } from 'three';
import { wildHorseLook } from '../art/horseLooks';
import { PASTURE_VIEW } from '../config';
import type { Horse } from '../logic/horse';

type Rect = { x: number; y: number; width: number; height: number };
type HorseHit = { horse: Horse; x: number; y: number; radius: number; pane?: Rect; badge?: Rect };

export class HorseLabels {
  private readonly paint: CanvasRenderingContext2D | null;
  private readonly point = new Vector3();
  private readonly hits: HorseHit[] = [];
  private readonly occupied: Rect[] = [];
  private readonly widths = new Map<number, number>();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly mobile: boolean) {
    this.paint = canvas.getContext('2d');
  }

  draw(camera: OrthographicCamera, horses: readonly Horse[], modelHeight: number,
    selected: readonly (Horse | undefined)[], show: boolean, groundAt?: (x: number, y: number) => number,
    visible?: (horse: Horse) => boolean, eligible?: (horse: Horse) => boolean,
    pane: Rect = { x: 0, y: 0, width: this.canvas.width, height: this.canvas.height }, first = true): void {
    const { canvas, paint, point, hits, occupied } = this;
    const { width, height } = pane;
    const font = this.mobile ? 14 : 17;
    const badgeHeight = font + 4;
    const pixelsPerUnit = width / (camera.right - camera.left) / PASTURE_VIEW.units;
    if (first) { paint?.clearRect(0, 0, canvas.width, canvas.height); hits.length = 0; }
    occupied.length = 0;
    let count = hits.length;
    const start = count;
    for (const horse of horses) {
      if (visible && !visible(horse)) continue;
      const i = count++;
      const horseHeight = modelHeight * wildHorseLook(horse.number).height * horse.radius * 2 / PASTURE_VIEW.units;
      point.set(horse.x / PASTURE_VIEW.units, (groundAt?.(horse.x, horse.y) ?? 0) / PASTURE_VIEW.units + horseHeight * 0.55, horse.y / PASTURE_VIEW.units).project(camera);
      const hit = hits[i] ?? (hits[i] = { horse, x: 0, y: 0, radius: 0 });
      hit.horse = horse;
      hit.pane = pane;
      hit.x = pane.x + (point.x + 1) * width / 2;
      hit.y = pane.y + (1 - point.y) * height / 2;
      hit.radius = horse.radius * pixelsPerUnit;
      hit.badge = undefined;
    }
    hits.length = count;
    if (!show || !paint) return;
    paint.save();
    paint.beginPath(); paint.rect(pane.x, pane.y, width, height); paint.clip();
    paint.font = 'bold ' + font + 'px system-ui';
    paint.textAlign = 'center';
    paint.textBaseline = 'middle';
    const paintBadge = (hit: HorseHit, player: number) => {
      const { horse, x, y, radius } = hit;
      if (x < pane.x || x > pane.x + width || y < pane.y || y > pane.y + height) return;
      let badgeWidth = this.widths.get(horse.number);
      const text = String(horse.number);
      if (badgeWidth === undefined) {
        badgeWidth = Math.ceil(paint.measureText(text).width) + 8;
        this.widths.set(horse.number, badgeWidth);
      }
      const above = y - radius - badgeHeight - 2;
      const badge = { x: x - badgeWidth / 2, y: above >= 1 ? above : y + radius + 2,
        width: badgeWidth, height: badgeHeight };
      if (badge.x < pane.x || badge.x + badge.width > pane.x + width || badge.y + badge.height > pane.y + height) return;
      if (occupied.some(other => badge.x < other.x + other.width + 2 && badge.x + badge.width + 2 > other.x
        && badge.y < other.y + other.height + 2 && badge.y + badge.height + 2 > other.y)) return;
      occupied.push(badge);
      hit.badge = badge;
      const muted = player < 0 && eligible && !eligible(horse);
      paint.fillStyle = player >= 0 ? '#' + PASTURE_VIEW.riderColors[player].toString(16)
        : muted ? '#5a5749' : '#19271e';
      paint.fillRect(badge.x, badge.y, badge.width, badge.height);
      paint.fillStyle = player >= 0 ? '#19271e' : '#fff8df';
      paint.fillText(text, x, badge.y + badge.height / 2);
    };
    selected.forEach((horse, player) => {
      const hit = horse && hits.slice(start).find(entry => entry.horse === horse);
      if (hit && !hit.badge) paintBadge(hit, player);
    });
    for (const hit of hits.slice(start)) if (!selected.includes(hit.horse)) paintBadge(hit, -1);
    paint.restore();
  }

  pick(x: number, y: number): Horse | undefined {
    let nearest: Horse | undefined;
    let distance = Infinity;
    for (const hit of this.hits) {
      if (hit.pane && (x < hit.pane.x || x >= hit.pane.x + hit.pane.width || y < hit.pane.y || y >= hit.pane.y + hit.pane.height)) continue;
      const badge = hit.badge;
      if (badge && x >= badge.x && x <= badge.x + badge.width && y >= badge.y && y <= badge.y + badge.height) {
        return hit.horse;
      }
      const squared = (x - hit.x) ** 2 + (y - hit.y) ** 2;
      if (squared < distance && squared <= Math.max(16, hit.radius + 5) ** 2) {
        nearest = hit.horse;
        distance = squared;
      }
    }
    return nearest;
  }
}
