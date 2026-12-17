/**
 * Song is an invisible aspect: nothing about it changes the faery's body, so every Song swatch would be the
 * same picture. Each song gets its own icon instead, and the station preview floats notes above her.
 */
import type Phaser from 'phaser';
import type { Fx, FxKind } from '../../run/common/fx';
import { bakeKey, circ, ell, fl, line, ol, poly, type Ctx2D } from '../../run/common/draw';

/** A small flat note, outlined, used as a decoration beside the dominant object. */
function smallNote(g: Ctx2D, x: number, y: number, scale: number, color: string, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(scale, scale);
  ol(g, color, ell(0, 9, 4.6, 3.4, -0.4), 2);
  fl(g, color, (c) => { c.rect(4, -13, 2.6, 23); });
  ol(g, color, poly([[6.6, -13], [15, -8], [6.6, -3]]), 2);
  g.restore();
}

/** Icon for `song.morning`: an alarm clock, bells ringing. */
function drawMorning(g: Ctx2D): void {
  const cx = 44, cy = 58;
  // Main body first; the twin bells and feet are drawn after so they peek out past its rim.
  ol(g, '#ffd23f', circ(cx, cy, 27), 4);
  fl(g, '#fff6dd', circ(cx, cy, 20));
  for (const [x, y] of [[22, 27], [66, 27]] as const) ol(g, '#ffd23f', circ(x, y, 10), 3.5);
  for (const [x, y] of [[29, 87], [59, 87]] as const) ol(g, '#ffd23f', circ(x, y, 7), 3);
  // Ring knob on top centre, over the bells' seam.
  ol(g, '#ffd23f', circ(cx, 23, 5), 3);
  // Clock hands.
  line(g, cx, cy, cx, cy - 13, 3.2, '#1b1b3a');
  line(g, cx, cy, cx + 11, cy + 2, 3.2, '#1b1b3a');
  fl(g, '#1b1b3a', circ(cx, cy, 2.2));
  // "Brrring" lines off the top right bell.
  for (const [x0, y0, x1, y1] of [[78, 16, 90, 8], [83, 26, 95, 23], [77, 36, 88, 39]] as const) {
    line(g, x0, y0, x1, y1, 2.6, '#1b1b3a');
  }
  smallNote(g, 84, 74, 0.9, '#2b8cff', 0.12);
  smallNote(g, 92, 90, 0.65, '#ff7eb6', -0.1);
}

/** Icon for `song.love`: a heart. */
function drawLove(g: Ctx2D): void {
  ol(g, '#ff5f82', (c) => {
    c.moveTo(50, 86);
    c.bezierCurveTo(6, 58, 16, 18, 50, 38);
    c.bezierCurveTo(84, 18, 94, 58, 50, 86);
    c.closePath();
  }, 4);
  fl(g, 'rgba(255,255,255,0.5)', (c) => { c.ellipse(33, 38, 6, 9, -0.5, 0, Math.PI * 2); });
  smallNote(g, 82, 68, 0.95, '#a35cff', 0.12);
  smallNote(g, 90, 86, 0.7, '#2b8cff', -0.1);
}

/** Icon for `song.lullaby`: a crescent moon. */
function drawLullaby(g: Ctx2D): void {
  ol(g, '#fff1cc', (c) => {
    c.arc(44, 50, 26, Math.PI * 0.62, Math.PI * 1.62, false);
    c.arc(55, 42, 22, Math.PI * 1.58, Math.PI * 0.58, true);
    c.closePath();
  }, 4);
  for (const [x, y, r] of [[78, 26, 3.4], [88, 44, 2.4]] as const) ol(g, '#fff1cc', circ(x, y, r), 2.4);
  smallNote(g, 82, 72, 0.9, '#7eb6ff', 0.12);
  smallNote(g, 90, 90, 0.68, '#a35cff', -0.1);
}

/** Icon for `song.wish`: a shooting star. */
function drawWish(g: Ctx2D): void {
  const pts: [number, number][] = [];
  const cx = 56, cy = 42;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 9 : 22;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  // Trail first, so the star sits on top of it.
  for (const [x0, y0, x1, y1, w] of [[10, 86, 40, 56, 7], [20, 92, 46, 62, 4.5]] as const) {
    line(g, x0, y0, x1, y1, w, '#ffd23f');
  }
  ol(g, '#ffd23f', poly(pts), 3.5);
  smallNote(g, 20, 34, 0.85, '#ff7eb6', 0.12);
  smallNote(g, 10, 52, 0.65, '#2b8cff', -0.1);
}

/** Icon for `song.working`: a hammer. */
function drawWorking(g: Ctx2D): void {
  g.save();
  g.translate(44, 54);
  g.rotate(-0.55);
  ol(g, '#c98a4b', (c) => { c.rect(-5, -4, 10, 54); }, 3.5);
  ol(g, '#aab2bd', (c) => { c.rect(-24, -28, 48, 26); }, 4);
  fl(g, '#ced5de', (c) => { c.rect(-24, -28, 48, 8); });
  g.restore();
  smallNote(g, 84, 70, 0.9, '#2fb84f', 0.12);
  smallNote(g, 92, 88, 0.68, '#ff7eb6', -0.1);
}

