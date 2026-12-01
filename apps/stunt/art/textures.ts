/**
 * Stunt art registry (pure: no Phaser, no DOM). Every texture the stunt art bakes is a named job here, so the ComfyUI
 * paint pass can repaint it and drop the PNG in `public/art/stunt/` without code changes (see docs/STUNT.md,
 * "Painted track art"). Art code only ever asks for textures through `K` / `stuntTexture` (art/paint/painted.ts).
 *  - `shape`: a fixed-size piece drawn by code; the paint pass can repaint over it.
 *  - `tile`: seamless texture repeated by the art (ground, strip, wallpaper...).
 *  - `prompt`: prompt-only art (skies); the code drawing is just the fallback.
 * Geometry (where pieces go, ruler ticks, numbers, ramp label text) stays in code on top of the textures.
 */
import type { ThemeId } from '../core/types';
import { drawCone, drawFlag, drawFlipPole, drawFlipSign, drawWirePost, drawWireSpan, drawHoopBack, drawHoopFront, drawLoopBack, drawLoopFront, drawBunting, drawMudBody, drawPadArrow, drawPadBase, drawPadMat, drawSign, drawSnowBack, drawSnowFront, drawWaterBody, drawWaterWave, HOOP_TEX, LOOP_TEX } from './paint/drawFeatures';
import { drawFinishBanner } from './paint/drawFinish';
import * as P from './paint/drawPanel';
import { FAR_SIZE, PROP_NAMES, PROP_SIZE, SKY_SIZE, SKY_TILED, THEME_IDS, drawFar, drawProps, drawSky } from './paint/drawThemes';
import type { DrawFn } from './paint/kit';

export type ArtKind = 'shape' | 'prompt' | 'tile';

export interface StuntArtJob {
  /** `stunt:<group>:<name>`; also the key in public/art/stunt/manifest.json. */
  key: string;
  group: string;
  /** File stem for exported shapes / painted PNGs. */
  file: string;
  kind: ArtKind;
  /** Texture size in pixels (the painted PNG must have exactly this size). */
  w: number;
  h: number;
  prompt: string;
  negative: string;
  /** Code drawing (also the fallback when nothing is painted). */
  draw: DrawFn;
}

export const STUNT_STYLE = 'cute cartoon toy-track game asset, Matchbox toy stunt track look, thick dark navy outline, bold saturated flat colors with soft cel shading and a glossy highlight, for kids, clean sharp edges, no text, no letters, no people';
export const STUNT_NEGATIVE = 'realistic, photo, scary, blood, text, letters, numbers, watermark, blurry, noisy, people, faces';

const jobs: StuntArtJob[] = [];
const add = (group: string, name: string, kind: ArtKind, w: number, h: number, subject: string, draw: DrawFn): string => {
  const key = `stunt:${group}:${name}`;
  jobs.push({ key, group, file: key.slice(6).replace(/:/g, '_'), kind, w, h, prompt: `${subject}, ${STUNT_STYLE}${kind === 'tile' ? ', seamless tileable texture' : ''}`, negative: STUNT_NEGATIVE, draw });
  return key;
};

