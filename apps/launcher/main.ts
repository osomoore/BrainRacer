import '../../shared/offline';
import { buildLabel } from '../../src/buildInfo';
import { isMobile } from '../../shared/device';
import { GAMES, gameUrl, goToGame, lastGame, type GameId } from '../../shared/hub';
import { ensureProfiles } from '../../shared/profiles';
import { familySync } from '../../shared/sync/runtime';
import { createMenuInput } from '../../shared/input/menuInput';
import { moveFocus, shouldForward, type LauncherFocus } from './logic';

ensureProfiles();

const CAR_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b8cff"/><stop offset="1" stop-color="#aee3ff"/></linearGradient></defs>
  <rect width="600" height="340" fill="url(#sky)"/>
  <circle cx="500" cy="70" r="40" fill="#ffe45c"/>
  <ellipse cx="150" cy="215" rx="260" ry="70" fill="#4cc36a"/>
  <ellipse cx="480" cy="225" rx="220" ry="60" fill="#38b05a"/>
  <rect y="220" width="600" height="120" fill="#3a3f4b"/>
  <rect y="220" width="600" height="8" fill="#ffd43b"/>
  <g fill="#fff"><rect x="20" y="300" width="80" height="8"/><rect x="180" y="300" width="80" height="8"/><rect x="340" y="300" width="80" height="8"/><rect x="500" y="300" width="80" height="8"/></g>
  <g stroke="#14213d" stroke-width="6" stroke-linejoin="round">
    <path d="M150 270 L150 240 Q150 222 170 218 L230 212 L270 180 Q280 172 295 172 L370 172 Q385 172 395 182 L420 212 L450 218 Q470 222 470 240 L470 270 Z" fill="#ff3b30"/>
    <path d="M250 212 L282 188 L330 188 L330 212 Z M345 188 L372 188 L398 212 L345 212 Z" fill="#cdeeff"/>
    <circle cx="205" cy="272" r="30" fill="#222"/><circle cx="205" cy="272" r="13" fill="#ddd"/>
    <circle cx="415" cy="272" r="30" fill="#222"/><circle cx="415" cy="272" r="13" fill="#ddd"/>
  </g>
  <circle cx="462" cy="240" r="9" fill="#ffd43b"/>
  <g font-family="Arial Black, Arial" font-weight="900" font-size="64" fill="#ffd43b" stroke="#14213d" stroke-width="8" paint-order="stroke"><text x="40" y="95">?</text><text x="100" y="140">+</text></g>
</svg>`;

const WORKSHOP_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e6bff"/><stop offset="1" stop-color="#ffc7a6"/></linearGradient></defs>
  <rect width="600" height="340" fill="url(#sky2)"/>
  <circle cx="90" cy="70" r="36" fill="#fff3a0"/>
  <ellipse cx="300" cy="330" rx="420" ry="90" fill="#4cc36a"/>
  <g stroke="#14213d" stroke-width="6" stroke-linejoin="round">
    <path d="M330 250 V130 H350 V150 H375 V130 H400 V150 H425 V130 H450 V150 H475 V130 H495 V250 Z" fill="#b8c2d6"/>
    <path d="M395 250 V205 Q395 180 412 180 Q430 180 430 205 V250 Z" fill="#7a4b2a"/>
    <path d="M330 130 L412 70 L495 130 Z" fill="#ff6b6b"/>
    <rect x="130" y="215" width="190" height="95" rx="14" fill="#ff922b"/>
    <rect x="205" y="200" width="40" height="22" rx="8" fill="#ffd43b"/>
    <circle cx="225" cy="262" r="14" fill="#ffd43b"/>
  </g>
  <g transform="rotate(-35 160 160)" stroke="#14213d" stroke-width="6" stroke-linejoin="round">
    <rect x="145" y="95" width="30" height="110" rx="8" fill="#c9a06b"/>
    <path d="M105 95 H215 V70 H105 Z" fill="#9aa5b8"/>
  </g>
  <path d="M470 60 l8 20 20 8 -20 8 -8 20 -8 -20 -20 -8 20 -8z" fill="#fff" stroke="#14213d" stroke-width="4"/>
</svg>`;

