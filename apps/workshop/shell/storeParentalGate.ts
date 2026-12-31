/** Store-build grown-up check. This module is DOM-only and deliberately independent of Phaser. */
import { appendGateDigit, makeGateQuestion, type GateQuestion } from '../../../shared/adminGate';
import { createMenuInput, type MenuAction } from '../../../shared/input/menuInput';
import { isStore } from '../platform/target';
import { WS_ADMIN } from '../config';

const STORE_GATE_MIN = 8;
const STORE_GATE_MAX = 19;

export type StoreGateQuestion = GateQuestion;

export function makeStoreGateQuestion(rng: () => number = Math.random): StoreGateQuestion {
  return makeGateQuestion(rng, STORE_GATE_MIN, STORE_GATE_MAX);
}

export function isStoreGateAnswer(question: StoreGateQuestion, entered: string): boolean {
  return /^\d+$/.test(entered) && entered === String(question.answer);
}

type ResolveGate = (allowed: boolean) => void;
let pendingGate: Promise<boolean> | undefined;

/** Ask a randomized multiplication question using touch, mouse, keyboard, or any connected gamepad. */
export function requireParentalGate(): Promise<boolean> {
  if (!isStore) return Promise.resolve(true);
  if (pendingGate) return Promise.resolve(false);
  pendingGate = new Promise((resolve) => {
    let settled = false;
    let entered = '';
    let typedDirectly = false;
    let focus = 0;
    let raf = 0;
    const question = makeStoreGateQuestion();
    // Older Fire tablet WebViews discard declarations that use dvh.
    const viewportHeight = CSS.supports('height', '1dvh') ? 'dvh' : 'vh';
    const root = document.createElement('div');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Grown-ups only');
    Object.assign(root.style, {
      position: 'fixed', inset: '0', zIndex: '2147483600', background: '#101d3b', color: '#fff',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '8px 12px', boxSizing: 'border-box', overflowY: 'auto',
      font: 'bold 44px Arial, sans-serif', textAlign: 'center',
    });
    const panel = document.createElement('div');
    Object.assign(panel.style, { width: 'min(100%, 920px)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: `clamp(4px, 1.2${viewportHeight}, 12px)`, margin: 'auto' });
    root.append(panel);
    document.body.append(root);

    const finish: ResolveGate = (allowed) => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(raf);
      input.dispose();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVisibility);
      root.remove();
      resolve(allowed);
    };
    const title = document.createElement('div');
    title.textContent = 'Grown-ups only!';
    title.style.color = '#ffd43b';
    title.style.fontSize = `clamp(24px, 7${viewportHeight}, 52px)`;
    const prompt = document.createElement('div');
    prompt.textContent = `${question.a} × ${question.b} = ?`;
    prompt.style.fontSize = `clamp(28px, 8${viewportHeight}, 64px)`;
    const answer = document.createElement('div');
    answer.setAttribute('aria-live', 'polite');
    Object.assign(answer.style, { width: 'min(100%, 320px)', minHeight: `clamp(42px, 12${viewportHeight}, 90px)`, padding: '4px 16px', boxSizing: 'border-box', background: '#fff', color: '#14213d', borderRadius: '14px', fontSize: prompt.style.fontSize });
    panel.append(title, prompt, answer);

    const controls: HTMLButtonElement[] = [];
    const grid = document.createElement('div');
    const keypadStyle = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: `clamp(4px, 1${viewportHeight}, 10px)`, width: 'min(100%, 600px)' };
    Object.assign(grid.style, keypadStyle);
    panel.append(grid);
    const styleButton = (button: HTMLButtonElement): void => {
      Object.assign(button.style, {
        minHeight: `clamp(44px, 9${viewportHeight}, 64px)`, border: '4px solid #fff', borderRadius: '12px', background: '#ffd43b', color: '#14213d',
        font: `bold clamp(22px, 6${viewportHeight}, 44px) Arial, sans-serif`, cursor: 'pointer', touchAction: 'manipulation',
      });
    };
    const addButton = (label: string, run: () => void, parent: HTMLElement = grid): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label; button.setAttribute('aria-label', label); styleButton(button);
      controls.push(button); parent.append(button);
      button.addEventListener('click', () => { focus = controls.indexOf(button); run(); setFocus(); });
      return button;
    };
    const updateAnswer = (): void => { answer.textContent = entered || ' '; };
    for (let digit = 1; digit <= 9; digit++) addButton(String(digit), () => { typedDirectly = false; entered = appendGateDigit(entered, digit, WS_ADMIN.gateMaxDigits); updateAnswer(); });
    const actions = document.createElement('div');
    Object.assign(actions.style, keypadStyle);
    panel.append(actions);
    addButton('Clear', () => { typedDirectly = false; entered = ''; updateAnswer(); }, actions);
    addButton('0', () => { typedDirectly = false; entered = appendGateDigit(entered, 0, WS_ADMIN.gateMaxDigits); updateAnswer(); }, actions);
    addButton('Submit', () => { if (isStoreGateAnswer(question, entered)) finish(true); else finish(false); }, actions);
    const cancelRow = document.createElement('div'); panel.append(cancelRow);
    addButton('Cancel', () => finish(false), cancelRow);

    const setFocus = (): void => {
      controls.forEach((button, index) => {
        button.style.outline = index === focus ? '5px solid #7ee7ff' : '';
        button.style.outlineOffset = index === focus ? '3px' : '';
      });
      controls[focus]?.focus({ preventScroll: true });
      controls[focus]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const moveFocus = (action: Extract<MenuAction, 'left' | 'right' | 'up' | 'down'>): void => {
      const current = controls[focus];
      if (!current) return;
      const a = current.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
      let best = -1, bestScore = Number.POSITIVE_INFINITY;
      controls.forEach((candidate, index) => {
        if (index === focus) return;
        const r = candidate.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
        const forward = action === 'left' ? -dx : action === 'right' ? dx : action === 'up' ? -dy : dy;
        if (forward <= 0) return;
        const cross = action === 'left' || action === 'right' ? Math.abs(dy) : Math.abs(dx);
        const score = forward + cross * 2.5;
        if (score < bestScore) { best = index; bestScore = score; }
      });
      focus = best < 0 ? (focus + (action === 'left' || action === 'up' ? controls.length - 1 : 1)) % controls.length : best;
    };
    const handle = (action: MenuAction): void => {
      if (settled) return;
      if (action === 'back') { finish(false); return; }
      if (action === 'left' || action === 'up' || action === 'right' || action === 'down') moveFocus(action);
      else if (action === 'confirm') controls[focus]?.click();
      setFocus();
    };
    const onKey = (event: KeyboardEvent): void => {
      const code = event.code || event.key;
      if (code === 'Tab') {
        event.preventDefault(); event.stopImmediatePropagation();
        focus = (focus + (event.shiftKey ? controls.length - 1 : 1)) % controls.length; setFocus(); return;
      }
      if (/^(Digit|Numpad)\d$/.test(code)) {
        event.preventDefault(); event.stopImmediatePropagation();
        const digit = Number(code.slice(-1));
        typedDirectly = true;
        entered = appendGateDigit(entered, digit, WS_ADMIN.gateMaxDigits); updateAnswer();
        return;
      }
      const remoteBack = ['Escape', 'Backspace', 'BrowserBack', 'GoBack', 'XF86Back', 'TVBack', 'Back'].includes(code);
      if (remoteBack) { event.preventDefault(); event.stopImmediatePropagation(); finish(false); return; }
      if (event.code === 'Delete') { event.preventDefault(); event.stopImmediatePropagation(); entered = entered.slice(0, -1); updateAnswer(); return; }
      const remoteSelect = ['Enter', 'NumpadEnter', 'Space', 'Select', 'TVSelect', 'XF86Select'].includes(code);
      if (remoteSelect) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (typedDirectly && entered && (code === 'Enter' || code === 'NumpadEnter')) {
          if (isStoreGateAnswer(question, entered)) finish(true); else finish(false);
        } else controls[focus]?.click();
        return;
      }
      if (code.startsWith('Arrow')) {
        const direction = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[code as 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'];
        if (direction) { event.preventDefault(); event.stopImmediatePropagation(); moveFocus(direction); setFocus(); }
      }
    };
    const onVisibility = (): void => { if (document.visibilityState === 'hidden') finish(false); };
    // Document capture prevents the game's window-level input router from seeing gate key presses.
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVisibility);
    const input = createMenuInput();
    const poll = (): void => {
      if (settled) return;
      input.poll().forEach(handle);
      raf = requestAnimationFrame(poll);
    };
    setFocus();
    raf = requestAnimationFrame(poll);
  });
  const active = pendingGate;
  return active.finally(() => { if (pendingGate === active) pendingGate = undefined; });
}