// ---- panel pieces
const wall = {
  entryA: add('wall', 'entryA', 'shape', 96, 128, 'blue toy building block with a round stud, front view', P.drawWallEntryA),
  entryB: add('wall', 'entryB', 'shape', 96, 128, 'light blue toy building block with a round stud, front view', P.drawWallEntryB),
  exitA: add('wall', 'exitA', 'shape', 96, 128, 'red toy building block with a round stud, front view', P.drawWallExitA),
  exitB: add('wall', 'exitB', 'shape', 96, 128, 'light red toy building block with a round stud, front view', P.drawWallExitB),
  base: add('wall', 'base', 'tile', 96, 128, 'dark purple stone wall below ground, vertical tile', P.drawWallBase),
  cap: add('wall', 'cap', 'shape', 112, 48, 'golden toy block wall cap, front view', P.drawWallCap),
};
const opening = {
  frame: add('opening', 'frame', 'shape', 128, 32, 'one thin yellow and black hazard striped horizontal bar, used for the sill and the lintel of a gate', P.drawOpeningFrame),
  ringBack: add('opening', 'ringBack', 'shape', P.RING_TEX.w, P.RING_TEX.h, 'back half of a big round target ring with red and white stripes and a glowing yellow middle, side view', P.drawRingBack),
  ringFront: add('opening', 'ringFront', 'shape', P.RING_TEX.w, P.RING_TEX.h, 'near half of a big round target ring with red and white stripes, side view', P.drawRingFront),
  glow: add('opening', 'glow', 'shape', 128, 240, 'glowing yellow rectangular outline, empty middle', P.drawOpeningGlow),
};
const ground = {
  dirt: add('ground', 'dirt', 'tile', 256, 256, 'brown cartoon dirt with pebbles', P.drawGroundDirt),
  deep: add('ground', 'deep', 'tile', 64, 64, 'dark brown deep soil', P.drawGroundDeep),
  strip: add('ground', 'strip', 'tile', 128, 48, 'orange toy race track strip seen from the side, light edge stripe on top, dashed middle line', P.drawGroundStrip),
};
const step = {
  a: add('step', 'a', 'shape', 128, 96, 'yellow toy stair block with a white dot', P.drawStepA),
  b: add('step', 'b', 'shape', 128, 96, 'blue toy stair block with a white dot', P.drawStepB),
};
const ramp = { chevron: add('ramp', 'chevron', 'shape', 64, 48, 'cream colored chevron arrow pointing right painted on a ramp', P.drawRampChevron) };
const kicker = { arrow: add('kicker', 'arrow', 'shape', 96, 48, 'red double chevron arrow pointing right painted on a jump kicker', P.drawKickerArrow) };
const badge = {
  plate: add('badge', 'plate', 'shape', 128, 96, 'yellow rounded sign plate, empty', P.drawBadgePlate),
  opening: add('badge', 'opening', 'shape', 128, 96, 'green rounded sign plate, empty', P.drawBadgeOpening),
  start: add('badge', 'start', 'shape', 128, 96, 'blue rounded sign plate, empty', P.drawBadgeStart),
  tailStart: add('badge', 'tailStart', 'shape', 48, 40, 'small blue pointer triangle pointing down', P.drawBadgeTailStart),
  glow: add('badge', 'glow', 'shape', 128, 96, 'glowing yellow rounded rectangle outline, empty middle', P.drawBadgeGlow),
  tail: add('badge', 'tail', 'shape', 48, 40, 'small green pointer triangle pointing down', P.drawBadgeTail),
};
const trans = {
  chevron: add('trans', 'chevron', 'shape', 96, 64, 'big yellow speed chevron arrow pointing right, glossy', P.drawTransChevron),
  boostMat: add('trans', 'boostMat', 'shape', 192, 40, 'bright lime green speed booster strip lying on a toy race track with dark chevrons', P.drawBoostMat),
  cannonBarrel: add('trans', 'cannonBarrel', 'shape', 200, 90, 'toy circus cannon barrel pointing right, steel blue with yellow bands and an orange muzzle ring', P.drawCannonBarrel),
  cannonBase: add('trans', 'cannonBase', 'shape', 130, 90, 'red wooden cannon carriage with one big yellow wheel, side view', P.drawCannonBase),
  hazard: add('trans', 'hazard', 'tile', 64, 32, 'yellow and black diagonal hazard stripes', P.drawHazard),
};
const fx = {
  puff: add('fx', 'puff', 'shape', 64, 64, 'soft white dust puff', P.drawFxPuff),
  crumb: add('fx', 'crumb', 'shape', 32, 32, 'tiny white toy block crumb', P.drawFxCrumb),
  star: add('fx', 'star', 'shape', 64, 64, 'white sparkle star', P.drawFxStar),
  flake: add('fx', 'flake', 'shape', 32, 32, 'soft white snow flake', P.drawFxFlake),
  drop: add('fx', 'drop', 'shape', 32, 48, 'white water droplet', P.drawFxDrop),
  blob: add('fx', 'blob', 'shape', 48, 48, 'white splat blob', P.drawFxBlob),
  streak: add('fx', 'streak', 'shape', 96, 16, 'white speed streak line', P.drawFxStreak),
  paper: add('fx', 'paper', 'shape', 24, 16, 'tiny white confetti paper strip', P.drawFxPaper),
  ring: add('fx', 'ring', 'shape', 128, 64, 'white ripple ring seen from the side', P.drawFxRing),
};

