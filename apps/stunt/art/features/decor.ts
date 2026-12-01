/**
 * Track decorations (pure placement + small Phaser builders): warning flags and cones at gaps, themed roadside props
 * on hills and dips. Everything is a registered texture (K.deco, K.props). Props sit BEHIND the track strip so the car
 * drives in front of them; they never change the geometry.
 */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry, Segment, ThemeId } from '../../core/types';
import { stuntTexture } from '../paint/painted';
import { mulberry32, yOnPolyline } from '../panel/geom';
import { K } from '../textures';

export const BACK_DEPTH = DEPTH.ground + 5;
const PROP_SIZE = 160;
/** Where the prop drawings stand: the foot is ~92 % down the texture. */
const PROP_FOOT = 0.92;

export interface DecoSpot { kind: 'flag' | 'cone' | 'sign'; x: number; y: number; flip?: boolean; /** Size factor (default 1). */ scale?: number }

/** Flags and cones around a gap [a, b]: on the lip, and on the landing side. Pure. */
export function gapSpots(geom: PanelGeometry, a: number, b: number): DecoSpot[] {
  const top = geom.ground.top;
  const at = (x: number): number => yOnPolyline(top, x);
  return [
    { kind: 'flag', x: a - 26, y: at(a - 26) },
    { kind: 'cone', x: a - 78, y: at(a - 78) },
    { kind: 'cone', x: b + 36, y: at(b + 36) },
    { kind: 'flag', x: b + 84, y: at(b + 84), flip: true },
  ];
}

/** Gaps of a panel, optionally limited to a segment's x range. */
export function gapsIn(geom: PanelGeometry, seg?: Segment): [number, number][] {
  return geom.ground.gaps.filter(([a, b]) => !seg || (a >= seg.x0 - 1 && b <= seg.x1 + 1)) as [number, number][];
}

export function placeSpots(scene: Phaser.Scene, spots: readonly DecoSpot[], depth = BACK_DEPTH): Phaser.GameObjects.Image[] {
  const A = STUNT_ART;
  return spots.map((s) => {
    const key = stuntTexture(scene, s.kind === 'flag' ? K.deco.flag : s.kind === 'cone' ? K.deco.cone : K.deco.sign);
    const px = s.kind === 'flag' ? A.flagPx : s.kind === 'cone' ? A.conePx : A.signPx;
    const im = scene.add.image(s.x, s.y + 4, key).setOrigin(s.kind === 'flag' ? 11 / 64 : 0.5, 1).setDepth(depth);
    im.setScale((px * (s.scale ?? 1)) / im.height);
    if (s.flip) im.setFlipX(true).setOrigin(s.kind === 'flag' ? 1 - 11 / 64 : 0.5, 1);
    if (s.kind === 'flag') im.setData('flutter', [im.scaleX, (s.x * 0.013) % 6.28, s.flip ? -1 : 1]);
    return im;
  });
}

/** Themed props for a hill/dip segment: x positions (fractions of the segment) and which prop (0/1). Pure. */
export function propSpots(seg: Segment, seed: number): { x: number; pick: 0 | 1; scale: number }[] {
  const rnd = mulberry32(seed * 977 + Math.round(seg.x0));
  const n = 3;
  const [lo, hi] = STUNT_ART.propScale;
  return Array.from({ length: n }, (_, i) => ({
    x: seg.x0 + (seg.x1 - seg.x0) * (0.14 + (0.72 * (i + 0.2 + rnd() * 0.6)) / n),
    pick: ((i + Math.floor(rnd() * 2)) % 2) as 0 | 1,
    scale: lo + rnd() * (hi - lo),
  }));
}

/** Theme props (cactus, pine, palm, toy blocks...) standing behind the track on hills and dips, flags on the crest. */
export function buildHillDecor(scene: Phaser.Scene, geom: PanelGeometry, theme: ThemeId, seed: number): { destroy(): void } {
  const objs: Phaser.GameObjects.Image[] = [];
  const top = geom.ground.top;
  geom.segments.forEach((seg, si) => {
    if (seg.kind !== 'feature' || (seg.feature !== 'hill' && seg.feature !== 'dip')) return;
    for (const p of propSpots(seg, seed + si)) {
      const key = stuntTexture(scene, K.props[theme === 'night' ? 'desert' : theme][p.pick]);
      const y = yOnPolyline(top, p.x) + STUNT_ART.stripThick * 0.6;
      objs.push(scene.add.image(p.x, y, key).setOrigin(0.5, PROP_FOOT).setScale(p.scale * (PROP_SIZE * 0.9) / PROP_SIZE).setDepth(DEPTH.ground - 1));
    }
  });
  return { destroy() { objs.forEach((o) => o.destroy()); } };
}

/** Wave every tagged flag (pole stays put: the origin is at the pole). `t` in seconds. */
export function flutterFlags(imgs: readonly Phaser.GameObjects.Image[], t: number): void {
  const A = STUNT_ART.party;
  for (const im of imgs) {
    const d = im.getData('flutter') as [number, number, number] | undefined;
    if (!d || !im.active) continue;
    im.scaleX = Math.abs(d[0]) * (1 + A.flutterAmp * Math.sin(t * A.flutter + d[1]));
    im.setAngle(1.5 * Math.sin(t * A.flutter * 0.7 + d[1]));
  }
}
