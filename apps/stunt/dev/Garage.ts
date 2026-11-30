/**
 * Garage dev scene: `stunt.html?dev=Garage[&w=960][&unlocks=8][&vehicles=3][&row=item][&aspect=1][&sheet=1]`
 * `w` = pane width (960 = split pane), `unlocks` = number of cosmetics unlocked, `vehicles` = how many bodies owned (1-3).
 * Keys: arrows + Enter (done) + Esc. `sheet=1[&only=body.truck]` shows every vehicle with every unlocked part on a grid instead.
 */
import Phaser from 'phaser';
import { GarageView } from '../garage';
import { createStuntCar } from '../art/car';
import { STUNT } from '../config';
import type { StuntPlayerSave } from '../core/types';
import { carModel, defaultStuntSave, equip, UNLOCK_ORDER, VEHICLE_ORDER } from '../logic/save';

export default class Garage extends Phaser.Scene {
  private view!: GarageView;
  constructor() { super('Garage'); }

  create(): void {
    const q = new URLSearchParams(location.search);
    const w = Number(q.get('w') ?? STUNT.width);
    const n = Number(q.get('unlocks') ?? 12), nv = Number(q.get('vehicles') ?? 3);
    const base = defaultStuntSave();
    let save: StuntPlayerSave = { ...base, vehicles: VEHICLE_ORDER.slice(0, nv), unlocked: [...base.unlocked, ...UNLOCK_ORDER.slice(0, n)], tracksDone: n };
    if (q.get('equip')) for (const id of q.get('equip')!.split(',')) save = equip(save, id);
    this.cameras.main.setBackgroundColor('#0b1530');
    if (q.get('sheet') === '1') { this.sheet(save); return; }
    const h = STUNT.height;
    this.cameras.main.setViewport(0, 0, w, h).setScroll(0, 0);
    this.scale.resize(w, h);
    this.view = new GarageView(this, { x: 0, y: 0, w, h }, save, {
      onChange: (s) => { (window as unknown as { __garageSave?: StuntPlayerSave }).__garageSave = s; },
      onClose: () => { (window as unknown as { __garageClosed?: boolean }).__garageClosed = true; },
    });
    const keys: Record<string, 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back'> = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', ENTER: 'confirm', ESC: 'back' };
    for (const [k, a] of Object.entries(keys)) this.input.keyboard!.on(`keydown-${k}`, () => this.view.action(a));
    (window as unknown as { __garage?: GarageView }).__garage = this.view;
    for (const a of (q.get('keys') ?? '').split(',').filter(Boolean)) this.view.action(a as 'up');
  }

  /** Every owned body with its unlocked parts, side by side (checks that every part looks right on every body). */
  private sheet(save: StuntPlayerSave): void {
    const only = new URLSearchParams(location.search).get('only');
    const ids = save.unlocked;
    const cols = 8, cw = 235, ch = 170;
    this.cameras.main.setZoom(0.8).setScroll(-120, 20);
    let i = 0;
    for (const body of VEHICLE_ORDER.filter((b) => !only || b === only)) {
      for (const id of ids) {
        const s = equip({ ...save, vehicle: body, vehicles: VEHICLE_ORDER.slice() }, id);
        const car = createStuntCar(this, { model: carModel(s), fitHeight: 72 });
        const col = i % cols, row = Math.floor(i / cols);
        car.park(120 + col * cw, 160 + row * ch);
        car.root.setScale(1.2);
        this.add.rectangle(120 + col * cw, 160 + row * ch + 2, 225, 4, 0x6b8f3a);
        this.add.text(120 + col * cw - 112, 160 + row * ch + 6, `${body.split('.')[1]} ${id}`, { fontSize: '15px', color: '#fff' });
        i++;
      }
    }
  }
}
