import { STUNT_DEBUG } from '../config';

interface CanvasSize { width: number; height: number }

export function canvasPixelBytes(canvases: Iterable<CanvasSize>): number {
  let bytes = 0;
  for (const { width, height } of canvases) bytes += width * height * 4;
  return bytes;
}

export function formatDebugError(reason: unknown): string {
  if (!(reason instanceof Error)) return String(reason);
  const heading = reason.toString();
  const stack = reason.stack ?? '';
  const trace = (stack.startsWith(heading) ? stack.slice(heading.length).trimStart() : stack)
    .split('\n', STUNT_DEBUG.stackLines).join('\n');
  return trace ? `${heading}\n${trace}` : heading;
}

let enabled: boolean = STUNT_DEBUG.showButton && readEnabled();
let lastError: string | undefined;
const listeners = new Set<() => void>();

function readEnabled(): boolean {
  try { return globalThis.localStorage?.getItem(STUNT_DEBUG.storageKey) === '1'; }
  catch { return false; }
}

export function debugEnabled(): boolean { return enabled; }
export function lastDebugError(): string | undefined { return lastError; }

export function toggleDebug(): void {
  enabled = !enabled;
  try { globalThis.localStorage?.setItem(STUNT_DEBUG.storageKey, enabled ? '1' : '0'); }
  catch { /* Storage can be disabled. The toggle still works for this session. */ }
  for (const listener of listeners) listener();
}

export function recordDebugError(reason: unknown): void {
  try { lastError = formatDebugError(reason); }
  catch { lastError = 'Unknown error'; }
  for (const listener of listeners) listener();
}

export function subscribeDebug(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
