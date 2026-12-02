import '../../shared/offline';
import { createDeviceInput, type DeviceAction } from '../../shared/input/deviceInput';
import { createProfile, ensureProfiles, getProfile, listProfiles, PROFILE_NAME, resolveActiveProfileId } from '../../shared/profiles';
import { readShared, writeShared } from '../../shared/storage';
import { consumeFamilyJoinCode, isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { gardenCover } from './art';
import { importLegacyGarden } from './storage';
import './style.css';

const LAST_PROFILE = 'jbqGarden.lastProfile';
const RESUME_PROFILE = 'jbqGarden.resumeProfile';
const root = document.querySelector<HTMLElement>('#app')!;
const input = createDeviceInput(window, { keyboard: false });
let screen: 'profiles' | 'create' | 'loading' | 'playing' = 'profiles';
let nameField: HTMLInputElement | undefined;
let submitName: (() => void) | undefined;
let grid: HTMLButtonElement[] = [];

ensureProfiles();
familySync.start();

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
function button(label: string, action: () => void, className = '') {
  const node = element('button', label, className);
  node.type = 'button';
  node.onclick = action;
  return node;
}
function show(title: string, caption: string) {
  root.innerHTML = `<header class="topbar"><a href="./" class="brand" aria-label="JBQ Garden, back to game launcher">
    <span class="brand-mark" aria-hidden="true">✿</span><strong>JBQ Garden</strong></a><nav class="top-actions" aria-label="Profile tools"></nav></header>
    <main class="profile-shell"><canvas class="profile-art" width="144" height="172" aria-hidden="true"></canvas>
    <section class="card profile-card" aria-labelledby="profile-title"></section></main>`;
  const nav = root.querySelector('nav')!;
  if (familySync.enabled) nav.append(button('Family sync', () => openFamilySyncPanel({ onClose: focusStart })));
  gardenCover(root.querySelector('canvas')!);
  const card = root.querySelector<HTMLElement>('.profile-card')!;
  const heading = element('h1', title);
  heading.id = 'profile-title';
  heading.tabIndex = -1;
  card.append(heading, element('p', caption));
  grid = [];
  nameField = undefined;
  submitName = undefined;
  return card;
}
function focusStart() {
  if (screen === 'playing') return;
  const target = screen === 'create' ? grid[0] : root.querySelector<HTMLButtonElement>('.profile-card button');
  target?.focus({ preventScroll: true });
}
function showProfiles(focus = false) {
  screen = 'profiles';
  const card = show('Choose a gardener', 'Pick a family profile to open its garden.');
  const list = element('div', '', 'profile-list');
  const profiles = listProfiles();
  const last = resolveActiveProfileId(readShared<string | undefined>(LAST_PROFILE, undefined));
  const displayed = [...profiles].sort((a, b) => Number(b.id === last) - Number(a.id === last));
  for (const profile of displayed) {
    const choice = button(profile.name, () => void play(profile.id));
    choice.dataset.profile = profile.id;
    if (displayed.some(other => other.id !== profile.id && other.name.toLowerCase() === profile.name.toLowerCase())) {
      choice.append(element('small', new Date(profile.createdAt).toLocaleDateString()));
    }
    list.append(choice);
  }
  list.append(button('New profile', showCreate, 'primary'));
  card.append(list);
  if (focus) focusStart();
}
function showCreate() {
  screen = 'create';
  const card = show('New profile', 'Use up to 10 letters and spaces.');
  const form = element('form', '', 'profile-form');
  const label = element('label', 'Name');
  const field = element('input');
  field.id = 'garden-profile-name';
  label.htmlFor = field.id;
  field.maxLength = PROFILE_NAME.maxLen;
  field.autocomplete = 'off';
  field.autocapitalize = 'words';
  const warning = element('p', '', 'profile-warning');
  warning.setAttribute('role', 'status');
  const letters = element('div', '', 'profile-keys');
  letters.setAttribute('aria-label', 'On-screen keyboard');
  nameField = field;
  const update = (value: string) => {
    field.value = value.slice(0, PROFILE_NAME.maxLen);
    warning.textContent = '';
  };
  const appendLetter = (letter: string) => {
    const text = field.value;
    const initial = !text || text.endsWith(' ');
    update(text + (initial ? letter : letter.toLowerCase()));
  };
  grid = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', letter => button(letter, () => appendLetter(letter)));
  grid.push(button('Space', () => update(field.value + ' ')), button('Erase', () => update(field.value.slice(0, -1))));
  letters.append(...grid);
  const actions = element('div', '', 'tool-row');
  const make = element('button', 'Create profile', 'primary');
  make.type = 'submit';
  actions.append(make, button('Back', () => showProfiles(true)));
  submitName = () => {
    const profile = createProfile(field.value);
    if (profile) void play(profile.id, false);
    else warning.textContent = 'Enter a name using letters and spaces.';
  };
  form.onsubmit = event => { event.preventDefault(); submitName?.(); };
  field.oninput = () => { warning.textContent = ''; };
  form.append(label, field, letters, warning, actions);
  card.append(form);
  focusStart();
}

function resume(id?: string) {
  if (id) {
    try { sessionStorage.setItem(RESUME_PROFILE, id); } catch { /* The picker remains available. */ }
  }
  location.reload();
}
function consumeResume(): string | undefined {
  try {
    const id = sessionStorage.getItem(RESUME_PROFILE);
    sessionStorage.removeItem(RESUME_PROFILE);
    return resolveActiveProfileId(id ?? undefined);
  } catch {
    return undefined;
  }
}

async function play(id: string, sync = true) {
  if (screen === 'loading' || screen === 'playing') return;
  screen = 'loading';
  show('Opening your garden', 'Loading your family profile.');
  try {
    const game = import('./main');
    let canImportLegacy = !familySync.state.code || !sync;
    if (sync && familySync.state.code && navigator.onLine !== false) {
      canImportLegacy = await familySync.syncNow(id);
    }
    const profile = getProfile(resolveActiveProfileId(id));
    if (!profile) { showProfiles(true); return; }
    const { startGarden } = await game;
    if (canImportLegacy) importLegacyGarden(profile.id);
    writeShared(LAST_PROFILE, profile.id);
    screen = 'playing';
    stopProfileListener();
    input.dispose();
    startGarden(profile, resume, canImportLegacy);
  } catch (error) {
    console.error(error);
    showProfiles(true);
    root.querySelector('.profile-card')?.append(element('p', 'Could not open this garden. Try again.', 'profile-warning'));
  }
}

function handlePad(action: DeviceAction) {
  if (isAdminPanelOpen() || screen === 'loading' || screen === 'playing') return;
  const current = document.activeElement as HTMLElement | null;
  if (action === 'back') {
    if (screen === 'create') showProfiles(true);
    else location.assign('./');
    return;
  }
  if (action === 'confirm') {
    if (current instanceof HTMLButtonElement || current instanceof HTMLAnchorElement) current.click();
    else if (current === nameField) submitName?.();
    else focusStart();
    return;
  }
  if (screen === 'create' && nameField) {
    if (action === 'menu') { submitName?.(); return; }
    if (action === 'leftFace') { nameField.value = nameField.value.slice(0, -1); return; }
    if (action === 'topFace') { nameField.value = (nameField.value + ' ').slice(0, PROFILE_NAME.maxLen); return; }
    const index = grid.indexOf(current as HTMLButtonElement);
    if (index >= 0 && (action === 'up' || action === 'down')) {
      if (action === 'up' && index < 7) nameField.focus();
      else if (action === 'down' && index >= grid.length - 7) root.querySelector<HTMLButtonElement>('button[type=submit]')?.focus();
      else grid[index + (action === 'up' ? -7 : 7)]?.focus();
      return;
    }
    if (current?.closest('.profile-form .tool-row') && action === 'up') { grid.at(-1)?.focus(); return; }
  }
  if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
    const controls = Array.from(root.querySelectorAll<HTMLElement>('a[href], button, input'));
    const index = controls.indexOf(current!);
    if (index < 0) { focusStart(); return; }
    const step = action === 'up' || action === 'left' ? -1 : 1;
    controls[(index + step + controls.length) % controls.length]?.focus();
  }
}

function pump() {
  if (screen === 'playing') return;
  for (const event of input.poll()) if (event.type === 'action' && event.device.kind === 'pad') handlePad(event.action);
  requestAnimationFrame(pump);
}
const stopProfileListener = familySync.subscribeProfiles(() => {
  if (screen !== 'profiles') return;
  const prior = document.activeElement;
  const selected = (prior as HTMLElement | null)?.dataset.profile;
  showProfiles(!!prior && root.contains(prior) && !isAdminPanelOpen());
  if (selected && !isAdminPanelOpen()) {
    Array.from(root.querySelectorAll<HTMLButtonElement>('[data-profile]'))
      .find(item => item.dataset.profile === selected)?.focus({ preventScroll: true });
  }
});
showProfiles(true);
const joinCode = consumeFamilyJoinCode();
const resumeId = consumeResume();
if (joinCode && familySync.enabled) openFamilySyncPanel({ joinCode, onClose: focusStart });
else if (resumeId) void play(resumeId, false);
pump();
