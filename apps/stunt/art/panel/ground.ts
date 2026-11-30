/**
 * Ground art: toy-track strip on top, dirt below, stair blocks / ramp arrows, gaps for jump style.
 * Geometry comes from `PanelGeometry`; looks come from registered textures (art/textures.ts) composited into a few
 * baked chunk canvases (rebuilt only when the geometry changes or a painted PNG arrives). Never a live Graphics.
 */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry, Pt } from '../../core/types';
import { STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntSource, stuntTexture } from '../paint/painted';
import { chunks, clipPolyline, extendPolyline, risers, stairPolyline, subtractRanges, treads } from './geom';

type Obj = Phaser.GameObjects.GameObject;

/** Ground polyline for drawing: the supplied top, extended flat to [l, r], stair treads synthesized when needed. */
export function drawnTop(geom: PanelGeometry, l: number, r: number): Pt[] {
  let top = extendPolyline(geom.ground.top, l, r);
  if (geom.style !== 'stairs') return top;
  for (const s of geom.segments) {
    const n = Math.round(Math.abs(s.h1 - s.h0));
    if (s.kind !== 'math' || n === 0 || risers(top, s.x0, s.x1) === n) continue;
    const y0 = geom.groundY - s.h0 * geom.unitPx, y1 = geom.groundY - s.h1 * geom.unitPx;
    top = [...top.filter((p) => p.x < s.x0 - 0.5), ...stairPolyline(s.x0, s.x1, y0, y1, n), ...top.filter((p) => p.x > s.x1 + 0.5)];
  }
  return top;
}

export class GroundArt {
  private objs: Obj[] = [];
  private texKeys: string[] = [];
  private n = 0;

  constructor(private scene: Phaser.Scene, private id: string) {}