const WORLD_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <rect width="600" height="340" fill="#8ed7ff"/><path d="M0 250 Q140 150 280 240 T600 220 V340 H0Z" fill="#59c96d"/>
  <path d="M0 300 Q130 260 220 286 T430 282 T600 260" fill="none" stroke="#d9b46d" stroke-width="28" stroke-linecap="round"/>
  <g stroke="#14213d" stroke-width="7" stroke-linejoin="round"><path d="M300 140 380 185 380 270 300 315 220 270 220 185Z" fill="#8fdb78"/><path d="M300 140 380 185 300 230 220 185Z" fill="#b4eb8c"/><path d="M220 185 300 230 300 315 220 270Z" fill="#60c77b"/><path d="M380 185 300 230 300 315 380 270Z" fill="#46a96b"/></g>
  <circle cx="115" cy="100" r="38" fill="#ffe45c"/><path d="M465 218v-76l44-40 44 40v76Z" fill="#ff8a65" stroke="#14213d" stroke-width="7"/><path d="M495 218v-42q14-23 28 0v42" fill="#fff0c2" stroke="#14213d" stroke-width="6"/>
</svg>`;

const STUNT_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <rect width="600" height="340" fill="#8fd3ff"/>
  <g stroke="#14213d" stroke-width="6" stroke-linejoin="round">
    <path d="M0 270 H220 L330 190 H600 V340 H0Z" fill="#a8683a"/>
    <path d="M0 270 H220 L330 190 H600" fill="none" stroke="#ff9f1c" stroke-width="10"/>
    <rect x="140" y="110" width="34" height="230" fill="#3a8eff"/>
    <rect x="410" y="70" width="34" height="62" fill="#ff5a5f"/><rect x="410" y="190" width="34" height="150" fill="#ff5a5f"/>
    <g transform="rotate(-36 280 222)">
      <path d="M222 236 L222 222 Q222 212 234 210 L250 208 L266 192 L300 192 L316 208 L334 212 Q340 214 340 224 L340 236Z" fill="#ff3b30"/>
      <circle cx="246" cy="240" r="13" fill="#222"/><circle cx="318" cy="240" r="13" fill="#222"/>
    </g>
  </g>
  <g font-family="Arial Black, Arial" font-weight="900" stroke="#14213d" stroke-width="8" paint-order="stroke">
    <text x="255" y="160" font-size="58" fill="#ffd43b" text-anchor="middle">+4</text>
    <text x="378" y="178" font-size="40" fill="#5bd16a" text-anchor="middle">7</text>
  </g>
</svg>`;

const RANCH_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <rect width="600" height="340" fill="#83d8ff"/>
  <circle cx="500" cy="65" r="38" fill="#ffe45c"/>
  <path d="M0 220 Q130 150 260 220 T600 205 V340 H0Z" fill="#78c85d"/>
  <path d="M0 300 Q170 245 340 294 T600 278 V340 H0Z" fill="#d9b46d"/>
  <g stroke="#14213d" stroke-width="7" stroke-linejoin="round">
    <path d="M370 240V140h28v22h24v-22h28v22h24v-22h28v100Z" fill="#fff0c2"/>
    <path d="M350 140l85-65 85 65Z" fill="#cf4c40"/>
    <path d="M424 240v-48q11-22 23 0v48Z" fill="#9b5d37"/>
    <path d="M100 242q-8-20 4-35l23-30 31 5 18 18 34 5 10 17-8 13-22 2-9 28h-15l-5-29-29-2-8 31h-15l-1-31Z" fill="#9b5d37"/>
    <path d="M122 177l-6-26 25 20m18 10 11-26 9 30" fill="#9b5d37"/>
    <circle cx="145" cy="191" r="4" fill="#14213d" stroke="none"/>
    <path d="M112 239l-17 24m88-23 18 16" fill="none" stroke="#14213d" stroke-width="6"/>
  </g>
  <path d="M92 267q57 20 119 0" fill="none" stroke="#f5df9a" stroke-width="6" stroke-dasharray="12 9"/>
  <g font-family="Arial Black, Arial" font-weight="900" font-size="48" fill="#ffd43b" stroke="#14213d" stroke-width="7" paint-order="stroke"><text x="66" y="150">7</text><text x="238" y="132">+</text></g>
