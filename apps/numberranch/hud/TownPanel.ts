import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { GEAR, gearEffects, trainingPrice, upgradePrice, type Gear, type GearSlot, type Mount, type StatKey, type TownAction, type TownProgress } from '../logic/progression';
import { catalogHorse, horseCatalog } from '../catalog/catalog';
import { breedFact } from '../catalog/breedFacts';
import './TownPanel.css';

export interface TownPanelCallbacks {
  dispatch: (action: TownAction) => TownProgress;
  close: () => void;
  preview?: (gear: Gear | null) => void;
  portrait?: (number: number, silhouette?: boolean) => string | undefined;
  detailPortrait?: (number: number) => string | undefined;
}
export interface TownPanel {
  show(progress: TownProgress, place?: 'corral' | 'outfitter'): void;
  readonly open: boolean;
  handle(event: DeviceEvent): void;
  hide(): void;
  destroy(): void;
}

const stats: readonly StatKey[] = ['speed', 'acceleration', 'turning', 'stamina'];
const statName: Record<StatKey, string> = { speed: 'Speed', acceleration: 'Acceleration', turning: 'Turning', stamina: 'Stamina' };
const slotName: Record<GearSlot, string> = { saddle: 'Saddle', lasso: 'Lasso', blanket: 'Blanket', hat: 'Hat' };
const BOOK_HORSES = horseCatalog.slice(0, 100);
const gearTabs: readonly GearSlot[] = ['lasso', 'saddle', 'blanket', 'hat'];
const effectName = { loop: 'Larger loop', throwSpeed: 'Faster throw', reach: 'Longer throw', grip: 'Better tugging' } as const;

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
  let place: 'corral' | 'outfitter' = 'corral';
  let gearTab: GearSlot = 'lasso';
  let bookOpen = false;
  let inspectId: string | undefined;
  let focusKey = '';
  let previewId: string | null = null;
  let collectionPortraits: IntersectionObserver | undefined;

  const activeMount = (): Mount | undefined => progress?.stable.find(mount => mount.id === progress!.mountId);
  const mountTitle = (mount: Mount) => `#${mount.number} ${catalogHorse(mount.number)?.name ?? `Horse #${mount.number}`}`;
  const portrait = (number: number, alt: string, silhouette = false): HTMLImageElement | undefined => {
    const src = callbacks.portrait?.(number, silhouette);
    if (!src) return undefined;
    const image = el('img'); image.className = 'nr-town-horse'; image.src = src; image.alt = alt; return image;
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
    const scroll = lastContent?.dataset.section === `${place}:${bookOpen}:${gearTab}` ? lastContent.scrollTop : 0;
    collectionPortraits?.disconnect(); collectionPortraits = undefined;
    root.replaceChildren();
    const head = el('header'); head.className = 'nr-town-head';
    const title = el('h2', `${playerName} · ${place === 'corral' ? 'Corral' : 'Outfitter'}`);
    const balances = el('div'); balances.className = 'nr-town-balances';
    balances.append(el('span', `Wallet: ${progress.points} coins`), el('span', `Score: ${progress.score}`));
    const close = el('button', 'Close'); close.className = 'nr-town-close'; close.type = 'button'; close.dataset.key = 'close'; close.addEventListener('click', callbacks.close);
    head.append(title, balances, close); root.append(head);

    const content = el('div'); content.className = 'nr-town-grid'; content.dataset.section = `${place}:${bookOpen}:${gearTab}`; root.append(content);

    if (place === 'corral') renderCorral(content);
    else renderOutfitter(content);
    content.scrollTop = scroll;
    const candidate = [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.dataset.key === beforeFocus && !button.disabled)
      ?? root.querySelector<HTMLButtonElement>('button:not(:disabled)');
    if (candidate) { candidate.classList.add('nr-focused'); candidate.focus({ preventScroll: true }); focusKey = candidate.dataset.key ?? ''; }
  }

  function renderCorral(content: HTMLElement): void {
    if (bookOpen) { renderBook(content); return; }
    content.append(el('p', 'Choose a horse to train and ride. New horses appear here after a trip banks.'));
    const stable = [...progress!.stable].reverse();
    const chosen = stable.find(mount => mount.id === (inspectId ?? progress!.mountId)) ?? stable[0];
    const picker = el('div'); picker.className = 'nr-town-horse-list'; picker.setAttribute('role', 'listbox'); picker.setAttribute('aria-label', 'Your horses');
    for (const mount of stable) {
      const selected = chosen?.id === mount.id;
      const button = el('button'); button.type = 'button'; button.className = `nr-town-horse-choice${selected ? ' is-selected' : ''}`; button.dataset.key = `horse:${mount.id}`;
      button.setAttribute('role', 'option'); button.setAttribute('aria-selected', String(selected));
      const image = portrait(mount.number, ''); if (image) { image.classList.add('nr-town-thumb'); image.alt = ''; button.append(image); }
      button.append(el('span', mountTitle(mount)), el('small', mount.id === progress!.mountId ? 'Mounted' : ''));
      button.addEventListener('click', () => { inspectId = mount.id; focusKey = button.dataset.key!; render(); }); picker.append(button);
    }
    if (!stable.length) picker.append(el('p', 'No horses yet. Ride to the Corral after your next trip to start your stable.'));
    content.append(picker);
    const detail = el('article'); detail.className = 'nr-town-card nr-town-horse-detail';
    if (chosen) {
      const heading = el('h3', mountTitle(chosen));
      const image = portrait(chosen.number, catalogHorse(chosen.number)?.name ?? `Horse ${chosen.number}`); if (image) image.classList.add('nr-town-detail-image');
      detail.append(heading); if (image) detail.append(image);
      const bars = el('div'); bars.className = 'nr-town-training-bars';
      for (const stat of stats) {
        const current = chosen.stats[stat], max = chosen.maxStats[stat];
        const hasTrainingData = Boolean(chosen.baseStats && chosen.bonuses);
        const cap = hasTrainingData ? Math.max(0, max - chosen.baseStats![stat]) : max;
        const earned = hasTrainingData ? Math.max(0, Math.min(cap, chosen.bonuses![stat])) : current;
        const line = el('div'); line.className = 'nr-town-training-row';
        const label = el('span', `${statName[stat]} ${current}/${max}${hasTrainingData ? ` · +${earned}/${cap} trained` : ''}`);
        const track = el('span'); track.className = 'nr-town-bar'; track.setAttribute('role', 'meter'); track.setAttribute('aria-label', `${statName[stat]} training bonus`); track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(cap)); track.setAttribute('aria-valuenow', String(earned));
        const fill = el('span'); fill.style.width = `${cap > 0 ? Math.min(100, earned / cap * 100) : 0}%`; track.append(fill);
        const price = trainingPrice(chosen, stat);
        const legacy = chosen.training > 0;
        const button = actionButton(price === null ? `Train ${statName[stat]} · Maxed` : legacy ? `Train ${statName[stat]} · Use 1 legacy credit` : `Train ${statName[stat]} · ${price} coins`, `train:${chosen.id}:${stat}`, { type: 'train', id: chosen.id, stat }, price === null || (!legacy && progress!.points < price));
        button.setAttribute('aria-label', `Train ${statName[stat]}`);
        if (price !== null) button.setAttribute('aria-description', legacy ? `Uses one legacy training credit now. The next paid tier costs ${price} coins.` : `Next tier costs ${price} coins.`);
        line.append(label, track, button); bars.append(line);
      }
      detail.append(bars);
      detail.append(el('p', `${chosen.training} legacy training credit${chosen.training === 1 ? '' : 's'} available`));
      detail.append(actionButton(chosen.id === progress!.mountId ? 'This is your horse' : 'Ride this horse', `ride:${chosen.id}`, { type: 'mount', id: chosen.id }, chosen.id === progress!.mountId));
    } else {
      detail.append(el('h3', 'Starter horse'));
      detail.append(el('p', 'Ride the starter while you collect your first catalog horse.'));
      detail.append(actionButton(progress!.mountId === null ? 'Starter is mounted' : 'Ride starter horse', 'ride:starter', { type: 'mount', id: null }, progress!.mountId === null));
    }
    if (chosen) detail.append(actionButton('Ride starter horse', 'ride:starter', { type: 'mount', id: null }, progress!.mountId === null));
    content.append(detail);
    const book = el('button', 'Open Collection Book'); book.type = 'button'; book.dataset.key = 'book:open';
    book.addEventListener('click', () => { bookOpen = true; focusKey = 'book:back'; render(); }); content.append(book);
  }

  function renderBook(content: HTMLElement): void {
    const owned = new Set(progress!.stable.map(mount => mount.number));
    const portraitImages: HTMLImageElement[] = [];
    const back = el('button', 'Back to Corral'); back.type = 'button'; back.dataset.key = 'book:back'; back.addEventListener('click', () => { bookOpen = false; focusKey = 'book:open'; render(); }); content.append(back);
    const ownedCount = BOOK_HORSES.filter(horse => owned.has(horse.number)).length;
    content.append(el('p', `${ownedCount} / ${BOOK_HORSES.length} collected · Scroll to explore the collection.`));
    for (const horse of BOOK_HORSES) {
      const collected = owned.has(horse.number); const card = el('article'); card.className = `nr-town-book-card${collected ? ' is-collected' : ' is-unknown'}`;
      card.append(el('h3', `#${horse.number} ${horse.name}`));
      if (collected) {
        const image = el('img'); image.className = 'nr-town-book-portrait';
        image.alt = `${horse.name}, horse number ${horse.number}`;
        image.dataset.horseNumber = String(horse.number);
        portraitImages.push(image); card.append(image);
        const attributes = el('dl'); attributes.className = 'nr-town-book-attributes';
        const rows: readonly [string, string | number][] = [
          ['Build', horse.body], ['Mane', horse.mane], ['Tail', horse.tail],
          ['Size', horse.appearance.size], ['Coat', horse.recipe],
          ['Speed', horse.stats.speed], ['Acceleration', horse.stats.acceleration],
          ['Turning', horse.stats.turning], ['Stamina', horse.stats.stamina],
        ];
        for (const [label, value] of rows) {
          attributes.append(el('dt', label), el('dd', String(value)));
        }
        card.append(attributes);
        const fact = breedFact(horse.name);
        if (fact) {
          const note = el('p', fact.text); note.className = 'nr-town-breed-fact';
          const source = el('a', `Breed info: ${fact.source}`); source.href = fact.url; source.target = '_blank'; source.rel = 'noopener noreferrer';
          card.append(note, source);
        } else {
          card.append(el('p', `Coat and build notes: ${horse.recipe}.`));
        }
      } else {
        card.append(el('p', 'Find this horse on the range and bring it back to your Corral to see its portrait and attributes.'));
      }
      content.append(card);
    }
    const loadPortrait = (image: HTMLImageElement) => {
      const number = Number(image.dataset.horseNumber);
      const url = callbacks.detailPortrait?.(number) ?? portrait(number, image.alt)?.src;
      if (url) image.src = url;
    };
    if (typeof IntersectionObserver !== 'undefined') {
      collectionPortraits = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const image = entry.target as HTMLImageElement;
          loadPortrait(image);
          collectionPortraits?.unobserve(image);
        }
      }, { root: content, rootMargin: '160px 0px' });
      portraitImages.forEach(image => collectionPortraits!.observe(image));
    } else portraitImages.forEach(loadPortrait);
  }

  function renderOutfitter(content: HTMLElement): void {
    const active = activeMount();
    content.append(el('p', active ? `Previewing tack on ${mountTitle(active)}. Blankets and hats are cosmetic.` : 'Blankets and hats are cosmetic. Your starter horse is ready for tack.'));
    const activeView = el('article'); activeView.className = 'nr-town-card nr-town-active-horse';
    const activeImage = active ? portrait(active.number, catalogHorse(active.number)?.name ?? `Horse ${active.number}`) : undefined;
    if (activeImage) activeImage.classList.add('nr-town-detail-image');
    activeView.append(el('h3', active ? mountTitle(active) : 'Starter horse'));
    if (activeImage) activeView.append(activeImage);
    const previewColor = el('span'); previewColor.className = 'nr-town-preview-swatch'; previewColor.style.backgroundColor = `#${(GEAR.find(item => item.id === (previewId ?? progress!.equipped[gearTab]))?.color ?? 0xe9c97f).toString(16).padStart(6, '0')}`;
    previewColor.setAttribute('aria-label', previewId ? `Previewing ${GEAR.find(item => item.id === previewId)?.name ?? 'item'}` : `Equipped ${slotName[gearTab]}`);
    activeView.append(previewColor); content.append(activeView);
    const tabs = el('nav'); tabs.className = 'nr-town-gear-tabs'; tabs.setAttribute('aria-label', 'Outfitter categories');
    for (const slot of gearTabs) {
      const button = el('button', slotName[slot]); button.type = 'button'; button.dataset.key = `gear-tab:${slot}`; button.setAttribute('aria-pressed', String(slot === gearTab));
      button.addEventListener('click', () => { gearTab = slot; focusKey = button.dataset.key!; previewId = null; callbacks.preview?.(null); render(); }); tabs.append(button);
    }
    content.append(tabs);
    const equippedId = progress!.equipped[gearTab]; const equipped = GEAR.find(item => item.id === equippedId);
    const card = el('article'); card.className = 'nr-town-card nr-town-equipped'; card.append(el('h3', `Equipped ${slotName[gearTab]}`));
    card.append(el('p', equipped?.name ?? 'None'));
    card.append(actionButton(`Unequip ${slotName[gearTab]}`, `unequip:${gearTab}`, { type: 'unequip', slot: gearTab }, !equippedId));
    content.append(card);
    for (const gear of GEAR.filter(item => item.slot === gearTab)) {
      const level = progress!.gear[gear.id] ?? 0; const itemCard = el('article'); itemCard.className = 'nr-town-card';
      const title = el('h3', gear.name); const swatch = el('span'); swatch.className = 'nr-town-color'; swatch.style.backgroundColor = `#${gear.color.toString(16).padStart(6, '0')}`; title.append(' ', swatch);
      itemCard.append(title, el('p', gear.description), el('p', `${level ? `Level ${level}/${gear.maxLevel}` : 'Not owned'} · ${level && progress!.equipped[gear.slot] === gear.id ? 'Equipped' : level ? 'Owned' : 'Not owned'}`));
      if (gear.slot === 'lasso') {
        const effects = gearEffects(gear, Math.max(1, level)); const meters = el('div'); meters.className = 'nr-town-effect-meters';
        for (const key of ['loop', 'throwSpeed', 'reach', 'grip'] as const) {
          const row = el('div'); row.className = 'nr-town-effect-row'; row.append(el('span', effectName[key]));
          const meter = el('span'); meter.className = 'nr-town-bar'; meter.setAttribute('role', 'meter'); meter.setAttribute('aria-label', effectName[key]); meter.setAttribute('aria-valuemin', '1'); meter.setAttribute('aria-valuemax', '2'); meter.setAttribute('aria-valuenow', String(effects[key]));
          const fill = el('span'); fill.style.width = `${Math.max(0, Math.min(100, (effects[key] - 1) * 100))}%`; meter.append(fill); row.append(meter, el('b', `${effects[key].toFixed(2)}×`)); meters.append(row);
        }
        itemCard.append(meters);
      } else if (gear.slot === 'saddle') itemCard.append(el('p', 'Improves turning and riding control.'));
      else itemCard.append(el('p', 'Cosmetic only · no stat or lasso effect'));
      const preview = el('button', `Preview ${gear.name}`); preview.type = 'button'; preview.dataset.key = `preview:${gear.id}`; preview.setAttribute('aria-pressed', String(previewId === gear.id));
      preview.addEventListener('click', () => { previewId = previewId === gear.id ? null : gear.id; callbacks.preview?.(previewId ? gear : null); focusKey = preview.dataset.key!; render(); });
      if (previewId === gear.id) swatch.classList.add('nr-town-color-selected'); itemCard.append(preview);
      if (!level) itemCard.append(actionButton(`Buy · ${gear.price} coins`, `buy:${gear.id}`, { type: 'buy', id: gear.id }, progress!.points < gear.price));
      else {
        itemCard.append(actionButton(`Equip ${gear.name}`, `equip:${gear.id}`, { type: 'equip', id: gear.id }, progress!.equipped[gear.slot] === gear.id));
        if (level < gear.maxLevel) { const price = upgradePrice(gear, level); itemCard.append(actionButton(`Upgrade · ${price} coins`, `upgrade:${gear.id}`, { type: 'upgrade', id: gear.id }, progress!.points < price)); }
      }
      content.append(itemCard);
    }
  }

  function moveFocus(delta: number): void {
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; if (!buttons.length) return;
    let index = buttons.findIndex(button => button.dataset.key === focusKey); index = (index + delta + buttons.length) % buttons.length;
    focusKey = buttons[index].dataset.key ?? ''; buttons.forEach((button, i) => button.classList.toggle('nr-focused', i === index));
    buttons[index].focus({ preventScroll: true }); buttons[index].scrollIntoView({ block: 'nearest' });
  }

  return {
    get open() { return isOpen; },
    show(next, section) {
      progress = next; place = section ?? (next.stable.length ? 'corral' : 'outfitter'); bookOpen = false;
      inspectId = next.mountId ?? next.stable.at(-1)?.id; gearTab = 'lasso';
      focusKey = place === 'corral' ? (inspectId ? `horse:${inspectId}` : 'book:open') : `gear-tab:${gearTab}`;
      isOpen = true; root.hidden = false; render();
    },
    handle(event) {
      if (!isOpen || event.type !== 'action') return;
      if (event.action === 'back' || event.action === 'menu') { callbacks.close(); return; }
      if (bookOpen && (event.action === 'up' || event.action === 'down')) {
        const content = root.querySelector<HTMLElement>('.nr-town-grid');
        content?.scrollBy({ top: (event.action === 'down' ? 1 : -1) * Math.max(180, content.clientHeight * 0.7), behavior: 'smooth' });
        return;
      }
      if (event.action === 'up' || event.action === 'left') moveFocus(-1);
      else if (event.action === 'down' || event.action === 'right') moveFocus(1);
      else if (event.action === 'confirm') root.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(focusKey)}"]`)?.click();
    },
    hide() { previewId = null; callbacks.preview?.(null); isOpen = false; root.hidden = true; },
    destroy() { previewId = null; callbacks.preview?.(null); isOpen = false; root.remove(); },
  };
}
