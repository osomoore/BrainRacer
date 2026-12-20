import type { EquationState } from '../logic/equation';
import type { RanchRider } from '../logic/ranch';
import type { Horse } from '../logic/horse';
import type { RidePlayer } from '../shell/types';
import { formatBottomLine } from './hudText';

type Profile = { id: string; name: string; min: number; max: number; url: string };

// Provisional profiles from the art-pick candidate set. Art identity is documented in
// apps/numberranch/art/profiles/README.md; the HUD does not modify the user's picks file.
const profileFiles = import.meta.glob('../art/profiles/*-profile.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const profileMeta: Array<Omit<Profile, 'url'>> = [
  { id: 'button', name: 'Button', min: 1, max: 9 }, { id: 'pippin', name: 'Pippin', min: 1, max: 9 },
  { id: 'biscuit', name: 'Biscuit', min: 1, max: 9 }, { id: 'pepper', name: 'Pepper', min: 1, max: 9 },
  { id: 'mesquite', name: 'Mesquite', min: 10, max: 19 }, { id: 'dapple', name: 'Dapple', min: 10, max: 19 },
  { id: 'marbles', name: 'Marbles', min: 10, max: 19 }, { id: 'sundrop', name: 'Sundrop', min: 10, max: 19 },
  { id: 'copper-kite', name: 'Copper Kite', min: 20, max: 39 }, { id: 'moonbeam', name: 'Moonbeam', min: 20, max: 39 },
  { id: 'clover', name: 'Clover', min: 20, max: 39 }, { id: 'blue-quill', name: 'Blue Quill', min: 20, max: 39 },
  { id: 'rose-comet', name: 'Rose Comet', min: 40, max: 69 }, { id: 'ember-fan', name: 'Ember Fan', min: 40, max: 69 },
  { id: 'silver-sage', name: 'Silver Sage', min: 40, max: 69 }, { id: 'storm-bell', name: 'Storm Bell', min: 40, max: 69 },
  { id: 'thunder-oak', name: 'Thunder Oak', min: 70, max: 109 }, { id: 'velvet-night', name: 'Velvet Night', min: 70, max: 109 },
  { id: 'golden-dune', name: 'Golden Dune', min: 70, max: 109 }, { id: 'frost-banner', name: 'Frost Banner', min: 70, max: 109 },
  { id: 'canyon-king', name: 'Canyon King', min: 110, max: 144 }, { id: 'marigold', name: 'Marigold', min: 110, max: 144 },
  { id: 'pearl-mesa', name: 'Pearl Mesa', min: 110, max: 144 }, { id: 'wildfire', name: 'Wildfire', min: 110, max: 144 },
];
const profiles: Profile[] = profileMeta.flatMap((profile) => {
  const key = Object.keys(profileFiles).find((path) => path.endsWith(`/${profile.id}-profile.png`));
  return key ? [{ ...profile, url: profileFiles[key] }] : [];
});

function profileFor(number: number | null): Profile | undefined {
  if (number === null) return undefined;
  // A subtraction answer of zero uses the smallest horse band.
  const value = Math.max(1, number);
  const band = profiles.filter(({ min, max }) => value >= min && value <= max);
  return band.length ? band[number % band.length] : undefined;
}