  build(geom: PanelGeometry): void {
    this.clear();
    const s = this.scene, A = STUNT_ART;
    const l = geom.entryWallX - geom.wallThick - A.groundOvershootLeft;
    const r = geom.exitWallX + geom.wallThick + A.groundOvershootRight;
    const top = drawnTop(geom, l, r);
    const ranges = subtractRanges(l, r, geom.ground.gaps);
    const mathSegs = geom.segments.filter((g) => g.kind === 'math');
    const treadList = geom.style === 'stairs' ? mathSegs.flatMap((g) => treads(top, g.x0, g.x1)) : [];
    const slopeKey = geom.style === 'jump' ? K.kicker.arrow : K.ramp.chevron;
    const dirt = stuntSource(s, K.ground.dirt), strip = stuntSource(s, K.ground.strip);
    const stepA = stuntSource(s, K.step.a), stepB = stuntSource(s, K.step.b), slope = stuntSource(s, slopeKey);
    const bandTop = geom.groundY + 24, deepY = geom.groundY + A.groundDepth;

    for (const [ra, rb] of ranges) {
      for (const [a, b] of chunks(ra, rb, A.groundChunkW)) {
        const pts = clipPolyline(top, a, b);
        const minY = Math.min(...pts.map((p) => p.y)) - 14;
        const w = b - a, h = Math.ceil(bandTop - minY);
        if (h <= 0 || w <= 0) continue;
        const key = `stunt:gchunk:${this.id}:${this.n++}`;
        const tex = s.textures.createCanvas(key, w, h);
        if (!tex) continue;
        this.texKeys.push(key);
        const g = tex.getContext();
        g.translate(-a, -minY);
        const dirtPat = g.createPattern(dirt, 'repeat');
        // dirt body
        g.beginPath(); g.moveTo(a, bandTop + 4); pts.forEach((p) => g.lineTo(p.x, p.y)); g.lineTo(b, bandTop + 4); g.closePath();
        g.fillStyle = dirtPat ?? '#9a6a3f'; g.fill();
        // stair blocks
        treadList.forEach((t, i) => g.drawImage(i % 2 ? stepB : stepA, t.x0, t.y, t.x1 - t.x0 + 1, geom.unitPx));
        // track strip along every non-stair segment; arrows on slopes inside the math range
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1], p1 = pts[i], dx = p1.x - p0.x, dy = p1.y - p0.y, len = Math.hypot(dx, dy);
          if (len < 2 || Math.abs(dx) < 2) continue;
          const inStairs = treadList.some((t) => p0.x >= t.x0 - 1 && p1.x <= t.x1 + 1) || (geom.style === 'stairs' && mathSegs.some((m) => p0.x >= m.x0 - 1 && p1.x <= m.x1 + 1));
          if (inStairs) continue;
          const ang = Math.atan2(dy, dx);
          g.save(); g.translate(p0.x, p0.y); g.rotate(ang);
          const stripPat = g.createPattern(strip, 'repeat');
          if (stripPat) { stripPat.setTransform(new DOMMatrix().scale(A.stripThick / 48)); g.fillStyle = stripPat; g.fillRect(-1, 0, len + 2, A.stripThick); }
          if (Math.abs(dy) > 6 && mathSegs.some((m) => p0.x >= m.x0 - 1 && p1.x <= m.x1 + 1)) {
            for (let d = 70; d < len - 40; d += 150) g.drawImage(slope, d - 26, A.stripThick + 14, 52, 39);
          }
          g.restore();
        }
        tex.refresh();
        this.addImage(key, a, minY, DEPTH.ground);
        // dirt below the chunk (tile sprite, world-aligned pattern) + side outlines at gap edges
      }
      this.addTile(K.ground.dirt, ra, bandTop, rb - ra, deepY - bandTop, ra, bandTop, DEPTH.ground);
    }
    // pits under gaps (jump style): a floor well below the track
    for (const [ga, gb] of geom.ground.gaps) {
      const floor = geom.groundY + A.pitDepth;
      this.addTile(K.ground.dirt, ga, floor, gb - ga, deepY - floor, ga, floor, DEPTH.ground);
      this.addRect(ga - 3, Math.min(...clipPolyline(top, ga, ga).map((p) => p.y)), 6, deepY - 20, DEPTH.ground + 1);
      this.addRect(gb - 3, Math.min(...clipPolyline(top, gb, gb).map((p) => p.y)), 6, deepY - 20, DEPTH.ground + 1);
    }
    // deep soil + soft transition band
    this.addTile(K.ground.deep, l - 1500, deepY, r - l + 3000, 6000, l - 1500, deepY, DEPTH.ground);
    const gk = `stunt:gband:${this.id}`;
    const gt = s.textures.createCanvas(gk, 4, 64);
    if (gt) {
      this.texKeys.push(gk);
      const gc = gt.getContext(), gr = gc.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(71,48,29,0)'); gr.addColorStop(1, 'rgba(71,48,29,1)');
      gc.fillStyle = gr; gc.fillRect(0, 0, 4, 64); gt.refresh();
      const im = s.add.image(l - 1500, deepY - 64, gk).setOrigin(0, 0).setDisplaySize(r - l + 3000, 64).setDepth(DEPTH.ground + 1);
      this.objs.push(im);
    }
  }

  private addImage(key: string, x: number, y: number, depth: number): void {
    this.objs.push(this.scene.add.image(x, y, key).setOrigin(0, 0).setDepth(depth));
  }
  private addTile(key: string, x: number, y: number, w: number, h: number, tx: number, ty: number, depth: number): void {
    const t = this.scene.add.tileSprite(x, y, w, h, stuntTexture(this.scene, key)).setOrigin(0, 0).setDepth(depth);
    t.tilePositionX = tx; t.tilePositionY = ty;
    this.objs.push(t);
  }
  private addRect(x: number, y: number, w: number, h: number, depth: number): void {
    this.objs.push(this.scene.add.rectangle(x, y, w, h, 0x1b1b3a).setOrigin(0, 0).setDepth(depth));
  }

  private clear(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    for (const k of this.texKeys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
    this.texKeys = [];
  }
  destroy(): void { this.clear(); }
}
