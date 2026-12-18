import { describe, expect, it } from 'vitest';
import { engine } from '../logic';
import { completeBirthday, createBirthdayState, queueAdminBirthday } from '../logic/birthday';
import { AdminSandboxes, sandboxSave } from './sandboxes';

describe('AdminSandboxes', () => {
  it('builds once per profile+workshop, rebuilds on demand, never touches the real save', () => {
    const real = engine.newPlayerSave(2);
    const before = JSON.stringify(real);
    const sb = new AdminSandboxes();
    const a = sb.get('p1', 'race', real);
    expect(sb.get('p1', 'race', real)).toBe(a);
    expect(sb.size).toBe(1);
    sb.get('p1', 'dino', real);
    expect(sb.size).toBe(2);
    const b = sb.rebuild('p1', 'race', real);
    expect(sb.get('p1', 'race', real)).toBe(b);
    expect(JSON.stringify(real)).toBe(before);
    sb.clear();
    expect(sb.size).toBe(0);
  });
  it('starts a fresh birthday review and keeps it when the sandbox board is re-dealt', () => {
    const real = engine.newPlayerSave(3);
    const original = { ...createBirthdayState(), assignedStoryId: 'snow-queen' };
    real.workshops.faery = { ...engine.newProgress('faery'), birthday: original };
    const sb = new AdminSandboxes();
    const first = sb.get('p1', 'faery', real);
    expect(first.birthday?.assignedStoryId).toBe('cinderella');

    const birthday = queueAdminBirthday(completeBirthday(first.birthday!, 'cinderella').state);
    sb.set('p1', 'faery', { ...first, birthday, faeryBirthdayBackground: 'cinderella' });
    const rebuilt = sb.rebuild('p1', 'faery', real);
    expect(rebuilt.birthday?.assignedStoryId).toBe('rapunzel');
    expect(rebuilt.faeryBirthdayBackground).toBe('cinderella');
    expect(real.workshops.faery.birthday).toBe(original);
    sb.clear();
    expect(sb.get('p1', 'faery', real).birthday?.assignedStoryId).toBe('cinderella');
  });
  it('seeds differ between calls', () => {
    const sb = new AdminSandboxes();
    expect(sb.nextSeed()).not.toBe(sb.nextSeed());
  });
  it('sandboxSave swaps only the workshop progress', () => {
    const real = engine.newPlayerSave(3);
    const prog = engine.newProgress('race');
    const s = sandboxSave(real, 'race', prog);
    expect(s.reading).toBe(3);
    expect(s.workshops.race).toBe(prog);
    expect(real.workshops.race).toBeUndefined();
  });
});
