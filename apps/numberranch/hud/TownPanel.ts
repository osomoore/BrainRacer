import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { GEAR, gearEffects, trainingPrice, upgradePrice, type Gear, type GearSlot, type Mount, type StatKey, type TownAction, type TownProgress } from '../logic/progression';
import { catalogHorse, horseCatalog } from '../catalog/catalog';
import { breedFact } from '../catalog/breedFacts';
import './TownPanel.css';

export interface TownPanelCallbacks {
  dispatch: (action: TownAction) => TownProgress;
  close: () => void;
  enterCorral?: () => TownProgress;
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
  let focusKey = '';
  let previewId: string | null = null;
  let collectionPortraits: IntersectionObserver | undefined;
  let lazyImages: HTMLImageElement[] = [];
  const openTraining = new Set<string>();

  const activeMount = (): Mount | undefined => progress?.stable.find(mount => mount.id === progress!.mountId);
  const mountTitle = (mount: Mount) => `#${mount.number} ${catalogHorse(mount.number)?.name ?? `Horse #${mount.number}`}`;
  const portrait = (number: number, alt: string, silhouette = false): HTMLImageElement | undefined => {
    const src = callbacks.portrait?.(number, silhouette);
    if (!src) return undefined;
    const image = el('img'); image.className = 'nr-town-horse'; image.src = src; image.alt = alt; return image;
  };

  function lazyPortrait(number: number, alt: string, className: string, silhouette = false): HTMLImageElement {
    const image = el('img'); image.className = className; image.alt = alt;
    image.dataset.horseNumber = String(number); image.dataset.silhouette = String(silhouette); lazyImages.push(image); return image;
  }