</svg>`;

const DINO_ART = `
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg">
  <rect width="600" height="340" fill="#8fd6ff"/>
  <g stroke="#14213d" stroke-width="6" stroke-linejoin="round">
    <g fill="#e9eef7"><circle cx="440" cy="52" r="22"/><circle cx="472" cy="30" r="28"/><circle cx="516" cy="34" r="18"/></g>
    <path d="M272 300V224H308V184H344V146H380V110H412V76H496V110H526V146H550V184H576V300Z" fill="#8d6a5a"/>
    <path d="M412 76H496V96H480V140H462V112H444V160H426V96H412Z" fill="#ff6b1a"/>
    <path d="M0 262H600V340H0Z" fill="#5ccb5f"/>
  </g>
  <g fill="#8ae283" stroke="#14213d" stroke-width="4">
    <rect x="34" y="286" width="34" height="14" rx="5"/><rect x="112" y="308" width="34" height="14" rx="5"/><rect x="262" y="314" width="34" height="14" rx="5"/><rect x="520" y="284" width="34" height="14" rx="5"/>
  </g>
  <g transform="translate(44 34) scale(.84)" stroke="#14213d" stroke-width="8" stroke-linejoin="round">
    <path d="M372 196H424V214H454V188H506V220H454V240H372Z" fill="#ffd21f"/>
    <path d="M462 188l22-30 22 30Z" fill="#7cc8ff"/>
    <circle cx="526" cy="192" r="34" fill="#7cc8ff"/>
    <path d="M508 180q22-10 38 8M505 198q20-8 34 14" fill="none" stroke-width="5"/>
    <path d="M186 152l30-48 30 48Z M250 152l30-48 30 48Z M314 152l30-48 30 48Z" fill="#7cc8ff"/>
    <rect x="178" y="150" width="212" height="102" rx="18" fill="#ffd21f"/>
    <path d="M258 206l34-34 34 34-34 34Z" fill="#7cc8ff"/>
    <path d="M170 296l18-58 30 58Z M322 296l18-58 30 58Z" fill="#7cc8ff"/>
    <rect x="202" y="190" width="56" height="108" rx="24" fill="#ffd21f"/>
    <rect x="334" y="190" width="56" height="108" rx="24" fill="#ffd21f"/>
    <path d="M74 214L104 138Q112 120 134 118L196 112Q216 112 216 132V236Q216 252 200 252H74Z" fill="#ffd21f"/>
    <rect x="58" y="232" width="150" height="30" rx="8" fill="#ffd21f"/>
    <circle cx="142" cy="178" r="39" fill="#fff"/>
    <circle cx="136" cy="181" r="25" fill="#14213d" stroke="none"/>
    <circle cx="146" cy="170" r="10" fill="#fff" stroke="none"/>
    <circle cx="128" cy="192" r="4" fill="#fff" stroke="none"/>
  </g>
  <g stroke="#14213d" stroke-width="5" stroke-linejoin="round">
    <path d="M350 52l24-8 8 24-24 8Z" fill="#ff5a5f"/><path d="M536 86l24 6-6 24-24-6Z" fill="#ffd21f"/>
    <path d="M300 112l20 4-4 20-20-4Z" fill="#3a8eff"/><path d="M36 76l18-6 6 18-18 6Z" fill="#ffd21f"/>
  </g>
