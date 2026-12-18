/**
 * Global review and default selector for the Faery Birthday Test illustrations.
 * Open `workshop.html?dev=FaeryBirthdayArtPicker`; choices persist on this origin and are used by Workshop.
 */
import Phaser from 'phaser';
import {
  BIRTHDAY_ART_CANDIDATES, BIRTHDAY_ART_MANIFEST, birthdayArtCandidates,
  birthdayArtUrl, resetBirthdayArtSelection, setBirthdayArtSelection,
  type BirthdayArtCandidate, type BirthdayArtKind, type BirthdayArtStoryId, type BirthdayWearableView,
} from '../art/faery/birthdayArt';

const STORY_IDS = Object.keys(BIRTHDAY_ART_MANIFEST) as BirthdayArtStoryId[];
const STYLE = { fontFamily: 'Arial, sans-serif', color: '#26314f' };
const CARD = 0xfafaff;
const ACCENT = 0x7b5bc7;
const keyFor = (id: BirthdayArtStoryId, kind: BirthdayArtKind, candidate: BirthdayArtCandidate, view: BirthdayWearableView) =>
  `birthday-art:${id}:${kind}:${view}:${candidate}`;

export default class FaeryBirthdayArtPicker extends Phaser.Scene {
  private storyIndex = 0;
  private loadingStory = false;

  constructor() { super('FaeryBirthdayArtPicker'); }

