import { corralFull, type EquationState } from '../logic/equation';
import type { RanchRider } from '../logic/ranch';
import type { Horse } from '../logic/horse';
import type { RidePlayer } from '../shell/types';
import { formatBottomLine } from './hudText';

import { horseName } from '../art/horseLooks';

function ensureStyle(): void {
  if (document.getElementById('nr-player-hud-style')) return;
  const style = document.createElement('style');
  style.id = 'nr-player-hud-style';
  style.textContent = `
    .nr-hud { position:absolute; inset:0; box-sizing:border-box; padding:calc(14px * var(--nr-scale,1)) calc(16px * var(--nr-scale,1)); color:#fff8df; font:700 16px/1.1 Arial,sans-serif; text-shadow:0 2px 2px #17334a; pointer-events:none; display:flex; flex-direction:column; justify-content:space-between; }
    .nr-hud[hidden] { display:none; }
    .nr-hud-top { align-self:flex-end; display:flex; flex-direction:column; align-items:flex-end; gap:calc(4px * var(--nr-scale,1)); }
    .nr-hud-name { font-size:calc(28px * var(--nr-scale,1)); line-height:1.1; white-space:nowrap; }
    .nr-graphics-button.nr-hud-gear { pointer-events:auto; display:block; margin:0; padding:0; background:none; border:none; color:#fff8df; opacity:.35; font-size:calc(30px * var(--nr-scale,1)); line-height:1; cursor:pointer; text-shadow:0 2px 2px #17334a; }
    .nr-graphics-button.nr-hud-gear:hover, .nr-graphics-button.nr-hud-gear:focus-visible { opacity:.7; }
    .nr-hud-town-button { pointer-events:auto; padding:6px 12px; border:2px solid #e8c884; border-radius:9px; background:#26392c; color:#fff8df; font:inherit; font-size:calc(24px * var(--nr-scale,1)); cursor:pointer; }
    .nr-touch .nr-hud-town-button { font-size:18px; min-height:44px; }
    .nr-hud-bottom { box-sizing:border-box; align-self:flex-start; display:flex; align-items:center; gap:calc(10px * var(--nr-scale,1)); }
    .nr-hud-line { box-sizing:border-box; padding:calc(3px * var(--nr-scale,1)) calc(8px * var(--nr-scale,1)); border-radius:calc(8px * var(--nr-scale,1)); background:rgba(21,52,77,.55); font-size:calc(40px * var(--nr-scale,1)); white-space:nowrap; }
    .nr-tug[hidden], .nr-town[hidden], .nr-award[hidden] { display:none; }
    .nr-tug { width:min(calc(220px * var(--nr-scale,1)),22vw); height:calc(22px * var(--nr-scale,1)); border:calc(3px * var(--nr-scale,1)) solid #fff0c7; border-radius:calc(14px * var(--nr-scale,1)); overflow:hidden; background:#273449; }
    .nr-tug-fill { width:100%; height:100%; transform:scaleX(0); transform-origin:left center; background:linear-gradient(90deg,#42d392,#a4f07c); transition:transform 80ms linear; }
    .nr-stamina { position:absolute; right:calc(18px * var(--nr-scale,1)); bottom:calc(66px * var(--nr-scale,1)); width:calc(96px * var(--nr-scale,1)); height:calc(10px * var(--nr-scale,1)); border:2px solid #fff0c7; border-radius:10px; overflow:hidden; background:#273449; }
    .nr-stamina[data-gallop="true"] { border-color:#ffcf55; box-shadow:0 0 7px #ffcf55; }
    .nr-stamina-fill { height:100%; transform:scaleX(1); transform-origin:left; background:linear-gradient(90deg,#e6a83f,#a4f07c); }
    .nr-release-ring { position:absolute; right:calc(18px * var(--nr-scale,1)); top:calc(62px * var(--nr-scale,1)); width:calc(34px * var(--nr-scale,1)); aspect-ratio:1; border-radius:50%; background:conic-gradient(#ffe36e calc(var(--progress,0) * 1turn),rgba(255,248,223,.25) 0); box-shadow:0 1px 4px #17334a; opacity:0; }
    .nr-release-ring[aria-valuenow]:not([aria-valuenow="0"]) { opacity:1; }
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
    .nr-touch-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
    .nr-touch-actions button { min-width:0; min-height:44px; padding:5px 2px; color:#fff8df; background:#26392c; border:2px solid #e8c884; border-radius:9px; font:700 clamp(14px,5vw,18px)/1.1 Arial,sans-serif; touch-action:manipulation; }
    .nr-touch-actions button[aria-pressed="true"] { background:#f9da84; color:#26392c; }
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
  update(rider: RanchRider, capacity: number, townAngle: number | null, selected?: Horse, canLasso?: boolean, releaseProgress?: number, wallet?: number, townAction?: string | null): void;
  setHidden(hidden: boolean): void;
  focusTownAction(): void;
  destroy(): void;
}

/** DOM HUD contained by the full-size element corresponding to one split-screen viewport. */
export function makePlayerHud(parent: HTMLElement, player: RidePlayer,
  touch?: { action: (action: 'lasso' | 'pull' | 'release' | 'gallop') => void },
  onOpenGraphics?: () => void,
  portrait?: (number: number) => string | undefined, onTown?: () => void): PlayerHud {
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
  const townButton = document.createElement('button');
  townButton.type = 'button';
  townButton.className = 'nr-hud-town-button';
  townButton.textContent = touch ? 'Town' : `Town (${player.device.kind === 'pad' ? 'Y' : player.device.kind === 'kb' && player.device.layout === 2 ? '0' : '1'})`;
  townButton.addEventListener('click', () => {
    // A focused button would swallow the keyboard rider's controls.
    townButton.blur();
    onTown?.();
  });
  top.append(townButton);
  const bottom = node('div', 'nr-hud-bottom');
  const stamina = node('div', 'nr-stamina');
  stamina.setAttribute('aria-label', 'Horse stamina');
  stamina.setAttribute('role', 'meter');
  stamina.setAttribute('aria-valuemin', '0'); stamina.setAttribute('aria-valuemax', '100');
  const staminaFill = node('div', 'nr-stamina-fill');
  stamina.append(staminaFill);
  root.append(stamina);
  const releaseRing = node('div', 'nr-release-ring');
  releaseRing.setAttribute('role', 'progressbar');
  releaseRing.setAttribute('aria-label', 'Hold release to drop the last operand');
  releaseRing.setAttribute('aria-valuemin', '0'); releaseRing.setAttribute('aria-valuemax', '100');
  releaseRing.setAttribute('aria-valuenow', '0');
  root.append(releaseRing);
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
  const gallopButton = document.createElement('button');
  gallopButton.type = 'button';
  gallopButton.textContent = 'Gallop';
  actions.append(lassoButton, pullButton, releaseButton, gallopButton);
  if (touch) {
    root.classList.add('nr-touch');
    top.append(selectedBlock);
    bottom.append(actions);
    lassoButton.addEventListener('click', () => touch.action('lasso'));
    pullButton.addEventListener('click', () => touch.action('pull'));
    releaseButton.addEventListener('click', () => touch.action('release'));
    gallopButton.addEventListener('click', () => touch.action('gallop'));
  }
  bottom.append(line);
  const award = node('span', 'nr-award');
  award.hidden = true;
  const town = node('div', 'nr-town');
  const arrow = node('span', 'nr-town-arrow', '➤');
  const townText = node('span', '', 'TOWN');
  town.append(arrow, townText);
  const tug = node('div', 'nr-tug');
  tug.hidden = true;
  const fill = node('div', 'nr-tug-fill');
  tug.append(fill);
  bottom.append(tug, award, town);
  root.append(top, bottom);
  parent.append(root);

  let lastEquation: EquationState | undefined;
  let lastLine = '';
  let lastCapacity = -1;
  let lastWallet = -1;
  let lastAwardId: number | null = null;
  let lastTug: number | null | undefined;
  let lastTownAngle: number | null | undefined;
  let lastAwardVisible = false;
  let lastTouchHorseId: number | null | undefined;
  let lastTouchMode: 'idle' | 'tugging' | 'undo' | undefined;
  let lastTownAction: string | null = null;

  return {
    setHidden(hidden) { root.hidden = hidden; },
    focusTownAction() { if (touch) lassoButton.focus({ preventScroll: true }); },
    update(rider, capacity, townAngle, selected, canLasso = false, releaseProgress = 0, wallet = 0, townAction = null) {
      staminaFill.style.transform = `scaleX(${Math.max(0, Math.min(1, rider.stamina))})`;
      stamina.setAttribute('aria-valuenow', String(Math.round(rider.stamina * 100)));
      if (stamina.dataset.gallop !== String(rider.galloping)) stamina.dataset.gallop = String(rider.galloping);
      releaseRing.style.setProperty('--progress', String(releaseProgress));
      releaseRing.setAttribute('aria-valuenow', String(Math.round(releaseProgress * 100)));
      if (touch) {
        gallopButton.setAttribute('aria-pressed', String(rider.galloping));
        const tugging = rider.tug !== null;
        const canUndoCatch = rider.caughtNumbers.length > 0;
        const touchMode = tugging ? 'tugging' : selected ? 'idle' : canUndoCatch ? 'undo' : 'idle';
        if (selected?.id !== lastTouchHorseId) {
          const name = selected ? horseName(selected.number) : '';
          const url = selected && portrait?.(selected.number);
          selectedBlock.hidden = false;
          selectedImage.hidden = !url;
          if (selected) {
            selectedNumber.textContent = String(selected.number);
            selectedLabel.textContent = name;
            selectedImage.alt = `${name}, horse number ${selected.number}`;
            if (url && selectedImage.src !== url) selectedImage.src = url;
          } else {
            selectedNumber.textContent = '';
            selectedLabel.textContent = 'Tap a horse';
          }
          lastTouchHorseId = selected?.id ?? null;
        }
        if (touchMode !== lastTouchMode || townAction !== lastTownAction) {
          lassoButton.hidden = !townAction && tugging;
          lassoButton.textContent = townAction ?? 'Lasso';
          lassoButton.setAttribute('aria-label', townAction ?? 'Lasso selected horse');
          pullButton.hidden = !!townAction || !tugging;
          releaseButton.hidden = !!townAction || (!tugging && !canUndoCatch);
          releaseButton.textContent = tugging ? 'Release' : 'Undo catch';
          releaseButton.setAttribute('aria-label', tugging ? 'Release the roped horse' : 'Undo the last caught horse');
          lastTouchMode = touchMode;
          lastTownAction = townAction;
        }
        const canLassoNow = !!townAction || (!tugging && !!selected && canLasso);
        if (lassoButton.disabled === canLassoNow) lassoButton.disabled = !canLassoNow;

      }
      const townLabel = corralFull(rider.equation, capacity) ? 'CORRAL FULL \u00b7 TOWN' : 'TOWN';
      if (townText.textContent !== townLabel) townText.textContent = townLabel;
      const eq: EquationState = rider.equation;
      const equationChanged = eq !== lastEquation;
      const awardId = rider.award?.id ?? null;
      const awardChanged = awardId !== lastAwardId;
      const awardVisible = !!rider.award && rider.award.seconds > 0;
      const walletChanged = wallet !== lastWallet;
      if (equationChanged || awardChanged || awardVisible !== lastAwardVisible || walletChanged || capacity !== lastCapacity) {
        const recent = awardVisible ? eq.banked[eq.banked.length - 1] : undefined;
        const shownA = recent && eq.a === null ? recent.a : eq.a;
        const shownB = recent && eq.a === null ? recent.b : eq.b;
        // The answer slot never reveals the live `eq.answer` target while hunting — only a
        // just-banked equation (briefly, alongside the award) shows the completed answer.
        const shownAnswer = recent && eq.a === null ? recent.answer : null;
        const text = formatBottomLine(eq.op, shownA, shownB, shownAnswer, eq.banked.length, capacity, wallet);
        if (text !== lastLine) { line.textContent = text; lastLine = text; }
        lastEquation = eq;
        lastCapacity = capacity;
        lastWallet = wallet;
      }
      const tugProgress = rider.tug?.progress ?? null;
      if (tugProgress !== lastTug) {
        tug.hidden = tugProgress === null;
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, tugProgress ?? 0))})`;
        lastTug = tugProgress;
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
