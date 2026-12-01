/**
 * Ground art: a smooth toy-track strip following `geom.ground.top` (densely sampled curves, hills, kickers), dirt below,
 * a dark pit with a hazard-striped floor under every gap, kicker stripes + arrows on kicker ramps, chevrons on the math slope. Legacy `stairs`
 * still draws unit blocks. Geometry comes from `PanelGeometry`; looks come from registered textures (art/textures.ts)
 * composited into a few baked chunk canvases (rebuilt only when the geometry changes or a painted PNG arrives).
 * Never a live Graphics.
 */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry, Pt } from '../../core/types';
import { STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntSource, stuntTexture } from '../paint/painted';
import { crestsIn, kickerIn } from './spans';
import { chunks, clipPolyline, extendPolyline, monotone, offsetPolyline, risers, stairPolyline, subtractRanges, treads, walkPolyline, yOnPolyline } from './geom';

type Obj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible;

/** Ground polyline for drawing: the supplied top, extended flat to [l, r], stair treads synthesized when needed. */
export function drawnTop(geom: PanelGeometry, l: number, r: number): Pt[] {
  const top = extendPolyline(geom.ground.top, l, r);
  if (geom.style !== 'stairs') return top;
  let out = top;
  for (const s of geom.segments) {
    const n = Math.round(Math.abs(s.h1 - s.h0));
    if (s.kind !== 'math' || n === 0 || risers(out, s.x0, s.x1) === n) continue;
    const y0 = geom.groundY - s.h0 * geom.unitPx, y1 = geom.groundY - s.h1 * geom.unitPx;
    out = [...out.filter((p) => p.x < s.x0 - 0.5), ...stairPolyline(s.x0, s.x1, y0, y1, n), ...out.filter((p) => p.x > s.x1 + 0.5)];
  }
  return out;
}

/** True where x is inside one of the [a, b] ranges. */
const within = (x: number, ranges: readonly (readonly [number, number])[]): boolean => ranges.some(([a, b]) => x >= a && x <= b);

export class GroundArt {
  private static readonly byScene = new WeakMap<Phaser.Scene, Set<GroundArt>>();
  private objs: Obj[] = [];
  private farBank: Obj[] = [];
  private texKeys: string[] = [];
  private n = 0;
  private geom?: PanelGeometry;

  constructor(private scene: Phaser.Scene, private id: string) {}

