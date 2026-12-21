import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { GEAR, upgradePrice, type Gear, type GearSlot, type Mount, type StatKey, type TownAction, type TownProgress } from '../logic/progression';
import { catalogHorse, horseCatalog } from '../catalog/catalog';
import './TownPanel.css';

export interface TownPanelCallbacks {
  dispatch: (action: TownAction) => TownProgress;
  close: () => void;
  preview?: (gear: Gear | null) => void;
  portrait?: (number: number, silhouette?: boolean) => string | undefined;
}
export interface TownPanel {
  show(progress: TownProgress): void;
  readonly open: boolean;
  handle(event: DeviceEvent): void;
  hide(): void;
  destroy(): void;
}

const stats: readonly StatKey[] = ['speed', 'acceleration', 'turning', 'stamina'];
const statName: Record<StatKey, string> = { speed: 'Speed', acceleration: 'Acceleration', turning: 'Turning', stamina: 'Stamina' };
const slotName: Record<GearSlot, string> = { saddle: 'Saddle', lasso: 'Lasso', blanket: 'Blanket', hat: 'Hat' };
const BOOK_PAGE_SIZE = 10;
const BOOK_HORSES = horseCatalog.slice(0, 100);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag); n.textContent = text; return n;
}

/** Accessible, pane-bounded DOM town overlay. Device routing and pause ownership belong to the caller. */
export function makeTownPanel(parent: HTMLElement, playerName: string, callbacks: TownPanelCallbacks): TownPanel {
  const root = el('section'); root.className = 'nr-town-panel'; root.hidden = true;
  root.setAttribute('aria-label', `${playerName} town`); root.setAttribute('role', 'region');
  parent.append(root);
  let isOpen = false;
  let progress: TownProgress | undefined;
  let tab: 'trip' | 'stable' | 'book' | 'outfitters' = 'trip';
  let bookPage = 0;
  let inspectId: string | undefined;
  let focusKey = '';
  let previewId: string | null = null;

  const mountCard = (mount: Mount, buttons: boolean): HTMLElement => {
    const card = el('article'); card.className = 'nr-town-card';
    const title = el('h3', `#${mount.number} ${catalogHorse(mount.number)?.name ?? `Horse #${mount.number}`}`); card.append(title);
    const row = el('div'); row.className = 'nr-town-choice';
    const image = el('img'); image.className = 'nr-town-horse'; image.alt = catalogHorse(mount.number)?.name ?? `Horse number ${mount.number}`;
    const portrait = callbacks.portrait?.(mount.number);
    if (portrait) image.src = portrait;
    else image.hidden = true;
    const table = el('div'); table.className = 'nr-town-stats';
    for (const stat of stats) table.append(el('span', `${statName[stat]}  ${mount.stats[stat]} / ${mount.maxStats[stat]}`));
    row.append(image, table); card.append(row);
    if (buttons) {
      const action = el('button', 'Keep horse'); action.type = 'button'; action.dataset.key = `keep:${mount.id}`;
      action.addEventListener('click', () => {
        const before = progress!.pending.length;
        progress = callbacks.dispatch({ type: 'keep', id: mount.id });
        if (progress.pending.length < before && progress.pending.length === 0) { tab = 'stable'; inspectId = mount.id; }
        render();
      });
      card.append(action);
    }
    return card;
  };

  function actionButton(label: string, key: string, action: TownAction, disabled = false): HTMLButtonElement {
    const button = el('button', label); button.type = 'button'; button.dataset.key = key; button.disabled = disabled;
    button.addEventListener('click', () => { focusKey = key; previewId = null; callbacks.preview?.(null); progress = callbacks.dispatch(action); render(); });
    return button;
  }

  function render(): void {
    if (!progress) return;
    const beforeFocus = focusKey || (root.querySelector<HTMLButtonElement>(':focus')?.dataset.key ?? '');
    const lastContent = root.querySelector<HTMLElement>('.nr-town-grid');
    const scroll = lastContent?.dataset.tab === tab ? lastContent.scrollTop : 0;
    root.replaceChildren();
    const head = el('header'); head.className = 'nr-town-head';
    head.append(el('h2', `${playerName} · Town`), el('div', `Points: ${progress.points}`));
    head.lastElementChild!.classList.add('nr-town-wallet');
    const close = el('button', 'Close'); close.className = 'nr-town-close'; close.type = 'button'; close.dataset.key = 'close'; close.addEventListener('click', callbacks.close);
    head.append(close); root.append(head);

    const tabs = el('nav'); tabs.className = 'nr-town-tabs'; tabs.setAttribute('aria-label', 'Town places');
    for (const [key, label] of [['trip', 'Trip picks'], ['stable', 'Stable'], ['book', 'Collection Book'], ['outfitters', 'Outfitters']] as const) {
      const button = el('button', label); button.type = 'button'; button.dataset.key = `tab:${key}`; button.setAttribute('aria-pressed', String(tab === key));
      button.addEventListener('click', () => { focusKey = button.dataset.key!; tab = key; previewId = null; callbacks.preview?.(null); render(); }); tabs.append(button);
    }
    root.append(tabs);
    const content = el('div');
    content.className = 'nr-town-grid';
    content.dataset.tab = tab;
    root.append(content);
    if (tab === 'trip') {
      const picks = progress.pending[0] ?? [];
      if (!picks.length) { content.append(el('p', 'No trip picks right now. Your points are ready for the Stable or Outfitters.')); }
      else {
        content.append(el('p', 'Choose one horse from this trip. Skip still banks your points.'));
        for (const mount of picks) content.append(mountCard(mount, true));
        const firstPick = picks[0];
        const skip = actionButton('Skip this trip', 'skip', { type: 'skip', id: firstPick.id } as TownAction); content.append(skip);
      }
    } else if (tab === 'stable') {
      const chosen = progress.stable.find((mount) => mount.id === (inspectId ?? progress!.mountId));
      for (const mount of progress.stable) {
        const card = mountCard(mount, false);
        const inspect = el('button', chosen?.id === mount.id ? 'Selected' : 'Inspect'); inspect.type = 'button'; inspect.dataset.key = `inspect:${mount.id}`;
        inspect.addEventListener('click', () => { inspectId = mount.id; focusKey = inspect.dataset.key!; callbacks.preview?.(null); render(); });
        card.append(inspect);
        content.append(card);
      }
      if (chosen) {
        const detail = el('article'); detail.className = 'nr-town-card'; detail.append(el('h3', `Training credit: ${chosen.training}`));
        for (const stat of stats) detail.append(actionButton(`Train ${statName[stat]} · ${chosen.stats[stat]}/${chosen.maxStats[stat]}`, `train:${chosen.id}:${stat}`, { type: 'train', id: chosen.id, stat }, chosen.stats[stat] >= chosen.maxStats[stat] || chosen.training <= 0));
        const ride = actionButton('Ride this horse', `ride:${chosen.id}`, { type: 'mount', id: chosen.id }, chosen.id === progress.mountId);
        detail.append(ride); content.append(detail);
      }
      const starter = actionButton('Ride starter horse', 'ride:starter', { type: 'mount', id: null }, progress.mountId === null);
      const starterCard = el('article'); starterCard.className = 'nr-town-card'; starterCard.append(starter); content.append(starterCard);
    } else if (tab === 'book') {
      const owned = new Set(progress.stable.map(mount => mount.number));
      const pageCount = Math.ceil(BOOK_HORSES.length / BOOK_PAGE_SIZE);
      const pageNav = el('div'); pageNav.className = 'nr-town-book-nav';
      const previous = el('button', 'Previous page'); previous.type = 'button'; previous.dataset.key = 'book:previous';
      previous.disabled = bookPage <= 0;
      previous.addEventListener('click', () => { bookPage = Math.max(0, bookPage - 1); focusKey = 'book:previous'; render(); });
      const pageLabel = el('span', `Page ${bookPage + 1} of ${pageCount}`); pageLabel.setAttribute('aria-live', 'polite');
      const next = el('button', 'Next page'); next.type = 'button'; next.dataset.key = 'book:next';
      next.disabled = bookPage >= pageCount - 1;
      next.addEventListener('click', () => { bookPage = Math.min(pageCount - 1, bookPage + 1); focusKey = 'book:next'; render(); });
      pageNav.append(previous, pageLabel, next);
      const ownedCount = BOOK_HORSES.filter(horse => owned.has(horse.number)).length;
      content.append(el('p', `${ownedCount} / ${BOOK_HORSES.length} collected`), pageNav);
      const entries = BOOK_HORSES.slice(bookPage * BOOK_PAGE_SIZE, (bookPage + 1) * BOOK_PAGE_SIZE);
      for (const horse of entries) {
        const collected = owned.has(horse.number);
        const card = el('article'); card.className = `nr-town-book-card${collected ? ' is-collected' : ' is-unknown'}`;
        const title = el('h3', collected ? `#${horse.number} ${horse.name}` : horse.name); card.append(title);
        if (collected) {
          const portrait = callbacks.portrait?.(horse.number);
          if (portrait) {
            const image = el('img'); image.className = 'nr-town-book-portrait'; image.src = portrait; image.alt = horse.name; card.append(image);
          } else {
            const outline = el('div'); outline.className = 'nr-town-book-outline'; outline.setAttribute('role', 'img'); outline.setAttribute('aria-label', `${horse.name} collected portrait`); card.append(outline);
          }
          const labels = Object.entries(horse.stats).map(([key, value]) => `${key}: ${value}`).join(' · ');
          card.append(el('p', labels));
        } else {
          const silhouette = callbacks.portrait?.(horse.number, true);
          if (silhouette) {
            const image = el('img'); image.className = 'nr-town-book-outline'; image.src = silhouette; image.alt = '';
            image.setAttribute('aria-hidden', 'true'); card.append(image);
          } else {
            const outline = el('div'); outline.className = 'nr-town-book-outline'; outline.setAttribute('aria-hidden', 'true'); card.append(outline);
          }
        }
        content.append(card);
      }
    } else {
      const active = progress.stable.find((mount) => mount.id === progress!.mountId);
      const gearCard = el('article'); gearCard.className = 'nr-town-card'; gearCard.append(el('h3', 'Your gear'));
      for (const slot of ['saddle', 'lasso', 'blanket', 'hat'] as const) {
        const id = progress.equipped[slot]; const item = GEAR.find((gear) => gear.id === id);
        const line = el('p', `${slotName[slot]}: ${item?.name ?? 'None'}`);
        line.append(actionButton('Unequip', `unequip:${slot}`, { type: 'unequip', slot } as TownAction, !id)); gearCard.append(line);
      }
      if (active) gearCard.append(el('p', `Riding #${active.number}`));
      content.append(gearCard);
      for (const gear of GEAR) {
        const level = progress.gear[gear.id] ?? 0;
        const card = el('article'); card.className = 'nr-town-card';
        const title = el('h3', gear.name); const swatch = el('span'); swatch.className = 'nr-town-color'; swatch.style.backgroundColor = `#${gear.color.toString(16).padStart(6, '0')}`; title.append(' ', swatch);
        card.append(title, el('p', gear.description), el('p', `${slotName[gear.slot]} · Level ${level}/${gear.maxLevel}`));
        const preview = el('button', `Preview ${gear.name}`); preview.type = 'button'; preview.dataset.key = `preview:${gear.id}`;
        preview.setAttribute('aria-pressed', String(previewId === gear.id));
        preview.addEventListener('click', () => { previewId = previewId === gear.id ? null : gear.id; callbacks.preview?.(previewId ? gear : null); focusKey = preview.dataset.key!; render(); });
        if (previewId === gear.id) swatch.classList.add('nr-town-color-selected');
        card.append(preview);
        const has = level > 0;
        if (!has) card.append(actionButton(`Buy · ${gear.price} points`, `buy:${gear.id}`, { type: 'buy', id: gear.id }, progress.points < gear.price));
        else {
          const price = upgradePrice(gear, level);
          card.append(actionButton(`Equip ${gear.name}`, `equip:${gear.id}`, { type: 'equip', id: gear.id }, progress.equipped[gear.slot] === gear.id));
          if (level < gear.maxLevel) card.append(actionButton(`Upgrade · ${price} points`, `upgrade:${gear.id}`, { type: 'upgrade', id: gear.id }, progress.points < price));
        }
        content.append(card);
      }
    }
    content.scrollTop = scroll;
    const candidate = [...root.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.dataset.key === beforeFocus && !button.disabled)
      ?? root.querySelector<HTMLButtonElement>('button:not(:disabled)');
    if (candidate) { candidate.classList.add('nr-focused'); candidate.focus({ preventScroll: true }); focusKey = candidate.dataset.key ?? ''; }
  }

  function moveFocus(delta: number): void {
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; if (!buttons.length) return;
    let index = buttons.findIndex((button) => button.dataset.key === focusKey);
    index = (index + delta + buttons.length) % buttons.length;
    focusKey = buttons[index].dataset.key ?? ''; buttons.forEach((button, i) => button.classList.toggle('nr-focused', i === index));
    buttons[index].focus({ preventScroll: true }); buttons[index].scrollIntoView({ block: 'nearest' });
  }

  return {
    get open() { return isOpen; },
    show(next) {
      progress = next;
      tab = next.pending.length ? 'trip' : next.stable.length ? 'stable' : 'outfitters';
      focusKey = `tab:${tab}`;
      isOpen = true;
      root.hidden = false;
      render();
    },
    handle(event) {
      if (!isOpen || event.type !== 'action') return;
      if (event.action === 'back' || event.action === 'menu') { callbacks.close(); return; }
      if (event.action === 'up' || event.action === 'left') moveFocus(-1);
      else if (event.action === 'down' || event.action === 'right') moveFocus(1);
      else if (event.action === 'confirm') root.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(focusKey)}"]`)?.click();
    },
    hide() { previewId = null; callbacks.preview?.(null); isOpen = false; root.hidden = true; },
    destroy() { previewId = null; callbacks.preview?.(null); isOpen = false; root.remove(); },
  };
}