</svg>`;

const ART: Record<Exclude<GameId, 'garden'>, string> = {
  racer: CAR_ART, workshop: WORKSHOP_ART, world: WORLD_ART, stunt: STUNT_ART, numberranch: RANCH_ART, dinoescape: DINO_ART,
};

// The 1920x1080 stage: the visible games in a 3x2 grid, the hidden garden in the bottom-left corner
// (the side margin is what keeps the two apart) and the build buttons in the bottom-right.
const COLUMNS = 3, TILE_W = 490, TILE_H = 420, GAP_X = 30, GAP_Y = 22, GRID_TOP = 146;
const GRID_LEFT = (1920 - COLUMNS * TILE_W - (COLUMNS - 1) * GAP_X) / 2;

const CSS = `
*{box-sizing:border-box}
#stage{position:absolute;left:50%;top:50%;width:1920px;height:1080px;transform-origin:0 0;overflow:hidden;
  background:radial-gradient(ellipse at 50% 0%,#2a4a94 0%,#14213d 70%);font-family:Arial,"Segoe UI",sans-serif;color:#fff}
h1{margin:0;position:absolute;top:8px;width:100%;text-align:center;font:900 100px/1.3 "Arial Black",Arial,sans-serif;color:#ffd43b;
  -webkit-text-stroke:14px #14213d;paint-order:stroke fill;text-shadow:0 10px 0 rgba(0,0,0,.45)}
.tile{position:absolute;width:${TILE_W}px;height:${TILE_H}px;padding:0;color:inherit;border-radius:36px;background:#14213d;border:10px solid #5b6fa8;
  overflow:hidden;cursor:pointer;transform:scale(.97);opacity:.88;transition:transform .15s,opacity .15s}
.tile.sel{z-index:1;transform:scale(1.02);opacity:1;border-color:#ffd43b;box-shadow:0 0 0 12px rgba(255,212,59,.5),0 18px 0 rgba(0,0,0,.35)}
.tile svg{display:block;position:absolute;top:0;left:0;width:100%;height:290px}
.tile .name{position:absolute;bottom:0;left:0;right:0;height:110px;display:flex;align-items:center;justify-content:center;
  font:900 46px/1.05 "Arial Black",Arial,sans-serif;background:#14213d;text-align:center;padding:0 8px}
.ribbon{position:absolute;top:14px;left:14px;padding:2px 22px;border-radius:40px;white-space:nowrap;background:#ff6b6b;border:5px solid #14213d;font:900 30px "Arial Black",Arial,sans-serif;color:#fff}
.ribbon.beta,.ribbon.pad{background:#ffd23f;color:#14213d}
.play{display:none;position:absolute;right:8px;top:208px;align-items:center;gap:12px;padding:3px 22px 3px 3px;border-radius:44px;
  background:#14213d;border:5px solid #ffd43b;font:900 40px "Arial Black",Arial,sans-serif;color:#fff}
.tile.sel .play{display:flex}
.badge{display:inline-flex;align-items:center;justify-content:center;width:62px;height:62px;border-radius:50%;background:#2ecc40;
  border:5px solid #fff;font:900 38px "Arial Black",Arial,sans-serif;color:#fff}
.launcher-btns{position:absolute;right:24px;bottom:4px;z-index:5;display:flex;gap:16px}
.lbtn{height:48px;padding:0 28px;border-radius:26px;display:flex;align-items:center;justify-content:center;cursor:pointer;
  user-select:none;background:#14213d;border:4px solid #5b6fa8;color:#fff;font:bold 40px Arial,"Segoe UI",sans-serif;white-space:nowrap}
.lbtn.sel{border-color:#ffd43b;box-shadow:0 0 0 6px rgba(255,212,59,.45)}
.build-popup{position:absolute;right:24px;bottom:76px;z-index:6;max-width:720px;padding:18px 64px 18px 28px;border-radius:24px;
  background:#14213d;border:4px solid #5b6fa8;box-shadow:0 12px 0 rgba(0,0,0,.35);color:#fff}
.build-popup[hidden]{display:none}
.build-popup .build-stamp{font:bold 32px/1.3 Arial,"Segoe UI",sans-serif;color:#fff}
.build-close{position:absolute;top:6px;right:8px;width:48px;height:48px;border:0;background:transparent;color:#fff;
  font:bold 40px/1 Arial,sans-serif;cursor:pointer;padding:0}
.tile[data-game="garden"],.tile.sel[data-game="garden"]{left:0;top:880px;width:188px;height:200px;transform:none;opacity:0;background:transparent;border:0;outline:0;box-shadow:none;cursor:inherit}
@media(max-width:900px) and (orientation:portrait){
  html,body{overflow:auto}
  #stage{position:relative;inset:auto;width:100%;height:auto;min-height:100svh;padding:14px 14px 92px;
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:12px}
  h1{position:static;grid-column:1/-1;font-size:clamp(36px,10vw,72px);line-height:1.2;-webkit-text-stroke:5px #14213d;margin-bottom:6px}
  .tile,.tile.sel{position:relative;inset:auto!important;width:100%;height:auto;min-height:128px;
    aspect-ratio:1 / 1.07;margin:0;border-width:3px;border-radius:14px;transform:none;opacity:1}
  .tile.sel{border-width:5px;box-shadow:0 0 0 4px rgba(255,212,59,.5)}
  .tile svg{height:74%}
  .tile .name{height:28%;padding:0 5px;font-size:clamp(13px,3.8vw,25px)}
  .ribbon{top:6px;left:6px;padding:2px 9px;border-width:2px;font-size:clamp(11px,3vw,21px)}
  .play,.tile.sel .play{display:none}
  .tile[data-game="garden"],.tile.sel[data-game="garden"]{position:absolute;inset:auto 0 0 0!important;width:100%;height:80px;min-height:0;aspect-ratio:auto}
  .launcher-btns{position:static;grid-column:1/-1;justify-content:flex-end;gap:8px}
  .lbtn{height:44px;padding:0 14px;font-size:1rem;border-width:2px}
  .build-popup{bottom:150px;right:12px;left:12px;padding:12px 44px 12px 14px;border-width:2px}
  .build-popup .build-stamp{font-size:1rem}
  .build-close{top:0;right:0;width:44px;height:44px;font-size:1.5rem}
}
`;

function start(): void {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const app = document.getElementById('app')!;
  const portrait = matchMedia('(max-width:900px) and (orientation:portrait)');
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.innerHTML = '<h1>Pick a game!</h1>';
  app.appendChild(stage);

  // The grid holds the visible games; the garden is a real tile that nothing draws.
  const shown = GAMES.filter((g) => g.id !== 'garden');
  let focus: LauncherFocus = { zone: 'tiles', tile: 0, button: 0 };
  const tiles = GAMES.map((g) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.setAttribute('aria-label', g.title);
    el.className = 'tile';
    el.dataset.game = g.id;
    const index = shown.indexOf(g);
    if (g.id !== 'garden') {
      el.style.left = `${GRID_LEFT + (index % COLUMNS) * (TILE_W + GAP_X)}px`;
      el.style.top = `${GRID_TOP + Math.floor(index / COLUMNS) * (TILE_H + GAP_Y)}px`;
      const ribbon = !g.ready ? '<div class="ribbon">Coming soon</div>'
        : g.needsController && isMobile() ? '<div class="ribbon pad">Needs a controller</div>'
          : g.beta ? '<div class="ribbon beta">BETA</div>' : '';
      el.innerHTML = `${ART[g.id]}<div class="name">${g.title}</div>${ribbon}<div class="play" aria-hidden="true"><span class="badge">A</span>Play</div>`;
    }
    el.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const select = (): void => {
      focus = index < 0 ? { ...focus, zone: 'garden' } : { ...focus, zone: 'tiles', tile: index };
      render();
    };
    el.addEventListener('focus', select);
    el.addEventListener('click', () => { select(); goToGame(g.id); });
    stage.appendChild(el);
    return { el, id: g.id, index };
  });
  const gridTiles = tiles.filter((t) => t.index >= 0);
  const garden = tiles.find((t) => t.index < 0)!;
  const focused = (): HTMLElement =>
    focus.zone === 'tiles' ? gridTiles[focus.tile].el : focus.zone === 'garden' ? garden.el : buttons[focus.button];
  // Bottom-right buttons, reachable with the pad (down from the tiles) or the pointer.
  const btnRow = document.createElement('div');
  btnRow.className = 'launcher-btns';
  stage.appendChild(btnRow);
  const info = document.createElement('div');
  info.className = 'lbtn';
  info.setAttribute('role', 'button');
  info.setAttribute('aria-expanded', 'false');
  info.textContent = 'Build info';
  btnRow.appendChild(info);
  const reloadBtn = document.createElement('div');
  reloadBtn.className = 'lbtn';
  reloadBtn.setAttribute('role', 'button');
  reloadBtn.textContent = 'Reload';
  btnRow.appendChild(reloadBtn);
  const buttons = [info, reloadBtn];
  const popup = document.createElement('div');
  popup.className = 'build-popup';
  popup.hidden = true;
  popup.innerHTML = '<button class="build-close" type="button" tabindex="-1" aria-label="Close build info">×</button>';
  const stamp = document.createElement('div');
  stamp.className = 'build-stamp';
  stamp.textContent = buildLabel();
  popup.appendChild(stamp);
  stage.appendChild(popup);
  const setInfoOpen = (open: boolean): void => {
    popup.hidden = !open;
    info.setAttribute('aria-expanded', String(open));
  };
  // Reload: drop service workers and caches only; localStorage/IndexedDB (profiles, saves) stay.
  const reloadFresh = async (): Promise<void> => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch { /* ignore: best effort */ }
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch { /* ignore: best effort */ }
    location.reload();
  };
  const pressButton = (i: number): void => {
    if (i === 0) setInfoOpen(popup.hidden);
    else void reloadFresh();
  };
  buttons.forEach((b, i) => b.addEventListener('click', () => { focus = { ...focus, zone: 'buttons', button: i }; render(); pressButton(i); }));
  popup.querySelector('.build-close')?.addEventListener('click', () => setInfoOpen(false));
  document.addEventListener('pointerdown', (e) => {
    if (popup.hidden) return;
    const t = e.target as Node | null;
    if (t && (popup.contains(t) || btnRow.contains(t))) return;
    setInfoOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popup.hidden) setInfoOpen(false);
  });

  // A last game that is not in the grid (the hidden garden) leaves the first tile highlighted.
  focus = { ...focus, tile: Math.max(0, shown.findIndex((g) => g.id === lastGame())) };
  function render(): void {
    for (const t of gridTiles) t.el.classList.toggle('sel', focus.zone === 'tiles' && t.index === focus.tile);
    garden.el.classList.toggle('sel', focus.zone === 'garden');
    buttons.forEach((b, i) => b.classList.toggle('sel', focus.zone === 'buttons' && i === focus.button));
  }
  render();

  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = portrait.matches ? '' : `translate(${-960 * s}px,${-540 * s}px) scale(${s})`;
  };
  fit();
  addEventListener('resize', fit);

  const input = createMenuInput();
  const loop = () => {
    for (const a of input.poll()) {
      // With the build popup open, confirm or back only closes it.
      if (!popup.hidden && (a === 'confirm' || a === 'back')) { setInfoOpen(false); continue; }
      if (a === 'confirm' && focus.zone === 'buttons') { pressButton(focus.button); continue; }
      if (a === 'confirm') { goToGame(focus.zone === 'garden' ? garden.id : shown[focus.tile].id); return; }
      focus = moveFocus(focus, a, { tiles: shown.length, columns: portrait.matches ? 2 : COLUMNS, buttons: buttons.length });
      if (portrait.matches) focused().scrollIntoView({ block: 'nearest' });
    }
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Dev/test URLs (?race=1, ?dev=Scene ...) belong to Brain Racer: forward before rendering anything.
isMobile();
if (shouldForward(location.search)) location.replace(gameUrl('racer', location.search));
else {
  familySync.start();
  start();
}