  create(): void {
    this.cameras.main.setBackgroundColor('#ecebF5');
    this.input.keyboard?.on('keydown-LEFT', () => this.step(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.step(1));
    this.drawStory();
  }

  private step(delta: number): void {
    if (this.loadingStory) return;
    this.storyIndex = (this.storyIndex + delta + STORY_IDS.length) % STORY_IDS.length;
    this.drawStory();
  }

  private drawStory(): void {
    this.loadingStory = true;
    this.children.removeAll(true);
    const id = STORY_IDS[this.storyIndex];
    const story = BIRTHDAY_ART_MANIFEST[id];
    const views: BirthdayWearableView[] = ['front', 'side'];
    let queued = 0;
    for (const candidate of BIRTHDAY_ART_CANDIDATES) {
      for (const [kind, view] of [['scene', 'front'], ['wearable', 'front'], ['wearable', 'side']] as const) {
        const key = keyFor(id, kind, candidate, view);
        if (this.textures.exists(key)) continue;
        this.load.image(key, birthdayArtUrl(id, kind, candidate, view));
        queued++;
      }
    }
    const render = (): void => {
      if (!this.scene.isActive()) return;
      this.loadingStory = false;
      this.drawPage(id, story.name, views);
    };
    if (queued) {
      this.load.once(Phaser.Loader.Events.COMPLETE, render);
      this.load.start();
    } else render();
  }

  private drawPage(id: BirthdayArtStoryId, name: string, views: BirthdayWearableView[]): void {
    this.add.text(960, 24, 'Birthday Story Art Picker', { ...STYLE, fontSize: '35px', fontStyle: 'bold' }).setOrigin(0.5, 0);
    this.add.text(960, 74, `${name}  ·  ${this.storyIndex + 1} of ${STORY_IDS.length}`, { ...STYLE, fontSize: '27px' }).setOrigin(0.5, 0);

    const columns = [410, 777, 1144, 1511];
    const sceneY = 282;
    const frontY = 560;
    const sideY = 837;
    this.add.text(960, 125, 'Click a candidate to set the Workshop default. Scene and wearable choices are saved separately.',
      { ...STYLE, fontSize: '19px', color: '#50566b' }).setOrigin(0.5, 0.5);
    this.add.text(20, sceneY, 'SCENE', { ...STYLE, fontSize: '19px', fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.add.text(20, frontY, 'WEARABLE · FRONT', { ...STYLE, fontSize: '18px', fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.add.text(20, sideY, 'WEARABLE · SIDE', { ...STYLE, fontSize: '18px', fontStyle: 'bold' }).setOrigin(0, 0.5);

    for (const [index, candidate] of BIRTHDAY_ART_CANDIDATES.entries()) {
      const x = columns[index];
      const defaultScene = BIRTHDAY_ART_MANIFEST[id].scene === candidate;
      const defaultWearable = BIRTHDAY_ART_MANIFEST[id].wearable === candidate;
      const chosenScene = birthdayArtCandidates(id, 'scene')[index].selected;
      const chosenWearable = birthdayArtCandidates(id, 'wearable')[index].selected;
      this.drawCandidate(id, 'scene', candidate, 'front', x, sceneY, 350, 210, defaultScene, chosenScene);
      for (const view of views) {
        this.drawCandidate(id, 'wearable', candidate, view, x, view === 'front' ? frontY : sideY,
          350, 210, defaultWearable, chosenWearable);
      }
    }

    this.button(96, 1004, '◀ Previous story', () => this.step(-1), 220);
    this.button(1824, 1004, 'Next story ▶', () => this.step(1), 220);
    this.button(960, 1004, 'Reset this story to manifest defaults', () => {
      resetBirthdayArtSelection(id);
      this.drawStory();
    }, 360);
    this.add.text(960, 1052, 'Use ← / → to browse stories. The selected choices take effect in Birthday Tests on this origin.',
      { ...STYLE, fontSize: '16px', color: '#5c6072' }).setOrigin(0.5, 0.5);
  }

  private drawCandidate(
    id: BirthdayArtStoryId, kind: BirthdayArtKind, candidate: BirthdayArtCandidate, view: BirthdayWearableView,
    x: number, centerY: number, w: number, h: number, isDefault: boolean, selected: boolean,
  ): void {
    const y = centerY;
    const fill = selected ? 0xf2edff : CARD;
    const border = selected ? ACCENT : 0xcfd0de;
    const rect = this.add.rectangle(x, y, w, h + 48, fill).setStrokeStyle(selected ? 4 : 2, border)
      .setInteractive({ useHandCursor: true });
    rect.on('pointerup', () => {
      setBirthdayArtSelection(id, kind, candidate);
      this.drawStory();
    });
    const texture = keyFor(id, kind, candidate, view);
    if (this.textures.exists(texture)) {
      const image = this.add.image(x, y - 14, texture);
      const source = this.textures.get(texture).getSourceImage() as HTMLImageElement;
      const sourceWidth = source.naturalWidth || source.width;
      const sourceHeight = source.naturalHeight || source.height;
      if (sourceWidth > 0 && sourceHeight > 0) image.setScale(Math.min((w - 20) / sourceWidth, (h - 16) / sourceHeight));
      else image.setVisible(false);
    } else {
      this.add.rectangle(x, y - 14, w - 16, h - 12, 0xe1e2eb);
      this.add.text(x, y - 14, 'Image not found', { ...STYLE, fontSize: '18px', color: '#777b8c' }).setOrigin(0.5);
    }
    const status = selected && isDefault ? 'SELECTED · DEFAULT'
      : selected ? 'SELECTED' : isDefault ? 'DEFAULT' : `CANDIDATE ${candidate}`;
    this.add.text(x, y + h / 2 + 7, `#${candidate}  ·  ${status}`, {
      ...STYLE, fontSize: '16px', fontStyle: selected ? 'bold' : 'normal', color: selected ? '#523295' : '#50566b',
    }).setOrigin(0.5, 0.5);
  }

  private button(x: number, y: number, label: string, callback: () => void, width: number): void {
    const box = this.add.rectangle(x, y, width, 46, 0xfafaff).setStrokeStyle(2, 0xbab9ca)
      .setInteractive({ useHandCursor: true });
    this.add.text(x, y, label, { ...STYLE, fontSize: '17px', fontStyle: 'bold' }).setOrigin(0.5);
    box.on('pointerup', callback);
  }
}
