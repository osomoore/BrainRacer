/**
 * Ground art: a smooth toy-track strip following `geom.ground.top` (densely sampled curves, hills, kickers), dirt below,
 * a rounded valley under the gate, hazard-striped floors under trick gaps, kicker stripes + arrows on kicker ramps,
 * chevrons on the math slope. Legacy `stairs`
 * still draws unit blocks. Geometry comes from `PanelGeometry`; looks come from registered textures (art/textures.ts)
 * composited into narrow baked bands (rebuilt when the geometry changes or a painted PNG arrives).
 * The dirt below the bands and under the pits uses cropped images of shared textures.
 * Never a live Graphics.
 */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry, Pt } from '../../core/types';
import { STUNT_ART } from '../../config';
import { K } from '../textures';
import { onStuntPainted, stuntSource, stuntTexture } from '../paint/painted';
import { crestsIn, kickerIn } from './spans';
import { chunks, clipPolyline, extendPolyline, groundBand, monotone, offsetPolyline, risers, stairPolyline, subtractRanges, tiledRect, treads, walkPolyline, yOnPolyline } from './geom';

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

/** Shared sheet large enough to cover the deep soil with a handful of sprites per row. */
function deepTile(scene: Phaser.Scene): string {
  const key = 'stunt:ground-deep-tile';
  if (scene.textures.exists(key)) return key;
  const size = STUNT_ART.groundDeepTile;
  const src = stuntSource(scene, K.ground.deep);
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return stuntTexture(scene, K.ground.deep);
  const draw = (): void => {
    const g = tex.getContext();
    g.clearRect(0, 0, size, size);
    g.fillStyle = g.createPattern(src, 'repeat') ?? '#47301d';
    g.fillRect(0, 0, size, size);
    tex.refresh();
  };
  draw();
  const unsub = onStuntPainted((painted) => { if (painted === K.ground.deep) draw(); });
  scene.game.events.once('destroy', unsub);
  return key;
}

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
    // The preceding panel owns the shared valley. Start this panel at touchdown.
    const l = geom.handover ? geom.ground.top[0].x : geom.entryWallX - A.groundOvershootLeft;
    const landingX = geom.ground.gaps.find(([a]) => a === geom.gate?.lipX)?.[1];
    const r = geom.exitWallX + geom.wallThick + A.groundOvershootRight;
    const top = drawnTop(geom, l, r);
    // Wire pits: the ground stops at the near edge and resumes at the far one, like a gap (the car rides the cable).
    const wirePits = (geom.stunts.wires ?? []).map((w): [number, number] => [w.x0, w.x1]);
    const allGaps: [number, number][] = [...(geom.ground.gaps as [number, number][]), ...wirePits];
    const ranges = subtractRanges(l, r, allGaps);
    const mathSegs = geom.segments.filter((g) => g.kind === 'math');
    const stairs = geom.style === 'stairs';
    const stairSpans: [number, number][] = stairs ? mathSegs.map((m) => [m.x0 - 1, m.x1 + 1]) : [];
    const treadList = stairs ? mathSegs.flatMap((g) => treads(top, g.x0, g.x1)) : [];
    const kicks = geom.stunts.kicks.map((k): [number, number] => [
      k.x1 === geom.gate?.lipX ? Math.max(k.x0, k.x1 - A.gateLipMark) : k.x0, k.x1,
    ]);
    // Dressed feature shapes read back from the ground itself: kicker ramps (striped like the gap kicker) and whoop crests (checker).
    const crests: [number, number][] = [];
    const flipRamps = new Set<number>(); // kicker ranges (by start x) that belong to a flip ramp: purple / white stripes
    for (const seg of geom.segments) {
      if (seg.kind !== 'feature') continue;
      if (seg.feature === 'kicker' || seg.feature === 'flip') { const k = kickerIn(geom, seg); if (k) { kicks.push([k.x0, k.x1]); if (seg.feature === 'flip') flipRamps.add(k.x0); } }
      if (seg.feature === 'bumps') for (const c of crestsIn(geom, seg)) crests.push([c.x0, c.x1]);
    }
    const mathSpans = mathSegs.map((m) => [m.x0, m.x1] as [number, number]);
    const dirt = stuntSource(s, K.ground.dirt), strip = stuntSource(s, K.ground.strip);
    const stepA = stuntSource(s, K.step.a), stepB = stuntSource(s, K.step.b);
    const chevron = stuntSource(s, K.ramp.chevron), arrow = stuntSource(s, K.kicker.arrow);
    const dirtKey = stuntTexture(s, K.ground.dirt);
    const bandCutoff = geom.groundY + 24, deepY = geom.groundY + A.groundDepth;
    const bandBelow = stairs ? Math.max(A.groundBandBelow, geom.unitPx + 4) : A.groundBandBelow;
    const sw = (strip as HTMLCanvasElement | HTMLImageElement).width || 128, sh = (strip as HTMLCanvasElement | HTMLImageElement).height || 48;

    // One continuous walk along the whole track: slices of the strip texture and chevron / arrow spots.
    const mono = monotone(top);
    const walk = walkPolyline(mono, A.stripSlice).filter((p) => !within(p.x, allGaps) && !within(p.x, stairSpans));
    const marks = walkPolyline(mono, A.chevronEvery).filter((p) => !within(p.x, allGaps) && !within(p.x, stairSpans));

    for (const [ra, rb] of ranges) {
      const firstObj = this.objs.length;
      const bands: { key: string; x: number; y: number; w: number; h: number }[] = [];
      // A steep stretch (a landing ramp after a 100-unit drop) makes a tall band: halve its chunk until the canvas stays small.
      const bandH = (a: number, b: number): number => {
        const [lo, hi] = groundBand(clipPolyline(top, a, Math.min(rb, b + 2)), T + 24, bandBelow, bandCutoff);
        return hi - lo;
      };
      const fits = (c: [number, number]): [number, number][] =>
        c[1] - c[0] > 8 && bandH(c[0], c[1]) > A.canvasMaxPx
          ? [...fits([c[0], Math.round((c[0] + c[1]) / 2)]), ...fits([Math.round((c[0] + c[1]) / 2), c[1]])] : [c];
      for (const [a, b] of chunks(ra, rb, A.groundChunkW).flatMap(fits)) {
        // Preserve a small overlap between chunks, but never let the final
        // chunk spill into the adjacent pit.
        const chunkEnd = Math.min(rb, b + 2);
        const pts = clipPolyline(top, a, chunkEnd);
        const padded = clipPolyline(top, Math.max(ra, a - 2 * T), Math.min(rb, chunkEnd + 2 * T));
        const [minY, bottomY] = groundBand(pts, T + 24, bandBelow, bandCutoff);
        this.addTiles(dirtKey, a, bottomY, b - a, deepY - bottomY, DEPTH.ground);
        const w = chunkEnd - a, h = bottomY - minY;
        if (h <= 0 || w <= 0) continue;
        const key = `stunt:gchunk:${this.id}:${this.n++}`;
        const tex = s.textures.createCanvas(key, Math.ceil(w), Math.ceil(h));
        if (!tex) continue;
        this.texKeys.push(key);
        const g = tex.getContext();
        g.translate(-a, -minY);
        // dirt body
        const dirtPat = g.createPattern(dirt, 'repeat');
        g.beginPath();
        g.moveTo(padded[0].x, bottomY + 4);
        padded.forEach((p) => g.lineTo(p.x, p.y));
        g.lineTo(padded[padded.length - 1].x, bottomY + 4);
        g.closePath();
        g.fillStyle = dirtPat ?? '#9a6a3f'; g.fill();
        // soft shadow under the strip
        g.save(); g.clip();
        const under = offsetPolyline(padded, T + 10);
        g.beginPath(); under.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.lineWidth = 26; g.lineJoin = 'round'; g.strokeStyle = 'rgba(40,20,5,0.22)'; g.stroke();
        g.restore();
        // stair blocks (legacy)
        treadList.forEach((t, i) => g.drawImage(i % 2 ? stepB : stepA, t.x0, t.y, t.x1 - t.x0 + 1, geom.unitPx));
        // track strip: a base stroke (hides the hairlines between slices) + slices of the strip texture along the curve
        const nearly = padded.filter((p) => !within(p.x, stairSpans));
        if (!stairs && nearly.length > 1) {
          const mid = offsetPolyline(nearly, T / 2);
          g.beginPath(); mid.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
          g.lineWidth = T - 3; g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = '#c76a00'; g.stroke();
        }
        for (const p of walk) {
          if (p.x < a - T - A.stripSlice || p.x > chunkEnd + T) continue;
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
            g.fillStyle = i % 2 ? '#ffffff' : flipRamps.has(kx0) ? '#be4bdb' : '#ff4d4d'; g.fill();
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
          if (m.x < a - A.groundBandBelow || m.x > chunkEnd + A.groundBandBelow) continue;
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
        bands.push({ key, x: a, y: minY, w, h });
      }
      for (const { key, x, y, w, h } of bands) {
        this.objs.push(s.add.image(x, y, key).setOrigin(0, 0).setCrop(0, 0, w, h).setDepth(DEPTH.ground));
      }
      if (ra === landingX) this.farBank = this.objs.slice(firstObj);
    }
    // pits under gaps: dark void well below the lower lip, with a dirt floor, outlined cliffs on both sides
    for (const [ga, gb] of allGaps) {
      const wp = geom.stunts.wires?.find((q) => q.x0 === ga && q.x1 === gb);
      const yA = yOnPolyline(top, ga), yB = yOnPolyline(top, gb);
      if (ga === geom.gate?.lipX) {
        this.addGateValley(ga, gb, yA, yB, geom.groundY + A.gateChasmDepth, deepY, dirt);
        continue;
      }
      const floor = wp ? wp.baseY + A.wire.pitBelowPx : geom.groundY + A.pitDepth, voidTop = Math.max(yA, yB);
      this.addTiles(dirtKey, ga, floor, gb - ga, deepY - floor, DEPTH.ground);
      this.addVoid(ga, voidTop, gb - ga, floor - voidTop);
      // cliff edges: each from its own lip down to the pit floor (not past it)
      this.addRect(ga - 4, yA - 2, 8, floor - yA + 2, DEPTH.ground + 1);
      this.addRect(gb - 4, yB - 2, 8, floor - yB + 2, DEPTH.ground + 1);
      // hazard-striped pit floor (reads "don't fall in" without any scary look)
      this.addTiles(stuntTexture(s, K.trans.hazard), ga, floor - A.trans.hazardPx, gb - ga, A.trans.hazardPx, DEPTH.ground + 1);
      this.addRect(ga, floor - A.trans.hazardPx - 4, gb - ga, 4, DEPTH.ground + 1);
    }
    // deep soil + soft transition band
    this.addTiles(deepTile(s), l - 1500, deepY, r - l + 3000, 6000, DEPTH.ground);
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

  /** Baked soil below the two track rims, with rounded shoulders and a shaded valley floor. */
  private addGateValley(left: number, right: number, yLeft: number, yRight: number, floor: number, deepY: number,
    dirt: CanvasImageSource): void {
    const width = right - left;
    const top = Math.min(yLeft, yRight);
    // Bands of at most canvasMaxPx rows: a drop from 100 units makes the valley 8000 px deep, past the GPU texture limit.
    const depth = Math.ceil(deepY - top), band = STUNT_ART.canvasMaxPx;
    const a = yLeft - top, b = yRight - top, bottom = floor - top;
    const mid = width / 2;
    for (let off = 0, n = 0; off < depth; off += band, n++) {
      const h = Math.min(band, depth - off), key = `stunt:gvalley:${this.id}:${n}`;
      const tex = this.scene.textures.createCanvas(key, Math.ceil(width), h);
      if (!tex) return;
      this.texKeys.push(key);
      const g = tex.getContext();
      g.translate(0, -off);
      g.beginPath();
      g.moveTo(0, a);
      g.bezierCurveTo(mid * 0.45, a, mid * 0.28, bottom, mid, bottom);
      g.bezierCurveTo(width - mid * 0.28, bottom, width - mid * 0.45, b, width, b);
      g.lineTo(width, deepY - top);
      g.lineTo(0, deepY - top);
      g.closePath();
      g.fillStyle = g.createPattern(dirt, 'repeat') ?? '#9a6a3f';
      g.fill();
      const shadow = g.createLinearGradient(0, 0, width, 0);
      shadow.addColorStop(0, 'rgba(44,28,29,0)');
      shadow.addColorStop(0.5, 'rgba(44,28,29,0.78)');
      shadow.addColorStop(1, 'rgba(44,28,29,0)');
      g.fillStyle = shadow;
      g.fill();
      tex.refresh();
      this.objs.push(this.scene.add.image(left, top + off, key).setOrigin(0, 0)
        .setCrop(0, 0, width, h).setDepth(DEPTH.ground));
    }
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

  private addTiles(key: string, x: number, y: number, w: number, h: number, depth: number): void {
    const frame = this.scene.textures.getFrame(key);
    for (const tile of tiledRect(x, y, w, h, frame.width, frame.height)) {
      const img = this.scene.add.image(tile.x - tile.u, tile.y - tile.v, key).setOrigin(0, 0).setDepth(depth);
      this.objs.push(img.setCrop(tile.u, tile.v, tile.w, tile.h));
    }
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