  function observeLazyPortraits(content: HTMLElement): void {
    const load = (image: HTMLImageElement) => {
      const number = Number(image.dataset.horseNumber);
      const url = image.dataset.silhouette === 'true'
        ? callbacks.portrait?.(number, true)
        : callbacks.detailPortrait?.(number) ?? callbacks.portrait?.(number);
      if (url) image.src = url;
    };
    if (typeof IntersectionObserver === 'undefined') { lazyImages.forEach(load); return; }
    collectionPortraits = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const image = entry.target as HTMLImageElement;
        load(image); collectionPortraits?.unobserve(image);
      }
    }, { root: content, rootMargin: '160px 0px' });
    lazyImages.forEach(image => collectionPortraits!.observe(image));
  }

  function appendCatalogAttributes(card: HTMLElement, horse: (typeof horseCatalog)[number], mount?: Mount): void {
    const attributes = el('dl'); attributes.className = 'nr-town-book-attributes';
    const rows: readonly [string, string | number][] = [
      ['Build', horse.body], ['Mane', horse.mane], ['Tail', horse.tail],
      ['Size', horse.appearance.size], ['Coat', horse.recipe],
      ...stats.map((stat): [string, string] => [statName[stat], mount
        ? `${mount.stats[stat]}/${mount.maxStats[stat]}` : String(horse.stats[stat])]),
    ];
    for (const [label, value] of rows) attributes.append(el('dt', label), el('dd', String(value)));
    card.append(attributes);
    const fact = breedFact(horse.name);
    if (fact) {
      const note = el('p', fact.text); note.className = 'nr-town-breed-fact';
      const source = el('a', `Breed info: ${fact.source}`); source.href = fact.url;
      source.target = '_blank'; source.rel = 'noopener noreferrer';
      card.append(note, source);
    }
  }

  function actionButton(label: string, key: string, action: TownAction, disabled = false, focusAfter?: string): HTMLButtonElement {
    const button = el('button', label); button.type = 'button'; button.dataset.key = key; button.disabled = disabled;
    button.addEventListener('click', () => { focusKey = focusAfter ?? key; previewId = null; callbacks.preview?.(null); progress = callbacks.dispatch(action); render(); });
    return button;
  }

  function render(): void {
    if (!progress) return;
    const beforeFocus = focusKey || (root.querySelector<HTMLButtonElement>(':focus')?.dataset.key ?? '');
    const lastContent = root.querySelector<HTMLElement>('.nr-town-grid');
    const scroll = lastContent?.dataset.section === `${place}:${bookOpen}:${gearTab}` ? lastContent.scrollTop : 0;
    collectionPortraits?.disconnect(); collectionPortraits = undefined; lazyImages = [];
    root.replaceChildren();
    const head = el('header'); head.className = 'nr-town-head';
    const title = el('h2', `${playerName} · ${place === 'corral' ? 'Corral' : 'Outfitter'}`);
    const balances = el('div'); balances.className = 'nr-town-balances';
    balances.append(el('span', `Wallet: ${progress.points} coins`), el('span', `Score: ${progress.score}`));
    const close = el('button', 'Close'); close.className = 'nr-town-close'; close.type = 'button'; close.dataset.key = 'close'; close.addEventListener('click', callbacks.close);
    const sections = el('nav'); sections.className = 'nr-town-gear-tabs'; sections.setAttribute('aria-label', 'Town sections');
    for (const section of ['corral', 'outfitter'] as const) {
      const button = el('button', section === 'corral' ? 'Corral' : 'Outfitter');
      button.type = 'button'; button.dataset.key = `section:${section}`;
      button.setAttribute('aria-pressed', String(place === section));
      button.addEventListener('click', () => { if (section === 'corral' && place !== section) progress = callbacks.enterCorral?.() ?? progress; place = section; bookOpen = false; focusKey = button.dataset.key!; previewId = null; callbacks.preview?.(null); render(); });
      sections.append(button);
    }
    head.append(title, balances, sections, close); root.append(head);

    const content = el('div'); content.className = 'nr-town-grid'; content.dataset.section = `${place}:${bookOpen}:${gearTab}`; root.append(content);

    if (place === 'corral') renderCorral(content);
    else renderOutfitter(content);
    observeLazyPortraits(content);
    content.scrollTop = scroll;
    const candidate = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), .nr-town-training-details > summary')].find(item => item.dataset.key === beforeFocus)
      ?? root.querySelector<HTMLElement>('button:not(:disabled), .nr-town-training-details > summary');
    if (candidate) { candidate.classList.add('nr-focused'); candidate.focus({ preventScroll: true }); focusKey = candidate.dataset.key ?? ''; }
  }

  function renderCorral(content: HTMLElement): void {
    if (bookOpen) { renderBook(content); return; }
    content.append(el('p', 'Your horses, newest first. Scroll the Corral to see each horse, its traits, and training.'));
    const stable = [...progress!.stable].reverse();
    for (const mount of stable) {
      const horse = catalogHorse(mount.number);
      if (!horse) continue;
      const card = el('article'); card.className = 'nr-town-owned-card'; card.dataset.mountId = mount.id;
      const head = el('header'); head.className = 'nr-town-owned-head'; head.append(el('h3', mountTitle(mount)));
      const mounted = mount.id === progress!.mountId;
      head.append(actionButton(mounted ? 'Mounted' : `Ride ${mountTitle(mount)}`, `ride:${mount.id}`, { type: 'mount', id: mount.id }, mounted, `training:${mount.id}`));
      card.append(head, lazyPortrait(mount.number, `${horse.name}, horse number ${mount.number}`, 'nr-town-owned-portrait'));
      const info = el('div'); info.className = 'nr-town-owned-info'; appendCatalogAttributes(info, horse, mount); card.append(info);
      const training = el('details'); training.className = 'nr-town-training-details'; training.open = openTraining.has(mount.id);
      const summary = el('summary', 'Training'); summary.dataset.key = `training:${mount.id}`;
      summary.setAttribute('aria-label', `Training for ${mountTitle(mount)}`);
      training.addEventListener('toggle', () => {
        if (training.open) openTraining.add(mount.id); else openTraining.delete(mount.id);
      });
      training.append(summary);
      const bars = el('div'); bars.className = 'nr-town-training-bars';
      for (const stat of stats) {
        const current = mount.stats[stat], max = mount.maxStats[stat];
        const hasTrainingData = Boolean(mount.baseStats && mount.bonuses);
        const cap = hasTrainingData ? Math.max(0, max - mount.baseStats![stat]) : max;
        const earned = hasTrainingData ? Math.max(0, Math.min(cap, mount.bonuses![stat])) : current;
        const line = el('div'); line.className = 'nr-town-training-row';
        const label = el('span', `${statName[stat]} ${current}/${max}`);
        const track = el('span'); track.className = 'nr-town-bar'; track.setAttribute('role', 'meter'); track.setAttribute('aria-label', `${statName[stat]} training bonus`); track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(cap)); track.setAttribute('aria-valuenow', String(earned));
        const fill = el('span'); fill.style.width = `${cap > 0 ? Math.min(100, earned / cap * 100) : 0}%`; track.append(fill);
        const price = trainingPrice(mount, stat);
        const legacy = mount.training > 0;
        const button = actionButton(price === null ? `Train ${statName[stat]} - Maxed` : legacy ? `Train ${statName[stat]} - Use 1 legacy credit` : `Train ${statName[stat]} - ${price} coins`, `train:${mount.id}:${stat}`, { type: 'train', id: mount.id, stat }, price === null || (!legacy && progress!.points < price));
        button.setAttribute('aria-label', `Train ${statName[stat]}`);
        if (price !== null) button.setAttribute('aria-description', legacy ? `Uses one legacy training credit now. The next paid tier costs ${price} coins.` : `Next tier costs ${price} coins.`);
        line.append(label, track, button); bars.append(line);
      }
      training.append(bars, el('p', `${mount.training} legacy training credit${mount.training === 1 ? '' : 's'} available`));
      card.append(training); content.append(card);
    }
    if (!stable.length) content.append(el('p', 'No horses yet. Ride to the Corral after your next trip to start your stable.'));
    const starter = el('article'); starter.className = 'nr-town-card nr-town-starter-card';
    starter.append(el('h3', 'Starter horse'), el('p', stable.length ? 'Your original horse is always ready to ride.' : 'Ride the starter while you collect your first catalog horse.'));
    starter.append(actionButton(progress!.mountId === null ? 'Mounted starter horse' : 'Ride starter horse', 'ride:starter', { type: 'mount', id: null }, progress!.mountId === null));
    content.append(starter);
    const book = el('button', 'Open Collection Book'); book.type = 'button'; book.dataset.key = 'book:open';
    book.addEventListener('click', () => { bookOpen = true; focusKey = 'book:back'; render(); }); content.append(book);
  }
  function renderBook(content: HTMLElement): void {
    const owned = new Set(progress!.stable.map(mount => mount.number));
    const back = el('button', 'Back to Corral'); back.type = 'button'; back.dataset.key = 'book:back'; back.addEventListener('click', () => { bookOpen = false; focusKey = 'book:open'; render(); }); content.append(back);
    const ownedCount = BOOK_HORSES.filter(horse => owned.has(horse.number)).length;
    content.append(el('p', `${ownedCount} / ${BOOK_HORSES.length} collected · Scroll to explore the collection.`));
    for (const horse of BOOK_HORSES) {
      const collected = owned.has(horse.number); const card = el('article'); card.className = `nr-town-book-card${collected ? ' is-collected' : ' is-unknown'}`;
      card.append(el('h3', collected ? `#${horse.number} ${horse.name}` : horse.name));
      if (collected) {
        card.append(lazyPortrait(horse.number, `${horse.name}, horse number ${horse.number}`, 'nr-town-book-portrait'));
        appendCatalogAttributes(card, horse);
      } else {
        const image = lazyPortrait(horse.number, '', 'nr-town-book-outline', true);
        image.setAttribute('aria-hidden', 'true'); card.append(image);
      }
      content.append(card);
    }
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

  function focusTargets(): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('button:not(:disabled), .nr-town-training-details > summary')]
      .filter(item => item.tagName === 'SUMMARY' || !item.closest('details:not([open])'));
  }

  function moveFocus(delta: number): void {
    const items = focusTargets();
    if (!items.length) return;
    let index = items.findIndex(item => item.dataset.key === focusKey); index = (index + delta + items.length) % items.length;
    focusKey = items[index].dataset.key ?? ''; items.forEach((item, i) => item.classList.toggle('nr-focused', i === index));
    items[index].focus({ preventScroll: true }); items[index].scrollIntoView({ block: 'nearest' });
  }

  return {
    get open() { return isOpen; },
    show(next, section) {
      progress = next; place = section ?? (next.stable.length ? 'corral' : 'outfitter'); bookOpen = false;
      const newest = next.stable.at(-1);
      gearTab = 'lasso';
      focusKey = place === 'corral' ? (newest ? `training:${newest.id}` : 'ride:starter') : `gear-tab:${gearTab}`;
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
      else if (event.action === 'confirm') focusTargets().find(item => item.dataset.key === focusKey)?.click();
    },
    hide() { collectionPortraits?.disconnect(); collectionPortraits = undefined; previewId = null; callbacks.preview?.(null); isOpen = false; root.hidden = true; },
    destroy() { collectionPortraits?.disconnect(); collectionPortraits = undefined; previewId = null; callbacks.preview?.(null); isOpen = false; root.remove(); },
  };
}
