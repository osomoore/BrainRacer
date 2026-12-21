const files = import.meta.glob<string>('./profiles/horse-*.png', { eager: true, query: '?url', import: 'default' });

export function devProfileStills(number: number): string {
  return files[`./profiles/horse-${String(number).padStart(3, '0')}.png`];
}
