import { describe, expect, it } from 'vitest';
import { canvasPixelBytes, formatDebugError } from './debugInfo';

describe('stunt debug info', () => {
  it('sums RGBA pixel bytes across canvas sizes', () => {
    expect(canvasPixelBytes([])).toBe(0);
    expect(canvasPixelBytes([{ width: 1024, height: 512 }, { width: 8, height: 2 }])).toBe(2_097_216);
  });

  it('shows the error message and the first three stack lines', () => {
    const error = new Error('Step failed');
    error.stack = 'Error: Step failed\n    at one\n    at two\n    at three\n    at four';
    expect(formatDebugError(error)).toBe('Error: Step failed\nat one\n    at two\n    at three');
  });

  it('keeps the message when a stack is missing and accepts plain strings', () => {
    const error = new Error('Rejected');
    error.stack = undefined;
    expect(formatDebugError(error)).toBe('Error: Rejected');
    expect(formatDebugError('GPU context lost')).toBe('GPU context lost');
  });
});