/** Icon for `song.humming`: a single plain musical note, drawn big. */
function drawHumming(g: Ctx2D): void {
  smallNote(g, 30, 32, 3.1, '#2b8cff');
  smallNote(g, 84, 76, 0.85, '#a35cff', 0.12);
  smallNote(g, 92, 92, 0.6, '#ff7eb6', -0.1);
}

const ICONS: Record<string, (g: Ctx2D) => void> = {
  'song.morning': drawMorning,
  'song.love': drawLove,
  'song.lullaby': drawLullaby,
  'song.wish': drawWish,
  'song.working': drawWorking,
  'song.humming': drawHumming,
};

/** Drawn swatch for a song, or null to fall back to a render of the model. */
export function songSwatchTexture(scene: Phaser.Scene, variant: string, size: number): string | null {
  const draw = ICONS[variant];
  if (!draw) return null;
  return bakeKey(scene, `faery:songArt:${variant}:${size}`, size, size, (g) => {
    g.save();
    g.scale(size / 100, size / 100);
    draw(g);
    g.restore();
  });
}

/** The particle preset that floats above the faery while this song is equipped. */
export function songFxKind(variant: string): FxKind {
  return variant === 'song.love' ? 'hearts' : 'notes';
}

// --- Room ambience: notes (or hearts) mixed with the song's own theme symbol -----------------------------
//
// Should move to config.ts (WS_ROOM_FX) alongside the element ambience tunables it sits next to; kept local
// here only because this file's scope doesn't include config.ts.

/** ms between plain note/heart emissions: gentle ambience, not a flood (she's just humming, not performing). */
export const SONG_NOTE_FREQUENCY_MS = 1300;

/** ms between appearances of the song's own theme symbol: long enough that it reads as "every so often"
 * among the notes, not as a second, equally-weighted stream. */
export const SONG_SYMBOL_PERIOD_MS = 6200;

/** Baked size (px) for the floating theme-symbol texture: smaller than the station swatch icon, so it reads
 * as ambient decoration drifting past rather than a sign to read. */
export const SONG_SYMBOL_BAKE_SIZE = 56;

/** Display scale for the theme symbol at the moment it appears (it then shrinks slightly as it rises/fades,
 * matching the plain notes' own start/end scale curve). */
export const SONG_SYMBOL_START_SCALE = 0.85;
export const SONG_SYMBOL_END_SCALE = 0.6;

/** How far the theme symbol drifts up, and how long it takes, once it appears. */
export const SONG_SYMBOL_RISE_PX = 92;
export const SONG_SYMBOL_LIFE_MS = 1500;

/** Deterministic left/right spread for where the symbol appears each time (cosmetic only; cycled rather than
 * randomised so the room reads the same way on every visit — CLAUDE.md rule 4 reserves Math.random for
 * cosmetic jitter, and a fixed cycle already gives enough variety here without needing it). */
export const SONG_SYMBOL_OFFSETS_X: readonly number[] = [-30, 18, 42, -12];

export interface SongFxHandle {
  stop(): void;
}

/**
 * Floats music notes (hearts, for the Love Song) up around her in the workshop room, with her song's own
 * theme symbol (alarm clock / heart / moon / shooting star / hammer / plain note, from the `ICONS` table
 * above) appearing among them every so often. Returns null when no song is equipped, same convention as
 * `startElementFx`/`startWingArcFx` in `screens/room/elementFx.ts`.
 *
 * The plain notes reuse Fx's own 'notes'/'hearts' particle preset (`run/common/fx.ts`). The theme symbol
 * can't go through that preset — its texture is different per song, and the preset table is private (see
 * `elementFx.ts`'s doc note on why that file doesn't reach into it either) — so it is its own small
 * timer-driven sprite: baked once per song via `songSwatchTexture` and faded out on a tween, same visual
 * language (rises, shrinks, fades) as the particle notes it floats among.
 */
export function startSongFx(
  scene: Phaser.Scene,
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  variantId: string | undefined,
): SongFxHandle | null {
  if (!variantId) return null;
  const notes = fx.stream(parent, songFxKind(variantId), null, anchor.x, anchor.y, SONG_NOTE_FREQUENCY_MS);
  const symbolKey = songSwatchTexture(scene, variantId, SONG_SYMBOL_BAKE_SIZE);
  const tweens: Phaser.Tweens.Tween[] = [];
  let tick = 0;
  const timer = symbolKey ? scene.time.addEvent({
    delay: SONG_SYMBOL_PERIOD_MS,
    loop: true,
    callback: () => {
      const dx = SONG_SYMBOL_OFFSETS_X[tick % SONG_SYMBOL_OFFSETS_X.length];
      tick += 1;
      const img = scene.add.image(anchor.x + dx, anchor.y, symbolKey)
        .setScale(SONG_SYMBOL_START_SCALE).setAlpha(0.95);
      parent.add(img);
      const tween = scene.tweens.add({
        targets: img, y: img.y - SONG_SYMBOL_RISE_PX, scale: SONG_SYMBOL_END_SCALE, alpha: 0,
        duration: SONG_SYMBOL_LIFE_MS, ease: 'Sine.easeOut',
        onComplete: () => { img.destroy(); tweens.splice(tweens.indexOf(tween), 1); },
      });
      tweens.push(tween);
    },
  }) : undefined;
  return {
    stop: () => {
      notes.stop();
      timer?.remove(false);
      for (const t of tweens) t.remove();
      tweens.length = 0;
    },
  };
}
