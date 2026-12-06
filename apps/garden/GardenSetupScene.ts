import Phaser from 'phaser';
import type { DeviceAction, DeviceInput } from '../../shared/input/deviceInput';
import type { PlayerProfile } from '../../shared/profiles';
import { isAdminPanelOpen } from '../../shared/sync/panel';
import { localDateString } from '../../src/challenge/jbqScope';
import bundledGardenLayout from './default-layout-cclcmqrw-2.json';
import { gardenVista } from './gardenVista';
import { GARDEN_EDITION_IDS, GARDEN_EDITIONS, gardenEdition, type GardenEditionId } from './editions';
import { clampSetupCursor, createSetupGarden, generateSetupLayout, rebuildSetupGarden, setupFocusables } from './setupChoices';
import { type GardenState, type Points } from './rules';
import { readGarden, readGardenLayout, writeGarden } from './storage';
import { type PlannerLayout } from './world';
import { assignRegionTerrains, paletteForTheme, themeForRegion, type Theme } from './palette';

const POINTS: readonly Points[] = [10, 20, 30];
const today = () => localDateString(new Date());

const PLAZA_COLOR = 0xefd98c;
const HOME_COLOR = 0xf4a06b;
const WATER_COLOR = 0x6fa8c8;
const PREVIEW_EDGES = [[1,-1], [1,0], [0,1], [-1,1], [-1,0], [0,-1]] as const;

type SetupMode = 'first' | 'rebuild';

// The hand-validated bundled island: the guaranteed fallback if generation ever fails, and the
// starting island for end-to-end tests, whose tile coordinates are fixtures (see FIXED_ISLAND_KEY).
const BUNDLED_LAYOUT = bundledGardenLayout as unknown as PlannerLayout;
const FIXED_ISLAND_KEY = 'jbqGarden.qaFixedIsland';
function qaFixedIsland(): boolean {
  try { return globalThis.localStorage?.getItem(FIXED_ISLAND_KEY) === '1'; } catch { return false; }
}

function randomSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('-');
}

/** Button label size: scales with the button, which is itself sized from the viewport, so the
 * screen stays readable on a phone and grows to projector-legible on a monitor. */
const label = (height: number, floor = 20) => Math.round(Math.max(floor, Math.min(44, height * .46)));

/** Six corners of a pointy-top hexagon centred at (cx,cy) with circumradius s. */
function hexCorners(cx: number, cy: number, s: number): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const angle = Phaser.Math.DegToRad(-90 + 60 * i);
    points.push([cx + s * Math.cos(angle), cy + s * Math.sin(angle)]);
  }
  return points;
}

function colorForCell(cell: PlannerLayout['cells'][number], terrain?: Record<string, Theme>): number {
  if (cell.type === 'question' || cell.type === 'plaza') {
    const color = paletteForTheme(terrain?.[cell.region] ?? themeForRegion(cell.region)).wild;
    return Number.parseInt(color.slice(1), 16);
  }
  if (cell.type === 'home') return HOME_COLOR;
  return WATER_COLOR;
}

/** New island / rebuild-island setup screen: pick question levels, preview a freshly
 * generated island, then write a fresh (or rebuilt) garden save and hand off to GardenPlay. */
export class GardenSetupScene extends Phaser.Scene {
  private profile!: PlayerProfile;
  private mode: SetupMode = 'first';
  private layout!: PlannerLayout;
  private levels = new Set<Points>(POINTS);
  private editionId: GardenEditionId = 'jbq';
  private previewEdition?: GardenEditionId;
  private cursor = 0;
  private focusables: string[] = [];
  private actionsByName = new Map<string, () => void>();
  private previewKey?: string;
  private previewSize = { width: 1, height: 1 };
  private previewSerial = 0;
  private previewMessage = '';
  private levelMessage = '';
  private message = '';
  private confirming = false;
  private existingState?: GardenState;

  constructor(private readonly devices: DeviceInput) { super('GardenSetup'); }

  init({ profile, mode }: { profile: PlayerProfile; mode?: SetupMode }): void {
    this.profile = profile;
    this.mode = mode ?? 'first';
    this.cursor = 0;
    this.confirming = false;
    this.previewMessage = '';
    this.levelMessage = '';
    this.message = '';
    this.existingState = undefined;
    this.previewEdition = undefined;
    this.editionId = 'jbq';
    if (this.mode === 'rebuild') {
      const existing = readGarden(profile.id);
      this.editionId = gardenEdition(existing?.questionSet).id;
      this.levels = new Set(this.editionId === 'jbq' ? existing?.enabled ?? POINTS : POINTS);
    } else {
      this.levels = new Set(POINTS);
    }
  }