// ---- features
const feat = {
  loopBack: add('loop', 'back', 'shape', LOOP_TEX.w, LOOP_TEX.h, 'toy loop-the-loop track piece, back half with glass tube interior', drawLoopBack),
  loopFront: add('loop', 'front', 'shape', LOOP_TEX.w, LOOP_TEX.h, 'transparent glass tube front of a toy loop-the-loop, glossy highlights', drawLoopFront),
  snowBack: add('snow', 'back', 'shape', 480, 150, 'tall fluffy snow drift', drawSnowBack),
  snowFront: add('snow', 'front', 'shape', 480, 110, 'low fluffy snow drift front', drawSnowFront),
  waterBody: add('water', 'body', 'tile', 128, 128, 'translucent blue water with soft light streaks and bubbles', drawWaterBody),
  waterWave: add('water', 'wave', 'tile', 128, 24, 'row of white wave crests on a transparent background', drawWaterWave),
  mudBody: add('mud', 'body', 'tile', 128, 128, 'glossy brown mud with swirls and bubbles', drawMudBody),
  hoopBack: add('hoops', 'back', 'shape', HOOP_TEX.w, HOOP_TEX.h, 'colorful circus jump hoop with star burst rim, side view', drawHoopBack),
  hoopFront: add('hoops', 'front', 'shape', HOOP_TEX.w, HOOP_TEX.h, 'near half of a colorful circus hoop with stars', drawHoopFront),
  padBase: add('bounce', 'base', 'shape', 192, 80, 'toy trampoline spring box sunk into a race track, three silver coil springs inside a dark box with an orange rim', drawPadBase),
  padMat: add('bounce', 'mat', 'shape', 192, 28, 'low red bouncy trampoline dome with yellow stripes, side view', drawPadMat),
  flipSign: add('flip', 'sign', 'shape', 128, 160, 'round purple road sign on a post with a white circular backflip arrow', drawFlipSign),
  flipPole: add('flip', 'pole', 'shape', 48, 192, 'tall purple and white striped pole with a yellow star on top', drawFlipPole),
  wirePost: add('wire', 'post', 'shape', 40, 160, 'red and white striped post with a yellow ring hook on top, side view', drawWirePost),
  wireSpan: add('wire', 'span', 'tile', 64, 12, 'thin steel cable segment, horizontal, dark outline', drawWireSpan),
  padArrow: add('bounce', 'arrow', 'shape', 56, 56, 'yellow double chevron arrow pointing up', drawPadArrow),
};
const deco = {
  bunting: add('deco', 'bunting', 'shape', 128, 56, 'one section of party bunting: a sagging string with three colorful triangle flags', drawBunting),
  flag: add('deco', 'flag', 'shape', 64, 128, 'red and yellow pennant flag on a white pole with a small round base', drawFlag),
  cone: add('deco', 'cone', 'shape', 64, 64, 'orange traffic cone with a white band', drawCone),
  finish: add('deco', 'finish', 'shape', 768, 384, 'checkered flag finish arch over a toy race track: two red and white striped posts and a black and white checkered banner reading FINISH', drawFinishBanner),
  sign: add('deco', 'sign', 'shape', 96, 128, 'blue road sign on a post with a big white arrow pointing right', drawSign),
};

// ---- backdrops
const sky = {} as Record<ThemeId, string>;
const far = {} as Record<ThemeId, string>;
const props = {} as Record<ThemeId, string[]>;
const THEME_WORDS: Record<ThemeId, string> = {
  toyroom: 'kids toy room wallpaper', desert: 'sunny desert sky', snowpeak: 'snowy mountain sky', beach: 'sunny beach sky', night: 'night sky with soft purple glow',
};
const FAR_WORDS: Record<ThemeId, string> = {
  toyroom: 'wooden shelf with toy blocks', desert: 'orange desert mesas', snowpeak: 'snowy blue mountains', beach: 'blue sea with white waves', night: 'dark purple hills at night',
};
const PROP_WORDS: Record<ThemeId, readonly string[]> = {
  toyroom: ['blue toy block', 'red toy ball', 'yellow balloon'], desert: ['cactus', 'rock', 'sun'], snowpeak: ['pine tree', 'snowman', 'cloud'],
  beach: ['palm tree', 'beach umbrella', 'cloud'], night: ['cloud', 'stars', 'crescent moon'],
};
for (const t of THEME_IDS) {
  const [sw, sh] = SKY_SIZE[t];
  sky[t] = add(`backdrop:${t}`, 'sky', SKY_TILED[t] ? 'tile' : 'prompt', sw, sh, THEME_WORDS[t], drawSky[t]);
  far[t] = add(`backdrop:${t}`, 'far', 'tile', FAR_SIZE[0], FAR_SIZE[1], FAR_WORDS[t], drawFar[t]);
  props[t] = PROP_NAMES.map((n, i) => add(`prop:${t}`, n, 'shape', PROP_SIZE, PROP_SIZE, PROP_WORDS[t][i], drawProps[t][i]));
}

/** Every key the art code may use. */
export const K = { wall, opening, ground, step, ramp, kicker, badge, trans, fx, feat, deco, sky, far, props } as const;

export function allStuntArtJobs(): readonly StuntArtJob[] { return jobs; }
const byKey = new Map(jobs.map((j) => [j.key, j]));
export function stuntJob(key: string): StuntArtJob | undefined { return byKey.get(key); }
