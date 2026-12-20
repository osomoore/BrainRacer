import { OP_LABEL } from '../config';
import { bankedPoints, type EquationState } from '../logic/equation';
import type { RanchRider } from '../logic/ranch';
import type { Horse } from '../logic/horse';
import type { RidePlayer } from '../shell/types';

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
    .nr-hud { position:absolute; inset:0; box-sizing:border-box; padding:18px 24px; color:#fff8df; font:700 40px/1.08 Arial,sans-serif; text-shadow:0 2px 2px #17334a; pointer-events:none; display:flex; flex-direction:column; justify-content:space-between; }
    .nr-hud-top { align-self:flex-start; max-width:calc(100% - 240px); box-sizing:border-box; padding:8px 14px; border:3px solid #fff0c7; border-radius:18px; background:rgba(21,52,77,.88); }
    .nr-hud-title { font-size:40px; }
    .nr-hud-bottom { box-sizing:border-box; width:100%; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 16px; padding:10px 14px; border:4px solid #fff0c7; border-radius:20px; background:rgba(21,52,77,.94); box-shadow:0 5px 0 rgba(20,38,48,.35); }
    .nr-equation { display:flex; align-items:center; gap:7px; }
    .nr-slot { box-sizing:border-box; width:90px; height:82px; display:flex; flex-direction:column; align-items:center; justify-content:center; border:3px solid #e7c78c; border-radius:12px; background:rgba(255,246,222,.97); color:#263544; text-shadow:none; overflow:hidden; }
    .nr-slot img { width:84px; height:48px; object-fit:contain; }
    .nr-slot strong { font-size:40px; line-height:1; }
    .nr-op { font-size:44px; color:#ffe36e; }
    .nr-hud-meta { display:flex; align-items:center; flex-wrap:wrap; gap:4px 14px; font-size:40px; }
    .nr-corral { display:flex; align-items:center; flex-wrap:wrap; gap:3px; max-width:420px; }
    .nr-corral:empty { display:none; }
    .nr-corral-horse { width:38px; height:32px; object-fit:contain; }
    .nr-status { display:flex; align-items:center; gap:8px; }
    .nr-status[hidden], .nr-town[hidden], .nr-award[hidden] { display:none; }
    .nr-tug { width:min(260px,22vw); height:28px; border:4px solid #fff0c7; border-radius:18px; overflow:hidden; background:#273449; }
    .nr-tug-fill { width:100%; height:100%; transform:scaleX(0); transform-origin:left center; background:linear-gradient(90deg,#42d392,#a4f07c); transition:transform 80ms linear; }
    .nr-town { padding:7px 12px; border:3px solid #ffe36e; border-radius:16px; font-size:40px; white-space:nowrap; }
    .nr-town-arrow { display:inline-block; color:#ffe36e; margin-right:8px; }
    .nr-award { color:#ffe36e; font-size:44px; margin-left:2px; }
    .nr-touch { inset:0 auto 0 0; width:100%; max-width:none; padding:6px; justify-content:flex-start; gap:5px; overflow:auto; background:rgba(21,52,77,.94); font-size:16px; text-shadow:none; pointer-events:auto; }
    .nr-touch .nr-hud-top,.nr-touch .nr-hud-bottom { width:100%; max-width:none; align-self:stretch; padding:10px; border-width:2px; border-radius:14px; background:rgba(255,246,222,.1); }
    .nr-touch .nr-hud-title { font-size:20px; line-height:1.2; }
    .nr-touch-selected { display:flex; align-items:center; gap:4px; min-height:48px; margin-top:5px; padding:3px; border-radius:8px; background:rgba(255,246,222,.12); }
    .nr-touch-selected[hidden] { display:none; }
    .nr-touch-selected img { width:42%; max-width:76px; height:42px; object-fit:contain; }
    .nr-touch-selected img[hidden] { display:none; }
    .nr-touch-selected strong { display:block; font-size:27px; }
    .nr-touch-selected span { font-size:12px; }
    .nr-touch .nr-hud-bottom { display:flex; flex-direction:column; align-items:stretch; gap:5px; padding:5px; }
    .nr-touch .nr-equation { display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr); justify-items:center; gap:2px; width:100%; }
    .nr-touch .nr-slot { width:100%; max-width:54px; min-width:0; height:48px; border-width:2px; border-radius:7px; }
    .nr-touch .nr-slot img { width:100%; height:24px; }
    .nr-touch .nr-slot strong { font-size:clamp(18px,7vw,25px); }
    .nr-touch .nr-op { font-size:clamp(14px,6vw,22px); }
    .nr-touch .nr-corral { max-width:none; justify-content:center; }
    .nr-touch .nr-corral-horse { width:27px; height:24px; }
    .nr-touch .nr-hud-meta { justify-content:center; gap:4px 10px; font-size:17px; }
    .nr-touch .nr-status { justify-content:center; font-size:18px; }
    .nr-touch .nr-tug { width:130px; height:18px; border-width:2px; }
    .nr-touch .nr-town { align-self:center; font-size:19px; padding:5px 9px; }
    .nr-touch-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
    .nr-touch-actions button { min-width:0; min-height:44px; padding:5px 2px; color:#fff8df; background:#26392c; border:2px solid #e8c884; border-radius:9px; font:700 clamp(14px,5vw,18px)/1.1 Arial,sans-serif; touch-action:manipulation; }
    .nr-touch .nr-town { font-size:15px; padding:3px 6px; }
    .nr-touch-actions button:disabled { opacity:.48; }
    .nr-touch-actions button[hidden] { display:none; }
    .nr-touch-actions button:focus-visible { outline:4px solid #ffe36e; outline-offset:2px; }
    @media (max-width:1100px) { .nr-hud { padding:10px 12px; } .nr-hud-top { max-width:calc(100% - 200px); padding:6px 10px; } .nr-hud-bottom { gap:7px 10px; padding:8px 10px; } .nr-hud-meta { gap:4px 10px; } .nr-slot { width:76px; height:72px; } .nr-slot img { width:70px;height:40px; } .nr-equation { gap:4px; } .nr-op { font-size:40px; } .nr-corral { max-width:380px; } .nr-corral-horse { width:34px; height:28px; } .nr-tug { width:150px; } }
  `;
  document.head.append(style);
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function horseSlot(): HTMLDivElement {
  const slot = node('div', 'nr-slot');
  const image = document.createElement('img');
  image.alt = '';
  image.draggable = false;
  const number = node('strong', '', '·');
  slot.append(image, number);
  return slot;
}

function setSlot(slot: HTMLDivElement, value: number | null): void {
  const image = slot.querySelector('img')!;
  const number = slot.querySelector('strong')!;
  const profile = profileFor(value);
  if (profile) image.src = profile.url;
  else image.removeAttribute('src');
  image.alt = profile?.name ?? '';
  image.hidden = !profile;
  number.textContent = value === null ? '·' : String(value);
}

export interface PlayerHud {
  update(rider: RanchRider, capacity: number, townAngle: number | null, selected?: Horse, canLasso?: boolean): void;
  destroy(): void;
}

/** DOM HUD contained by the full-size element corresponding to one split-screen viewport. */
export function makePlayerHud(parent: HTMLElement, player: RidePlayer,
  touch?: { action: (action: 'lasso' | 'pull' | 'release') => void }): PlayerHud {
  ensureStyle();
  const root = node('section', 'nr-hud');
  root.setAttribute('aria-label', `${player.profile.name} game status`);
  const top = node('div', 'nr-hud-top');
  const title = node('div', 'nr-hud-title', `${player.profile.name} · ${OP_LABEL[player.setup.op]} · ${player.setup.difficulty[0].toUpperCase()}${player.setup.difficulty.slice(1)}`);
  const equation = node('div', 'nr-equation');
  const slots = [horseSlot(), horseSlot(), horseSlot()];
  const plus = node('span', 'nr-op');
  const equals = node('span', 'nr-op', '=');
  equation.append(slots[0], plus, slots[1], equals, slots[2]);
  const meta = node('div', 'nr-hud-meta');
  const complete = node('span', '', 'Corral 0/0');
  const trip = node('span', '', 'Trip 0');
  const total = node('span', '', 'Score 0');
  meta.append(complete, trip, total);
  const corral = node('div', 'nr-corral');
  top.append(title);
  const bottom = node('div', 'nr-hud-bottom');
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
  const status = node('div', 'nr-status');
  const tugLabel = node('div', '', 'TUG!');
  const tug = node('div', 'nr-tug');
  const fill = node('div', 'nr-tug-fill');
  tug.append(fill);
  status.append(tugLabel, tug);
  const town = node('div', 'nr-town');
  const arrow = node('span', 'nr-town-arrow', '➤');
  const townText = node('span', '', 'TOWN');
  town.append(arrow, townText);
    bottom.append(equation, corral, meta, status, town);
    if (touch) bottom.insertBefore(actions, equation);
  root.append(top, bottom);
  parent.append(root);

  let lastEquation: EquationState | undefined;
  let lastCapacity = -1;
  let lastScore = -1;
  let lastAwardId: number | null = null;
  let lastTug: number | null | undefined;
  let lastTownAngle: number | null | undefined;
  let lastBanked: EquationState['banked'] | undefined;
  let lastAwardVisible = false;
  let lastTouchHorseId: number | null | undefined;
  let lastTouchRoped: boolean | undefined;
  let lastTouchMode: 'idle' | 'tugging' | 'undo' | undefined;
  const award = node('span', 'nr-award');
  award.hidden = true;
  bottom.insertBefore(award, town);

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
      if (equationChanged || awardChanged || awardVisible !== lastAwardVisible) {
        const recent = awardVisible ? eq.banked[eq.banked.length - 1] : undefined;
        const shownA = recent && eq.a === null ? recent.a : eq.a;
        const shownB = recent && eq.a === null ? recent.b : eq.b;
        const shownAnswer = recent && eq.a === null ? recent.answer : null;
        setSlot(slots[0], shownA);
        setSlot(slots[1], shownB);
        setSlot(slots[2], shownAnswer);
        if (shownAnswer === null) slots[2].querySelector('strong')!.textContent = '?';
        plus.textContent = eq.op === 'add' ? '+' : eq.op === 'subtract' ? '−' : '×';
        lastEquation = eq;
      }
      if (equationChanged || capacity !== lastCapacity) {
        complete.textContent = `Corral ${eq.banked.length}/${capacity}`;
        lastCapacity = capacity;
      }
      if (equationChanged) {
        trip.textContent = `Trip ${bankedPoints(eq)}`;
      }
      if (rider.score !== lastScore) { total.textContent = `Score ${rider.score}`; lastScore = rider.score; }
      if (equationChanged && eq.banked !== lastBanked) {
        const fragment = document.createDocumentFragment();
        for (const banked of eq.banked) {
          const profile = profileFor(banked.answer);
          if (!profile) continue;
          const horse = document.createElement('img');
          horse.className = 'nr-corral-horse';
          horse.src = profile.url;
          horse.alt = `${profile.name}, answer ${banked.answer}`;
          horse.title = `${banked.a} ${eq.op === 'add' ? '+' : eq.op === 'subtract' ? '−' : '×'} ${banked.b} = ${banked.answer}`;
          fragment.append(horse);
        }
        corral.replaceChildren(fragment);
        lastBanked = eq.banked;
      }
      const tugProgress = rider.tug?.progress ?? null;
      if (tugProgress !== lastTug) {
        status.hidden = tugProgress === null;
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