  create(): void {
    if (this.editionId === 'jbq' && qaFixedIsland()) {
      this.layout = this.withTerrain(BUNDLED_LAYOUT);
      this.previewEdition = this.editionId;
      this.bakePreviewTexture();
      this.draw();
    } else this.newIsland();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.draw, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.draw, this);
      this.freePreviewTexture();
    });
  }

  update(): void {
    if (isAdminPanelOpen()) return;
    for (const event of this.devices.poll()) if (event.type === 'action') this.action(event.action);
  }

  private freePreviewTexture(): void {
    if (this.previewKey && this.textures.exists(this.previewKey)) this.textures.remove(this.previewKey);
    this.previewKey = undefined;
  }

  private newIsland(): void {
    const fresh = generateSetupLayout(gardenEdition(this.editionId), randomSeed);
    if (fresh) {
      this.layout = this.withTerrain(fresh);
      this.previewEdition = this.editionId;
      this.previewMessage = '';
      this.bakePreviewTexture();
    } else {
      this.previewMessage = 'Could not build a new island. Try New Island again.';
    }
    this.draw();
  }

  private selectEdition(id: GardenEditionId): void {
    if (id === this.editionId) return;
    this.editionId = id;
    this.levelMessage = '';
    this.message = '';
    this.newIsland();
  }

  private withTerrain(layout: PlannerLayout): PlannerLayout {
    const regions = [...new Set(layout.cells.flatMap(cell => 'region' in cell ? [cell.region] : []))];
    const preserve = this.mode === 'rebuild' && gardenEdition(readGarden(this.profile.id)?.questionSet).id === this.editionId;
    const old = preserve ? readGardenLayout(this.profile.id) : undefined;
    // Preserve the displayed terrain of every established region, including legacy layouts.
    const prior = preserve
      ? Object.fromEntries(regions.map(region => [region, old?.terrain?.[region] ?? themeForRegion(region)]))
      : undefined;
    return { ...layout, terrain: assignRegionTerrains(layout, layout.effectiveSeed, prior) };
  }

  private bakePreviewTexture(): void {
    const size = 18;
    // Pointy-top hexes at a column pitch of `size` have circumradius size/sqrt(3); the
    // row pitch size*0.866 is the matching 1.5*radius. Anything larger overlaps its neighbours.
    const radius = size / Math.sqrt(3);
    const positioned = this.layout.cells.map(cell => ({
      cell, x: (cell.q + cell.r / 2) * size, y: cell.r * 0.866 * size,
    }));
    const minX = Math.min(...positioned.map(p => p.x)) - radius;
    const maxX = Math.max(...positioned.map(p => p.x)) + radius;
    const minY = Math.min(...positioned.map(p => p.y)) - radius;
    const maxY = Math.max(...positioned.map(p => p.y)) + radius;
    const width = Math.max(1, Math.ceil(maxX - minX));
    const height = Math.max(1, Math.ceil(maxY - minY));
    const graphics = this.add.graphics();
    for (const { cell, x, y } of positioned) {
      graphics.fillStyle(colorForCell(cell, this.layout.terrain), 1);
      const corners = hexCorners(x - minX, y - minY, radius * 0.96);
      graphics.beginPath();
      graphics.moveTo(corners[0][0], corners[0][1]);
      for (let i = 1; i < corners.length; i++) graphics.lineTo(corners[i][0], corners[i][1]);
      graphics.closePath();
      graphics.fillPath();
    }
    const regions = new Map(this.layout.cells.flatMap(cell => 'region' in cell ? [[`${cell.q},${cell.r}`,cell.region] as const] : []));
    graphics.lineStyle(1.4,0xffedbc,.8);
    for (const {cell,x,y} of positioned) {
      if (!('region' in cell)) continue;
      const corners=hexCorners(x-minX,y-minY,radius);
      PREVIEW_EDGES.forEach(([dq,dr],index)=>{
        const neighbor=regions.get(`${cell.q+dq},${cell.r+dr}`);
        if (neighbor && neighbor!==cell.region) {
          const from=corners[index], to=corners[(index+1)%corners.length];
          graphics.lineBetween(from[0],from[1],to[0],to[1]);
        }
      });
    }
    const key = `garden-setup-preview-${this.previewSerial++}`;
    graphics.generateTexture(key, width, height);
    graphics.destroy();
    this.freePreviewTexture();
    this.previewKey = key;
    this.previewSize = { width, height };
  }

  private toggleLevel(points: Points): void {
    if (this.levels.has(points)) {
      if (this.levels.size === 1) { this.levelMessage = 'Keep at least one question level.'; this.draw(); return; }
      this.levels.delete(points);
    } else {
      this.levels.add(points);
    }
    this.levelMessage = '';
    this.draw();
  }

  private back(): void {
    if (this.mode === 'first') this.scene.start('GardenProfiles');
    else this.scene.start('GardenPlay', { profile: this.profile });
  }

  private accept(): void {
    if (this.previewEdition !== this.editionId) { this.previewMessage = 'Could not build a new island. Try New Island again.'; this.draw(); return; }
    if (this.mode === 'first') { this.acceptFirst(); return; }
    const existing = readGarden(this.profile.id);
    if (!existing) { this.acceptFirst(); return; }
    this.existingState = existing;
    this.confirming = true;
    this.cursor = 0;
    this.draw();
  }

  private acceptFirst(): void {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { state } = createSetupGarden(seed, today(), [...this.levels], gardenEdition(this.editionId), this.layout);
    if (writeGarden(this.profile.id, state, this.layout)) { this.scene.start('GardenPlay', { profile: this.profile, islandCreated: true, firstIsland: true }); return; }
    this.message = 'This garden could not be saved on this device.';
    this.draw();
  }

  private confirmBody(): string {
    const existing = this.existingState!;
    if (gardenEdition(existing.questionSet).id !== this.editionId) {
      return 'Changing the question set will create a fresh garden. Every plant and all question progress will be lost.';
    }
    if (!gardenEdition(this.editionId).allowsPointLevels) {
      return 'The land will be reshaped and features already placed on plazas are cleared. Plants and question progress are kept.';
    }
    const was = new Set(existing.enabled);
    const now = this.levels;
    const turnedOff = POINTS.filter(p => was.has(p) && !now.has(p));
    const turnedOn = POINTS.filter(p => !was.has(p) && now.has(p));
    const lines = ['The land will be reshaped and features already placed on plazas are cleared. Plants and question progress are kept.'];
    if (turnedOff.length) lines.push(`${turnedOff.join(' and ')} point plant growth and question progress will be lost.`);
    if (turnedOn.length) lines.push(`${turnedOn.join(' and ')} point plants will start again as seedlings.`);
    return lines.join('\n\n');
  }

  private confirmRebuild(): void {
    const existing = this.existingState!;
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const prepared = rebuildSetupGarden(existing, this.layout, [...this.levels], gardenEdition(this.editionId), seed, today());
      if (writeGarden(this.profile.id, prepared.state, prepared.layout)) { this.scene.start('GardenPlay', { profile: this.profile, islandCreated: true }); return; }
      this.message = 'This garden could not be saved on this device.';
    } catch {
      this.message = 'This island could not be built. Try New Island again.';
    }
    this.confirming = false;
    this.draw();
  }

  private cancelConfirm(): void {
    this.confirming = false;
    this.cursor = 0;
    this.draw();
  }

  private action(action: DeviceAction): void {
    if (this.confirming) {
      if (action === 'left' || action === 'up') { this.cursor = 0; this.draw(); }
      else if (action === 'right' || action === 'down') { this.cursor = 1; this.draw(); }
      else if (action === 'confirm') { if (this.cursor === 0) this.confirmRebuild(); else this.cancelConfirm(); }
      else if (action === 'back') this.cancelConfirm();
      return;
    }
    if (action === 'left' || action === 'up') this.moveCursor(-1);
    else if (action === 'right' || action === 'down') this.moveCursor(1);
    else if (action === 'confirm') this.actionsByName.get(this.focusables[this.cursor])?.();
    else if (action === 'back') this.back();
  }

  private moveCursor(delta: number): void {
    if (!this.focusables.length) return;
    this.cursor = Phaser.Math.Clamp(this.cursor + delta, 0, this.focusables.length - 1);
    this.draw();
  }

  private backdrop(w: number, h: number): void {
    const image = this.add.image(w / 2, h / 2, gardenVista(this, w < h));
    image.setScale(Math.max(w / image.width, h / image.height));
    this.add.rectangle(w / 2, h / 2, w, h, 0x102c24, .59);
  }

  private button(x: number, y: number, w: number, h: number, label: string, color: number, name: string,
    action: () => void, size: number, focused: boolean): Phaser.GameObjects.Rectangle {
    const b = this.add.rectangle(x, y, w, h, color).setStrokeStyle(focused ? 6 : 4, focused ? 0xffffff : 0xfff2bd).setInteractive({ useHandCursor: true });
    b.setName(name);
    b.on('pointerdown', action);
    this.add.text(x, y, label, { fontFamily: 'Trebuchet MS, Arial, sans-serif', fontSize: size, fontStyle: 'bold',
      color: color === 0xecc477 || color === PLAZA_COLOR ? '#173d32' : '#ffebbd' }).setOrigin(.5);
    this.actionsByName.set(name, action);
    return b;
  }

  private draw(): void {
    if (this.confirming) { this.drawConfirm(); return; }
    this.children.removeAll(true);
    // Fixed order, set up-front: isFocused() below compares against this during the same
    // pass that creates the buttons, so the list must already be complete before drawing starts.
    this.focusables = setupFocusables(gardenEdition(this.editionId));
    this.cursor = clampSetupCursor(this.cursor, gardenEdition(this.editionId));
    this.actionsByName.clear();
    const w = this.scale.width, h = this.scale.height;
    this.backdrop(w, h);
    const title = this.mode === 'first' ? 'New island' : 'Rebuild island';
    this.add.text(w / 2, Math.max(36, h * .07), title, { fontFamily: 'Georgia, serif', fontStyle: 'bold',
      fontSize: Math.max(26, Math.min(50, w * .045)), color: '#ffedb9', stroke: '#173d32', strokeThickness: 6 }).setOrigin(.5);

    const contentTop = Math.max(70, h * .15);
    const contentHeight = h - contentTop - Math.max(12, h * .02);
    const landscape = w > h;
    const previewRect = landscape
      ? { x: 16, y: contentTop, w: w * .46 - 24, h: contentHeight }
      : { x: 16, y: contentTop, w: w - 32, h: contentHeight * .42 };
    const choiceRect = landscape
      ? { x: w * .46 + 16, y: contentTop, w: w - (w * .46 + 16) - 16, h: contentHeight }
      : { x: 16, y: contentTop + previewRect.h + 16, w: w - 32, h: contentHeight - previewRect.h - 16 };

    this.drawPreview(previewRect);
    this.drawChoices(choiceRect, landscape);
  }

  private drawPreview(rect: { x: number; y: number; w: number; h: number }): void {
    const buttonH = Math.max(42, Math.min(60, rect.h * .14));
    const imgAreaH = Math.max(1, rect.h - buttonH - 36);
    if (this.previewKey) {
      const scale = Math.min(rect.w / this.previewSize.width, imgAreaH / this.previewSize.height) * .92;
      this.add.image(rect.x + rect.w / 2, rect.y + imgAreaH / 2, this.previewKey).setScale(scale);
    }
    this.button(rect.x + rect.w / 2, rect.y + imgAreaH + 20 + buttonH / 2, Math.min(340, rect.w * .92), buttonH,
      'New Island', 0x315b46, 'new-island', () => this.newIsland(), label(buttonH), this.isFocused('new-island'));
    if (this.previewMessage) {
      this.add.text(rect.x + rect.w / 2, rect.y + imgAreaH + buttonH + 36, this.previewMessage,
        { fontFamily: 'Arial', fontSize: 18, color: '#ffe0b0', align: 'center', wordWrap: { width: rect.w } }).setOrigin(.5);
    }
  }

  private isFocused(name: string): boolean { return this.focusables[this.cursor] === name; }

  private drawChoices(rect: { x: number; y: number; w: number; h: number }, landscape: boolean): void {
    let cy = rect.y;
    const editionH = Math.max(44, Math.min(64, rect.h * .11));
    cy += editionH / 2;
    const editionGap = 12;
    const editionBtnW = (rect.w - editionGap * (GARDEN_EDITION_IDS.length - 1)) / GARDEN_EDITION_IDS.length;
    for (const [index, id] of GARDEN_EDITION_IDS.entries()) {
      const edition = GARDEN_EDITIONS[id];
      const name = `edition:${id}`;
      const text = edition.label.replace('JBQ Basics', 'Basics');
      const fontSize = Math.min(label(editionH), Math.max(12, editionBtnW / (text.length * .62)));
      this.button(rect.x + index * (editionBtnW + editionGap) + editionBtnW / 2, cy, editionBtnW, editionH,
        text, id === this.editionId ? 0xb67f42 : 0x214b3c, name, () => this.selectEdition(id), fontSize, this.isFocused(name));
    }
    cy += editionH / 2 + 16;

    if (gardenEdition(this.editionId).allowsPointLevels) {
      const toggleH = Math.max(46, Math.min(62, rect.h * .1));
      for (const points of POINTS) {
        const on = this.levels.has(points);
        const name = `points:${points}`;
        cy += toggleH / 2;
        this.button(rect.x + rect.w / 2, cy, rect.w, toggleH, `${points} point questions · ${on ? 'On' : 'Off'}`,
          on ? 0xb67f42 : 0x214b3c, name, () => this.toggleLevel(points), label(toggleH), this.isFocused(name));
        cy += toggleH / 2 + 10;
      }
    }
    if (this.levelMessage) {
      this.add.text(rect.x + rect.w / 2, cy + 12, this.levelMessage,
        { fontFamily: 'Arial', fontSize: 18, color: '#ffe0b0', align: 'center', wordWrap: { width: rect.w } }).setOrigin(.5);
    }
    cy += 34;

    const acceptLabel = this.mode === 'first' ? 'Start gardening' : 'Rebuild island';
    const acceptH = Math.max(50, Math.min(70, rect.h * .12));
    cy += acceptH / 2;
    this.button(rect.x + rect.w / 2, cy, rect.w, acceptH, acceptLabel, 0xecc477, 'accept', () => this.accept(), label(acceptH), this.isFocused('accept'));
    cy += acceptH / 2 + 14;

    if (this.message) {
      this.add.text(rect.x + rect.w / 2, cy + 10, this.message,
        { fontFamily: 'Arial', fontSize: 18, color: '#ffb0a6', align: 'center', wordWrap: { width: rect.w } }).setOrigin(.5);
      cy += 34;
    }

    const backH = Math.max(40, Math.min(52, rect.h * .09));
    const backW = landscape ? Math.min(160, rect.w * .4) : rect.w;
    cy += backH / 2;
    this.button(landscape ? rect.x + backW / 2 : rect.x + rect.w / 2, cy, backW, backH, 'Back', 0x315b46, 'back',
      () => this.back(), label(backH, 16), this.isFocused('back'));
  }

  private drawConfirm(): void {
    this.children.removeAll(true);
    this.focusables = ['confirm-yes', 'confirm-cancel'];
    this.actionsByName.clear();
    const w = this.scale.width, h = this.scale.height;
    this.backdrop(w, h);
    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, .55).setName('confirm-overlay');
    const panelW = Math.min(900, w * .86), panelH = Math.min(560, h * .84);
    this.add.rectangle(w / 2, h / 2, panelW, panelH, 0x173d32, .98).setStrokeStyle(5, 0xffe5a6);
    this.add.text(w / 2, h / 2 - panelH / 2 + Math.max(34, panelH * .1), 'Rebuild this island?',
      { fontFamily: 'Georgia, serif', fontStyle: 'bold', fontSize: Math.max(24, Math.min(38, w * .032)),
        color: '#ffedb9', stroke: '#173d32', strokeThickness: 5 }).setOrigin(.5);
    this.add.text(w / 2, h / 2 - 10, this.confirmBody(),
      { fontFamily: 'Arial', fontSize: Math.max(17, Math.min(24, w * .018)), color: '#ffffff', align: 'center',
        wordWrap: { width: panelW - 60 } }).setOrigin(.5);
    const btnW = Math.min(300, panelW * .42), btnH = Math.max(48, Math.min(62, panelH * .12));
    const btnY = h / 2 + panelH / 2 - btnH / 2 - 26;
    this.button(w / 2 - btnW / 2 - 16, btnY, btnW, btnH, 'Yes, rebuild', 0xecc477, 'confirm-yes',
      () => this.confirmRebuild(), 22, this.cursor === 0);
    this.button(w / 2 + btnW / 2 + 16, btnY, btnW, btnH, 'Cancel', 0x315b46, 'confirm-cancel',
      () => this.cancelConfirm(), 22, this.cursor === 1);
  }
}
