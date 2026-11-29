/** Store artwork preview and export. Open workshop.html?dev=StoreArt in Vite. */
import Phaser from 'phaser';
import { workshopName } from '../../../shared/brand';
import { FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { buildRig } from '../art';
import { Q } from '../art/bake';
import { startPaintedArt } from '../art/paint/painted';
import type { Model } from '../core/types';

// Chosen Dino Lab build from native/art/chosen-dino-reference.png.
const MASCOT = {
  color: 'color.blue',
  head: 'head.horned',
  teeth: 'teeth.flat',
  claws: 'claws.small',
  legs: 'legs.short',
  move: 'move.crawl',
  tail: 'tail.spiked',
  body: 'body.sail',
  size: 'size.medium',
  extra: 'extra.feathers',
} satisfies Model;

function canvas(w: number, h: number, alpha = true): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { alpha })!;
  g.imageSmoothingQuality = 'high';
  return g;
}

/** Measure the actual silhouette. Rig texture bounds include transparent baking margins. */
function trim(source: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = source;
  const scan = canvas(w, h);
  scan.drawImage(source, 0, 0);
  const { data } = scan.getImageData(0, 0, w, h);
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = y;
    }
  }
  if (right < 0 || left === 0 || top === 0 || right === w - 1 || bottom === h - 1) {
    throw new Error('The mascot render is empty or touches the capture edge.');
  }
  const cropped = canvas(right - left + 1, bottom - top + 1);
  cropped.drawImage(source, -left, -top);
  return cropped.canvas;
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.fillStyle = '#26325729';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function icon(dino: HTMLCanvasElement, size: number, transparent: boolean, closeup: boolean): HTMLCanvasElement {
  // Compose at 512, then resize the small listing icon in one high-quality pass.
  const g = canvas(512, 512);
  if (!transparent) {
    const bg = g.createRadialGradient(242, 208, 60, 256, 236, 352);
    bg.addColorStop(0, '#effff1');
    bg.addColorStop(0.66, '#b4e5dc');
    bg.addColorStop(1, '#86c8ca');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
  }
  // The close-up zooms into the front half of the full rig. The canvas clips the body at its edges.
  const w = closeup ? 1024 : 448;
  const h = w * dino.height / dino.width;
  const left = closeup ? -544 : (512 - w) / 2;
  const top = closeup ? 34 : (512 - h) / 2;
  if (!transparent && !closeup) shadow(g, 265, top + h + 1, 148, 12);
  g.drawImage(dino, left, top, w, h);
  if (size === 512) return g.canvas;
  const small = canvas(size, size);
  small.drawImage(g.canvas, 0, 0, size, size);
  return small.canvas;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

function labBackdrop(g: CanvasRenderingContext2D, extraHeight: number): void {
  const wall = g.createLinearGradient(0, 0, 1024, 380);
  wall.addColorStop(0, '#d9f5e6');
  wall.addColorStop(1, '#a7dcd4');
  g.fillStyle = wall;
  g.fillRect(0, -extraHeight, 1024, 373 + extraHeight);
  for (let x = 0; x < 1024; x += 64) {
    g.fillStyle = '#389d9b22';
    g.fillRect(x, 244 + (x % 128 === 0 ? 0 : 64), 64, 64);
  }
  g.fillStyle = '#67b9b6';
  g.fillRect(0, 364, 1024, 9);
  g.fillStyle = '#e9e1f9';
  g.fillRect(0, 373, 1024, 127 + extraHeight);
  for (let x = 0; x < 1024; x += 64) {
    g.fillStyle = '#dcd0f1';
    g.fillRect(x, 373 + (x % 128 === 0 ? 0 : 64), 64, 64);
  }
  // Rounded viewing window and bio-juice tanks echo the workshop room.
  roundRect(g, 508, 101, 450, 265, 39, '#478c9850');
  roundRect(g, 508, 91, 450, 265, 39, '#f0fff7');
  roundRect(g, 517, 100, 432, 247, 31, '#203365');
  for (const [x, y, r] of [[544, 131, 4], [625, 123, 3], [901, 137, 5], [919, 312, 3], [564, 318, 4]]) {
    roundRect(g, x, y, r * 2, r * 2, r, '#d7e8ff9c');
  }
  for (const [x, y] of [[33, 120], [139, 75]]) {
    roundRect(g, x - 6, y + 136, 54, 16, 5, '#6895a0');
    roundRect(g, x, y, 42, 142, 19, '#6eafb2');
    roundRect(g, x + 4, y + 5, 34, 131, 15, '#dbf6ee');
    roundRect(g, x + 7, y + 53, 28, 80, 12, '#80dca7');
    roundRect(g, x + 11, y + 16, 5, 94, 3, '#f1fff8a0');
    roundRect(g, x + 11, y - 8, 20, 15, 5, '#75a3ad');
  }
}

function promo(dino: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const g = canvas(w, h, false);
  g.scale(w / 1024, w / 1024);
  // The TV version has a taller aspect ratio. Extend the backdrop and center the same composition.
  const logicalHeight = h * 1024 / w;
  const inset = (logicalHeight - 500) / 2;
  g.translate(0, inset);
  labBackdrop(g, inset);
  const dinoW = 435;
  const dinoH = dinoW * dino.height / dino.width;
  shadow(g, 300, 392, 157, 15);
  g.drawImage(dino, 67, 386 - dinoH, dinoW, dinoH);
  // Keep the two rows centered on the sign and size both to fit the wider line.
  const lastSpace = workshopName.lastIndexOf(' ');
  const lines = lastSpace > 0 ? [workshopName.slice(0, lastSpace), workshopName.slice(lastSpace + 1)] : [workshopName];
  const maxFontSize = 88;
  g.font = `bold ${maxFontSize}px ${FONT_HEAD}`;
  const widest = Math.max(...lines.map(line => g.measureText(line).width));
  const fontSize = Math.min(maxFontSize, Math.floor(maxFontSize * 380 / widest));
  g.font = `bold ${fontSize}px ${FONT_HEAD}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.strokeStyle = MENU.navyHex;
  g.lineJoin = 'round';
  g.lineWidth = 11;
  g.fillStyle = MENU.yellow;
  lines.forEach((line, index) => {
    const baseline = 224 + fontSize * (0.34 + index - (lines.length - 1) / 2);
    g.strokeText(line, 733, baseline);
    g.fillText(line, 733, baseline);
  });
  return g.canvas;
}

function encode(c: HTMLCanvasElement): string {
  return c.toDataURL('image/png').split(',')[1];
}

declare global {
  interface Window {
    __storeArt?: () => Record<string, string>;
  }
}

export default class StoreArt extends Phaser.Scene {
  constructor() { super('StoreArt'); }

  async create(): Promise<void> {
    await startPaintedArt();
    const rig = buildRig(this, 'dino', MASCOT, 'side');
    rig.root.setPosition(1000, 730).setScale(Q * 1.5);
    this.tweens.pauseAll();
    const frame = await new Promise<HTMLCanvasElement>((resolve) => {
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => resolve(this.game.canvas));
    });
    const full = trim(frame);
    window.__storeArt = () => {
      const result: Record<string, string> = {};
      for (const [name, closeup] of [['A-fullbody', false], ['B-closeup', true]] as const) {
        for (const size of [512, 114]) {
          for (const transparent of [false, true]) {
            const suffix = transparent ? '-transparent' : '';
            result[`icon-${name}-${size}${suffix}.png`] = encode(icon(full, size, transparent, closeup));
          }
        }
      }
      result['promo-1024x500.png'] = encode(promo(full, 1024, 500));
      result['tv-banner-candidate-320x180.png'] = encode(promo(full, 320, 180));
      return result;
    };
  }
}