function ensureStyle(): void {
  if (document.getElementById('nr-player-hud-style')) return;
  const style = document.createElement('style');
  style.id = 'nr-player-hud-style';
  style.textContent = `
    .nr-hud { position:absolute; inset:0; box-sizing:border-box; padding:calc(14px * var(--nr-scale,1)) calc(16px * var(--nr-scale,1)); color:#fff8df; font:700 16px/1.1 Arial,sans-serif; text-shadow:0 2px 2px #17334a; pointer-events:none; display:flex; flex-direction:column; justify-content:space-between; }
    .nr-hud-top { align-self:flex-end; display:flex; flex-direction:column; align-items:flex-end; gap:calc(4px * var(--nr-scale,1)); }
    .nr-hud-name { font-size:calc(28px * var(--nr-scale,1)); line-height:1.1; white-space:nowrap; }
    .nr-graphics-button.nr-hud-gear { pointer-events:auto; display:block; margin:0; padding:0; background:none; border:none; color:#fff8df; opacity:.35; font-size:calc(30px * var(--nr-scale,1)); line-height:1; cursor:pointer; text-shadow:0 2px 2px #17334a; }
    .nr-graphics-button.nr-hud-gear:hover, .nr-graphics-button.nr-hud-gear:focus-visible { opacity:.7; }
    .nr-hud-bottom { box-sizing:border-box; align-self:flex-start; display:flex; align-items:center; gap:calc(10px * var(--nr-scale,1)); }
    .nr-hud-line { box-sizing:border-box; padding:calc(3px * var(--nr-scale,1)) calc(8px * var(--nr-scale,1)); border-radius:calc(8px * var(--nr-scale,1)); background:rgba(21,52,77,.55); font-size:calc(40px * var(--nr-scale,1)); white-space:nowrap; }
    .nr-caught { position:absolute; left:50%; bottom:calc(66px * var(--nr-scale,1)); transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:calc(4px * var(--nr-scale,1)); pointer-events:none; }
    .nr-caught[hidden] { display:none; }
    .nr-caught img { width:calc(110px * var(--nr-scale,1)); height:calc(64px * var(--nr-scale,1)); object-fit:contain; filter:drop-shadow(0 2px 2px #17334a); }
    .nr-caught img[hidden] { display:none; }
    .nr-status { display:flex; align-items:center; gap:calc(6px * var(--nr-scale,1)); }
    .nr-status[hidden], .nr-town[hidden], .nr-award[hidden] { display:none; }
    .nr-tug { width:min(calc(220px * var(--nr-scale,1)),22vw); height:calc(22px * var(--nr-scale,1)); border:calc(3px * var(--nr-scale,1)) solid #fff0c7; border-radius:calc(14px * var(--nr-scale,1)); overflow:hidden; background:#273449; }
    .nr-tug-fill { width:100%; height:100%; transform:scaleX(0); transform-origin:left center; background:linear-gradient(90deg,#42d392,#a4f07c); transition:transform 80ms linear; }
    .nr-town { display:flex; align-items:center; font-size:calc(32px * var(--nr-scale,1)); white-space:nowrap; }
    .nr-town-arrow { display:inline-block; color:#ffe36e; margin-right:calc(6px * var(--nr-scale,1)); }
    .nr-award { color:#ffe36e; font-size:calc(36px * var(--nr-scale,1)); }
    .nr-touch { inset:0 auto 0 0; width:100%; max-width:none; padding:6px; justify-content:flex-start; gap:5px; overflow:auto; background:rgba(21,52,77,.94); font-size:16px; text-shadow:none; pointer-events:auto; }
    .nr-touch .nr-hud-top { align-self:stretch; align-items:flex-start; padding:10px; border-radius:14px; background:rgba(255,246,222,.1); }
    .nr-touch .nr-hud-name { font-size:20px; line-height:1.2; }
    .nr-touch .nr-hud-gear { font-size:22px; }
    .nr-touch-selected { display:flex; align-items:center; gap:4px; min-height:48px; margin-top:5px; padding:3px; border-radius:8px; background:rgba(255,246,222,.12); }
    .nr-touch-selected[hidden] { display:none; }
    .nr-touch-selected img { width:42%; max-width:76px; height:42px; object-fit:contain; }
    .nr-touch-selected img[hidden] { display:none; }
    .nr-touch-selected strong { display:block; font-size:27px; }
    .nr-touch-selected span { font-size:12px; }
    .nr-touch .nr-hud-bottom { align-self:stretch; flex-direction:column; align-items:stretch; gap:5px; padding:5px; }
    .nr-touch .nr-hud-line { font-size:clamp(16px,6vw,24px); }
    .nr-touch .nr-tug { width:130px; height:18px; border-width:2px; }
    .nr-touch .nr-town { font-size:15px; }
    .nr-touch .nr-caught img { width:76px; height:44px; }
    .nr-touch-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
    .nr-touch-actions button { min-width:0; min-height:44px; padding:5px 2px; color:#fff8df; background:#26392c; border:2px solid #e8c884; border-radius:9px; font:700 clamp(14px,5vw,18px)/1.1 Arial,sans-serif; touch-action:manipulation; }
    .nr-touch-actions button:disabled { opacity:.48; }
    .nr-touch-actions button[hidden] { display:none; }
    .nr-touch-actions button:focus-visible { outline:4px solid #ffe36e; outline-offset:2px; }
  `;
  document.head.append(style);
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

export interface PlayerHud {
  update(rider: RanchRider, capacity: number, townAngle: number | null, selected?: Horse, canLasso?: boolean): void;
  destroy(): void;
}

/** DOM HUD contained by the full-size element corresponding to one split-screen viewport. */
export function makePlayerHud(parent: HTMLElement, player: RidePlayer,
  touch?: { action: (action: 'lasso' | 'pull' | 'release') => void },
  onOpenGraphics?: () => void): PlayerHud {
  ensureStyle();
  const root = node('section', 'nr-hud');
  root.setAttribute('aria-label', `${player.profile.name} game status`);
  const top = node('div', 'nr-hud-top');
  const name = node('div', 'nr-hud-name', player.profile.name);
  top.append(name);
  // Pad players already open the menu with Start (shared/input/padMaps.ts); the gear is only for
  // keyboard/mouse and touch, where there is no other way in (docs/NUMBER_RANCH.md decision 20).
  if (onOpenGraphics && player.device.kind !== 'pad') {
    const gear = document.createElement('button');
    gear.type = 'button';
    gear.className = 'nr-graphics-button nr-hud-gear';
    gear.textContent = '⚙';
    gear.setAttribute('aria-label', `Graphics menu for ${player.profile.name}`);
    gear.addEventListener('click', () => onOpenGraphics());
    top.append(gear);
  }
  const bottom = node('div', 'nr-hud-bottom');
  const line = node('div', 'nr-hud-line');
  const selectedBlock = node('div', 'nr-touch-selected');
  const selectedImage = document.createElement('img');
  selectedImage.alt = '';
  selectedImage.draggable = false;
  selectedImage.hidden = true;
  const selectedText = node('div', '');
  const selectedLabel = node('span', '', 'Nearby horse');
  const selectedNumber = node('strong', '', '—');
  selectedText.append(selectedLabel, selectedNumber);
  selectedBlock.append(selectedImage, selectedText);
  selectedBlock.hidden = !touch;
  selectedLabel.textContent = touch ? 'Tap a horse' : 'Nearby horse';
  const actions = node('div', 'nr-touch-actions');
  const lassoButton = document.createElement('button');
  lassoButton.type = 'button'; lassoButton.textContent = 'Lasso'; lassoButton.setAttribute('aria-label', 'Lasso selected horse');
  const pullButton = document.createElement('button');
  pullButton.type = 'button'; pullButton.textContent = 'Pull'; pullButton.setAttribute('aria-label', 'Pull the roped horse'); pullButton.hidden = true;
  const releaseButton = document.createElement('button');
  releaseButton.type = 'button'; releaseButton.textContent = 'Release'; releaseButton.setAttribute('aria-label', 'Release the roped horse'); releaseButton.hidden = true;
  actions.append(lassoButton, pullButton, releaseButton);
  if (touch) {
    root.classList.add('nr-touch');
    top.append(selectedBlock);
    bottom.append(actions);
    lassoButton.addEventListener('click', () => touch.action('lasso'));
    pullButton.addEventListener('click', () => touch.action('pull'));
    releaseButton.addEventListener('click', () => touch.action('release'));
  }
  bottom.append(line);
  const award = node('span', 'nr-award');
  award.hidden = true;
  const town = node('div', 'nr-town');
  const arrow = node('span', 'nr-town-arrow', '➤');
  const townText = node('span', '', 'TOWN');
  town.append(arrow, townText);
  bottom.append(award, town);
  root.append(top, bottom);
  // The roped horse's portrait, shown only while a tug is in progress — knowing who you caught
  // matters then, not on the always-visible bottom line (docs/NUMBER_RANCH.md decision 20).
  const caught = node('div', 'nr-caught');
  caught.hidden = true;
  const caughtImage = document.createElement('img');
  caughtImage.alt = '';
  caughtImage.draggable = false;
  const status = node('div', 'nr-status');
  const tug = node('div', 'nr-tug');
  const fill = node('div', 'nr-tug-fill');
  tug.append(fill);
  status.append(tug);
  caught.append(caughtImage, status);
  root.append(caught);
  parent.append(root);

  let lastEquation: EquationState | undefined;
  let lastLine = '';
  let lastCapacity = -1;
  let lastScore = -1;
  let lastAwardId: number | null = null;
  let lastTug: number | null | undefined;
  let lastCaughtHorseId: number | null = null;
  let lastTownAngle: number | null | undefined;
  let lastAwardVisible = false;
  let lastTouchHorseId: number | null | undefined;
  let lastTouchRoped: boolean | undefined;
  let lastTouchMode: 'idle' | 'tugging' | 'undo' | undefined;

  return {
    update(rider, capacity, townAngle, selected, canLasso = false) {
      if (touch) {
        const tugging = rider.tug !== null;
        const canUndoCatch = rider.caughtNumbers.length > 0;
        const touchMode = tugging ? 'tugging' : selected ? 'idle' : canUndoCatch ? 'undo' : 'idle';
        if (selected?.id !== lastTouchHorseId) {
          const profile = profileFor(selected?.number ?? null);
          selectedBlock.hidden = false;
          selectedImage.hidden = !selected;
          if (selected) {
            selectedNumber.textContent = String(selected.number);
            selectedImage.alt = profile ? `${profile.name}, horse number ${selected.number}` : `Horse number ${selected.number}`;
            if (profile && selectedImage.src !== profile.url) selectedImage.src = profile.url;
          } else {
            selectedNumber.textContent = '';
            selectedLabel.textContent = 'Tap a horse';
          }
          lastTouchHorseId = selected?.id ?? null;
        }
        if (touchMode !== lastTouchMode) {
          lassoButton.hidden = tugging;
          pullButton.hidden = !tugging;
          releaseButton.hidden = !tugging && !canUndoCatch;
          releaseButton.textContent = tugging ? 'Release' : 'Undo catch';
          releaseButton.setAttribute('aria-label', tugging ? 'Release the roped horse' : 'Undo the last caught horse');
          lastTouchMode = touchMode;
        }
        const canLassoNow = !tugging && !!selected && canLasso;
        if (lassoButton.disabled === canLassoNow) lassoButton.disabled = !canLassoNow;
        if (selected && (selected.ropeOwner !== null) !== lastTouchRoped) {
          selectedLabel.textContent = selected.ropeOwner !== null ? 'Roped horse' : 'Nearby horse';
          lastTouchRoped = selected.ropeOwner !== null;
        }
      }
      const eq: EquationState = rider.equation;
      const equationChanged = eq !== lastEquation;
      const awardId = rider.award?.id ?? null;
      const awardChanged = awardId !== lastAwardId;
      const awardVisible = !!rider.award && rider.award.seconds > 0;
      const scoreChanged = rider.score !== lastScore;
      if (equationChanged || awardChanged || awardVisible !== lastAwardVisible || scoreChanged || capacity !== lastCapacity) {
        const recent = awardVisible ? eq.banked[eq.banked.length - 1] : undefined;
        const shownA = recent && eq.a === null ? recent.a : eq.a;
        const shownB = recent && eq.a === null ? recent.b : eq.b;
        // The answer slot never reveals the live `eq.answer` target while hunting — only a
        // just-banked equation (briefly, alongside the award) shows the completed answer.
        const shownAnswer = recent && eq.a === null ? recent.answer : null;
        const text = formatBottomLine(eq.op, shownA, shownB, shownAnswer, eq.banked.length, capacity, rider.score);
        if (text !== lastLine) { line.textContent = text; lastLine = text; }
        lastEquation = eq;
        lastCapacity = capacity;
        lastScore = rider.score;
      }
      const tugProgress = rider.tug?.progress ?? null;
      if (tugProgress !== lastTug) {
        const tugging = tugProgress !== null;
        status.hidden = !tugging;
        caught.hidden = !tugging;
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, tugProgress ?? 0))})`;
        lastTug = tugProgress;
      }
      const tugging = tugProgress !== null;
      const caughtId = tugging ? selected?.id ?? null : null;
      if (caughtId !== lastCaughtHorseId) {
        if (caughtId !== null && selected) {
          const profile = profileFor(selected.number);
          caughtImage.hidden = !profile;
          if (profile) { caughtImage.src = profile.url; caughtImage.alt = `${profile.name}, horse number ${selected.number}`; }
        } else {
          caughtImage.hidden = true;
        }
        lastCaughtHorseId = caughtId;
      }
      if (townAngle !== lastTownAngle) {
        town.hidden = townAngle === null;
        if (townAngle !== null) arrow.style.transform = `rotate(${townAngle}rad)`;
        lastTownAngle = townAngle;
      }
      if (awardChanged || awardVisible !== lastAwardVisible) {
        award.hidden = !awardVisible;
        if (rider.award) award.textContent = `+${rider.award.points}`;
        lastAwardVisible = awardVisible;
      }
      lastAwardId = awardId;
    },
    destroy() { root.remove(); },
  };
}
