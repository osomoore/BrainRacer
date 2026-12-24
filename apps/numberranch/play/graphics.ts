import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { makeRenderMetrics } from '../../../shared/horse-renderer/metrics';
import { makeRenderControls, type RenderSettings } from '../../../shared/horse-renderer/settings';
import { INITIAL_GRAPHICS, PASTURE_SETTINGS, PHONE_GRAPHICS } from '../config';
import { saveNextPasture, validWorldSeed, type NextPasture } from './pastureSettings';
import { DEFAULT_RIDE_TWEAKS, RIDE_TWEAK_FIELDS, saveRideTweaks, type RideTweaks } from '../logic/rideTweaks';
import './rideTweaksMenu.css';

export function makeGraphicsMenu(
  parent: HTMLElement, settings: RenderSettings, change: (key: keyof RenderSettings) => void, leave: () => void,
  nextPasture: Required<NextPasture>, restart: () => void, tweaks: RideTweaks, selectSeed: (seed: number) => void, playerCount: number,
) {
  // The menu's open button now lives per-player, under each non-pad player's name in their HUD
  // (docs/NUMBER_RANCH.md decision 20) — PlayerHud.ts builds it and calls menu.toggle() below.
  const dialog = document.createElement('dialog');
  dialog.className = 'nr-graphics';
  dialog.setAttribute('aria-labelledby', 'nr-ride-settings-heading');
  const heading = document.createElement('h2');
  heading.id = 'nr-ride-settings-heading';
  heading.textContent = 'Ride settings';
  dialog.append(heading);
  const fields = document.createElement('div');
  fields.className = 'nr-graphics-fields';
  const { inputs, size } = makeRenderControls(fields, settings, change, { includeZoom: false });
  const tabs = document.createElement('div');
  tabs.className = 'nr-graphics-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Ride settings');
  const makeTab = (key: string, caption: string, className: string) => {
    const tab = document.createElement('button');
    tab.id = `nr-tab-${key}`;
    tab.type = 'button';
    tab.textContent = caption;
    tab.setAttribute('role', 'tab');
    const panel = document.createElement('section');
    panel.id = `nr-panel-${key}`;
    panel.className = className;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.setAttribute('aria-controls', panel.id);
    tabs.append(tab);
    return { tab, panel };
  };
  const graphicsPage = makeTab('graphics', 'Graphics', 'nr-graphics-panel');
  const tweaksPage = makeTab('tweaks', 'Tweaks', 'nr-tweaks-panel');
  graphicsPage.panel.append(fields);

  const separateLabel = document.createElement('label');
  separateLabel.className = 'nr-tweaks-field';
  const separateInput = document.createElement('input');
  separateInput.type = 'checkbox';
  separateInput.checked = tweaks.separateScreens;
  separateLabel.append('Separate screens', separateInput);
  if (playerCount > 1) tweaksPage.panel.append(separateLabel);
  separateInput.addEventListener('change', () => { tweaks.separateScreens = separateInput.checked; saveRideTweaks(tweaks); });
  const worldStats = document.createElement('p');
  worldStats.className = 'nr-graphics-stats';
  worldStats.setAttribute('aria-label', 'World streaming metrics');
  tweaksPage.panel.append(worldStats);
  const geography = document.createElement('fieldset');
  geography.className = 'nr-geography-fields';
  const legendGeography = document.createElement('legend');
  legendGeography.textContent = 'World geography · applies after Restart ride';
  geography.append(legendGeography);
  const geographyKeys = new Set<keyof typeof RIDE_TWEAK_FIELDS>(['regionAreaPercent', 'riverWidth', 'waterCoverage']);
  const streamingKeys = new Set<keyof typeof RIDE_TWEAK_FIELDS>(['renderRadius', 'buildsPerFrame', 'horseRange']);
  const ridingKeys = (Object.keys(RIDE_TWEAK_FIELDS) as (keyof typeof RIDE_TWEAK_FIELDS)[])
    .filter(key => !streamingKeys.has(key) && !geographyKeys.has(key));
  const tweakFields = [...streamingKeys, ...geographyKeys, ...ridingKeys].map(key => {
    const { label: title, min, max, step, format } = RIDE_TWEAK_FIELDS[key];
    const label = document.createElement('label');
    label.className = 'nr-tweaks-field';
    const caption = document.createElement('span');
    caption.textContent = title;
    const output = document.createElement('span');
    output.className = 'nr-tweaks-value';
    output.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.setAttribute('aria-label', title);
    const refresh = () => {
      input.valueAsNumber = tweaks[key];
      const displayed = format?.(input.valueAsNumber) ?? input.value;
      output.textContent = displayed;
      input.setAttribute('aria-valuetext', displayed);
    };
    refresh();
    input.addEventListener('input', () => {
      tweaks[key] = input.valueAsNumber;
      if (tweaks.zoomAtSpeed < tweaks.zoomAtRest) {
        if (key === 'zoomAtRest') tweaks.zoomAtSpeed = tweaks.zoomAtRest;
        if (key === 'zoomAtSpeed') tweaks.zoomAtRest = tweaks.zoomAtSpeed;
      }
      refreshTweaks();
    });
    label.append(caption, output, input);
    if (geographyKeys.has(key)) {
      if (!geography.parentElement) tweaksPage.panel.append(geography);
      geography.append(label);
    } else tweaksPage.panel.append(label);
    return { input, refresh };
  });
  function refreshTweaks(): void {
    separateInput.checked = tweaks.separateScreens;
    tweakFields.forEach(({ refresh }) => refresh());
    saveRideTweaks(tweaks);
  }
  const resetTweaks = document.createElement('button');
  resetTweaks.type = 'button';
  resetTweaks.textContent = 'Reset ride tweaks';
  resetTweaks.addEventListener('click', () => {
    Object.assign(tweaks, DEFAULT_RIDE_TWEAKS);
    refreshTweaks();
  });
  tweaksPage.panel.append(resetTweaks);
  let activePage = graphicsPage;
  const pages = [graphicsPage, tweaksPage];
  const chooseTab = (selected: typeof activePage) => {
    activePage = selected;
    dialog.classList.toggle('nr-show-tweaks', selected === tweaksPage);
    for (const page of pages) {
      const active = page === activePage;
      page.tab.setAttribute('aria-selected', String(active));
      page.tab.tabIndex = active ? 0 : -1;
      page.panel.hidden = !active;
    }
  };
  for (const page of pages) {
    page.tab.onclick = () => { chooseTab(page); page.tab.focus(); };
  }
  function focusTab(action: 'left' | 'right'): void {
    const page = action === 'left' ? graphicsPage : tweaksPage;
    chooseTab(page);
    page.tab.focus();
  }
  tabs.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    focusTab(event.key === 'ArrowLeft' ? 'left' : 'right');
  });
  chooseTab(graphicsPage);
  const pastureFields = document.createElement('fieldset');
  pastureFields.className = 'nr-pasture-options';
  const legend = document.createElement('legend');
  legend.textContent = 'Next ride';
  pastureFields.append(legend);
  const numberField = (caption: string, value: number, min: number, max: number, inTweaks = false) => {
    const label = document.createElement('label');
    label.textContent = caption;
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.value = String(value);
    label.append(input);
    if (inTweaks) {
      label.className = 'nr-tweaks-field';
      tweaksPage.panel.insertBefore(label, resetTweaks);
    } else pastureFields.append(label);
    return input;
  };
  const herdSize = numberField('Horses at gallop zoom', nextPasture.herdSize, ...PASTURE_SETTINGS.herdRange, true);
  const seed = numberField('World seed', nextPasture.seed, 0, PASTURE_SETTINGS.maxSeed);
  const updateNextPasture = () => {
    if (herdSize.checkValidity() && Number.isInteger(herdSize.valueAsNumber)
      && validWorldSeed(seed.valueAsNumber)) {
      nextPasture.herdSize = herdSize.valueAsNumber;
      if (nextPasture.seed !== seed.valueAsNumber) selectSeed(seed.valueAsNumber);
      nextPasture.seed = seed.valueAsNumber;
      saveNextPasture(nextPasture);
    }
  };
  herdSize.required = seed.required = true;
  herdSize.addEventListener('input', updateNextPasture);
  seed.addEventListener('input', updateNextPasture);
  graphicsPage.panel.append(pastureFields);

  const stats = document.createElement('div');
  stats.className = 'nr-graphics-stats';
  const metrics = makeRenderMetrics(stats);
  const message = document.createElement('output');
  message.className = 'nr-graphics-status';
  message.setAttribute('aria-live', 'polite');
  const actions = document.createElement('div');
  actions.className = 'nr-graphics-actions';
  const resume = document.createElement('button');
  resume.textContent = 'Resume';
  resume.onclick = () => dialog.close();
  const title = document.createElement('button');
  title.textContent = 'Return to title';
  title.onclick = leave;
  const restartRide = document.createElement('button');
  restartRide.textContent = 'Restart ride';
  restartRide.onclick = () => {
    if (!herdSize.reportValidity() || !seed.reportValidity()) return;
    updateNextPasture();
    restart();
  };
  actions.append(resume, restartRide, title);
  const controlsForTab = () => [activePage.tab, ...(activePage === graphicsPage
    ? [...inputs, seed] : [...(playerCount > 1 ? [separateInput] : []), ...tweakFields.map(({ input }) => input), herdSize, resetTweaks]),
    resume, restartRide, title];
  tweaksPage.panel.append(stats);
  dialog.append(tabs, graphicsPage.panel, tweaksPage.panel, message, actions);
  parent.append(dialog);

  const toggle = () => {
    if (dialog.open) dialog.close();
    else {
      dialog.showModal();
      controlsForTab()[1].focus();
    }
  };
  // Release a gear button's focus after closing so driving keys go back to the pasture.
  dialog.addEventListener('close', () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.classList.contains('nr-graphics-button')) active.blur();
  });

  return {
    get open() { return dialog.open; },
    toggle,
    metrics,
    worldStats(text: string) { worldStats.textContent = text; },
    size,
    status(text: string) { message.textContent = text; },
    handle(event: DeviceEvent): void {
      if (event.type === 'admin' || (event.type === 'action' && event.action === 'menu')) {
        toggle();
        return;
      }
      if (!dialog.open || event.type !== 'action') return;
      const controls = controlsForTab();
      const index = Math.max(0, controls.findIndex(control => control === document.activeElement));
      const control = controls[index];
      switch (event.action) {
        case 'back': dialog.close(); break;
        case 'up': controls[(index + controls.length - 1) % controls.length].focus(); break;
        case 'down': controls[(index + 1) % controls.length].focus(); break;
        case 'left':
        case 'right': {
          const delta = event.action === 'left' ? -1 : 1;
          if (control === activePage.tab) focusTab(event.action);
          else if (control instanceof HTMLSelectElement) {
            control.selectedIndex = (control.selectedIndex + delta + control.length) % control.length;
            control.dispatchEvent(new Event('change'));
          } else if (control instanceof HTMLInputElement) {
            if (control.type === 'range' || control.type === 'number') {
              const previous = control.value;
              control.stepUp(delta);
              if (control.value !== previous) control.dispatchEvent(new Event('input'));
            } else if (control.type === 'checkbox' && control.checked !== (delta > 0)) {
              control.click();
            }
          }
          break;
        }
        case 'confirm':
          if (control instanceof HTMLButtonElement || (control instanceof HTMLInputElement && control.type === 'checkbox')) {
            control.click();
          }
          break;
      }
    },
  };
}

/** Keep the current settings when going back through setup. */
export const desktopGraphics: RenderSettings = { ...INITIAL_GRAPHICS };
export const phoneGraphics: RenderSettings = { ...INITIAL_GRAPHICS, ...PHONE_GRAPHICS };