  build(geom: PanelGeometry): void {
    this.clear();
    const s = this.scene, A = STUNT_ART, T = A.stripThick;
    this.geom = geom;
    // The preceding panel owns the shared pit. Start this panel at touchdown.
    const l = geom.handover ? geom.ground.top[0].x : geom.entryWallX - A.groundOvershootLeft;
    const landingX = geom.ground.gaps.find(([a]) => a === geom.gate?.lipX)?.[1];
    const r = geom.exitWallX + geom.wallThick + A.groundOvershootRight;
    const top = drawnTop(geom, l, r);
    const ranges = subtractRanges(l, r, geom.ground.gaps);
    const mathSegs = geom.segments.filter((g) => g.kind === 'math');
    const stairs = geom.style === 'stairs';
    const stairSpans: [number, number][] = stairs ? mathSegs.map((m) => [m.x0 - 1, m.x1 + 1]) : [];
    const treadList = stairs ? mathSegs.flatMap((g) => treads(top, g.x0, g.x1)) : [];
    const kicks = geom.stunts.kicks.map((k) => [k.x0, k.x1] as [number, number]);
    // Dressed feature shapes read back from the ground itself: kicker ramps (striped like the gap kicker) and whoop crests (checker).
    const crests: [number, number][] = [];
    for (const seg of geom.segments) {
      if (seg.kind !== 'feature') continue;
      if (seg.feature === 'kicker') { const k = kickerIn(geom, seg); if (k) kicks.push([k.x0, k.x1]); }
      if (seg.feature === 'bumps') for (const c of crestsIn(geom, seg)) crests.push([c.x0, c.x1]);
    }
    const mathSpans = mathSegs.map((m) => [m.x0, m.x1] as [number, number]);
    const dirt = stuntSource(s, K.ground.dirt), strip = stuntSource(s, K.ground.strip);
    const stepA = stuntSource(s, K.step.a), stepB = stuntSource(s, K.step.b);
    const chevron = stuntSource(s, K.ramp.chevron), arrow = stuntSource(s, K.kicker.arrow);
    const bandTop = geom.groundY + 24, deepY = geom.groundY + A.groundDepth;
    const sw = (strip as HTMLCanvasElement | HTMLImageElement).width || 128, sh = (strip as HTMLCanvasElement | HTMLImageElement).height || 48;

    // One continuous walk along the whole track: slices of the strip texture and chevron / arrow spots.
    const mono = monotone(top);
    const walk = walkPolyline(mono, A.stripSlice).filter((p) => !within(p.x, geom.ground.gaps as readonly [number, number][]) && !within(p.x, stairSpans));
    const marks = walkPolyline(mono, A.chevronEvery).filter((p, i, all) => {
      if (within(p.x, geom.ground.gaps as readonly [number, number][]) || within(p.x, stairSpans)) return false;
      const nx = all[i + 1] ?? p;
      void nx;
      return true;
    });

    for (const [ra, rb] of ranges) {
      const firstObj = this.objs.length;
      for (const [a, b] of chunks(ra, rb, A.groundChunkW)) {
        // Preserve a small overlap between chunks, but never let the final
        // chunk spill into the adjacent pit.
        const chunkEnd = Math.min(rb, b + 2);
        const pts = clipPolyline(top, a, chunkEnd);
        const minY = Math.min(...pts.map((p) => p.y)) - T - 24;
        const w = chunkEnd - a, h = Math.ceil(bandTop - minY);
        if (h <= 0 || w <= 0) continue;
        const key = `stunt:gchunk:${this.id}:${this.n++}`;
        const tex = s.textures.createCanvas(key, w, h);
        if (!tex) continue;
        this.texKeys.push(key);
        const g = tex.getContext();
        g.translate(-a, -minY);
        // dirt body
        const dirtPat = g.createPattern(dirt, 'repeat');
        g.beginPath(); g.moveTo(a, bandTop + 4); pts.forEach((p) => g.lineTo(p.x, p.y)); g.lineTo(chunkEnd, bandTop + 4); g.closePath();
        g.fillStyle = dirtPat ?? '#9a6a3f'; g.fill();
        // soft shadow under the strip
        g.save(); g.clip();
        const under = offsetPolyline(pts, T + 10);
        g.beginPath(); under.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.lineWidth = 26; g.lineJoin = 'round'; g.strokeStyle = 'rgba(40,20,5,0.22)'; g.stroke();
        g.restore();
        // stair blocks (legacy)
        treadList.forEach((t, i) => g.drawImage(i % 2 ? stepB : stepA, t.x0, t.y, t.x1 - t.x0 + 1, geom.unitPx));
        // track strip: a base stroke (hides the hairlines between slices) + slices of the strip texture along the curve
        const nearly = pts.filter((p) => !within(p.x, stairSpans));
        if (!stairs && nearly.length > 1) {
          const mid = offsetPolyline(nearly, T / 2);
          g.beginPath(); mid.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
          g.lineWidth = T - 3; g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = '#c76a00'; g.stroke();
        }
        for (const p of walk) {
          if (p.x < a - 14 || p.x > b + 16) continue;
          const sx = Math.floor(p.s / A.stripSlice) * A.stripSlice % sw;
          g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
          g.drawImage(strip, sx, 0, Math.min(A.stripSlice, sw - sx), sh, 0, 0, A.stripSlice + 1.6, T);
          g.restore();
        }
        // stairs leave the straight bits of the strip along flat runs (handled by `walk`), nothing more to do
        // kicker ramps: red / white stripes across the strip + bold outlines
        for (const [kx0, kx1] of kicks) {
          if (kx1 < a - 40 || kx0 > b + 40) continue;
          const kp = clipPolyline(top, kx0, kx1);
          const stripes = walkPolyline(kp, A.kickStripe);
          stripes.forEach((p, i) => {
            if (p.x < a - 40 || p.x > b + 40) return;
            g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(A.kickStripe * 0.5, 0); g.lineTo(A.kickStripe * 0.5 - T * 0.45, T); g.lineTo(-T * 0.45, T); g.closePath();
            g.fillStyle = i % 2 ? '#ffffff' : '#ff4d4d'; g.fill();
            g.restore();
          });
          for (const d of [0, T]) {
            const edge = offsetPolyline(kp, d);
            g.beginPath(); edge.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
            g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#1b1b3a'; g.stroke();
          }
        }
        // whoop crests: black / white checker across the strip (two rows)
        for (const [cx0, cx1] of crests) {
          if (cx1 < a - 40 || cx0 > b + 40) continue;
          const cp = clipPolyline(top, cx0, cx1);
          const cell = A.checkerCell;
          walkPolyline(cp, cell).forEach((p, i) => {
            if (p.x < a - 40 || p.x > b + 40) return;
            g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
            for (let row = 0; row < 2; row++) {
              g.fillStyle = (i + row) % 2 ? '#ffffff' : '#1b1b3a';
              g.fillRect(0, row * T / 2, cell + 1, T / 2);
            }
            g.restore();
          });
          for (const d of [0, T]) {
            const edge = offsetPolyline(cp, d);
            g.beginPath(); edge.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
            g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#1b1b3a'; g.stroke();
          }
        }
        // chevrons painted in the dirt: kicker arrows (bold) and slope chevrons on the math ramp
        for (const m of marks) {
          if (m.x < a - 20 || m.x > b + 20) continue;
          const onKick = within(m.x, kicks);
          const onSlope = !stairs && within(m.x, mathSpans) && Math.abs(Math.tan(m.ang)) > 0.07;
          if (!onKick && !onSlope) continue;
          const im = onKick ? arrow : chevron;
          const iw = onKick ? 66 : 38, ih = iw / 2;
          g.save(); g.translate(m.x, m.y); g.rotate(m.ang);
          g.drawImage(im, -iw / 2, T + 12, iw, ih);
          g.restore();
        }
        tex.refresh();
        this.addImage(key, a, minY, DEPTH.ground);
      }
      this.addTile(K.ground.dirt, ra, bandTop, rb - ra, deepY - bandTop, ra, bandTop, DEPTH.ground);
      if (ra === landingX) this.farBank = this.objs.slice(firstObj);
    }
    // pits under gaps: dark void well below the lower lip, with a dirt floor, outlined cliffs on both sides
    for (const [ga, gb] of geom.ground.gaps) {
      const yA = yOnPolyline(top, ga), yB = yOnPolyline(top, gb);
      const floor = geom.groundY + A.pitDepth, voidTop = Math.max(yA, yB);
      this.addTile(K.ground.dirt, ga, floor, gb - ga, deepY - floor, ga, floor, DEPTH.ground);
      this.addVoid(ga, voidTop, gb - ga, floor - voidTop);
      // cliff edges: each from its own lip down to the pit floor (not past it)
      this.addRect(ga - 4, yA - 2, 8, floor - yA + 2, DEPTH.ground + 1);
      this.addRect(gb - 4, yB - 2, 8, floor - yB + 2, DEPTH.ground + 1);
      // hazard-striped pit floor (reads "don't fall in" without any scary look)
      this.addTile(K.trans.hazard, ga, floor - A.trans.hazardPx, gb - ga, A.trans.hazardPx, ga, floor - A.trans.hazardPx, DEPTH.ground + 1);
      this.addRect(ga, floor - A.trans.hazardPx - 4, gb - ga, 4, DEPTH.ground + 1);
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
    this.registerAdjacency();
  }

  /** Dark gradient behind the pit: transparent at the lip level, near-ink at the floor. */
  private addVoid(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    const key = `stunt:gvoid:${this.id}`;
    if (!this.scene.textures.exists(key)) {
      const t = this.scene.textures.createCanvas(key, 4, 64);
      if (t) {
        this.texKeys.push(key);
        const c = t.getContext(), gr = c.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, 'rgba(27,27,58,0.35)'); gr.addColorStop(1, 'rgba(27,27,58,0.97)');
        c.fillStyle = gr; c.fillRect(0, 0, 4, 64); t.refresh();
      }
    }
    this.objs.push(this.scene.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(w, h).setDepth(DEPTH.ground));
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
    const set = GroundArt.byScene.get(this.scene);
    set?.delete(this);
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.farBank = [];
    this.geom = undefined;
    for (const k of this.texKeys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
    this.texKeys = [];
    if (set) this.refreshAdjacency(set);
  }

  private registerAdjacency(): void {
    let set = GroundArt.byScene.get(this.scene);
    if (!set) { set = new Set(); GroundArt.byScene.set(this.scene, set); }
    set.add(this);
    this.refreshAdjacency(set);
  }

  /** Use the next panel's landing surface when present. Keep the standalone bank for the finish. */
  private refreshAdjacency(set: Set<GroundArt>): void {
    for (const panel of set) {
      const g = panel.geom!;
      let hasNext = false;
      for (const next of set) {
        if (next.geom?.entryWallX === g.nextOriginX && next.geom.groundY === g.groundY) {
          hasNext = true;
          break;
        }
      }
      for (const obj of panel.farBank) obj.setVisible(!hasNext);
    }
  }
  destroy(): void { this.clear(); }
}
