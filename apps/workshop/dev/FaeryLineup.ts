import Phaser from 'phaser';
import { createFaeryComposite, FAERY_VIEWS, preloadFaeryHeads } from '../art/faery/composite';
import { FAERY_WEARABLE_ASPECTS, type FaeryWardrobe, type FaeryWearableAspect } from '../art/faery/wardrobe';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_VARIANTS } from '../content/faery/variants';

const CHOICES = FAERY_WEARABLE_ASPECTS.flatMap((aspect) => FAERY_VARIANTS.filter((variant) => variant.aspect === aspect));
const DEFAULT: FaeryWardrobe = {
  clothes: 'clothes.leafDress', wings: 'wings.leaf', shoes: 'shoes.barefoot', wand: 'wand.sparkle',
  lantern: 'lantern.none', head: 'head.hair', extra: 'extra.none',
};
const WINTER: FaeryWardrobe = { ...DEFAULT, clothes: 'clothes.furCoat' };
const PALACE: FaeryWardrobe = { ...DEFAULT, clothes: 'clothes.ballGown', wings: 'wings.dragonfly', shoes: 'shoes.glass', wand: 'wand.shrink' };
const STYLE = { fontFamily: 'Arial, sans-serif', fontSize: '42px', color: '#272f4c', fontStyle: 'bold' };

/** Use &catalog=1 or &gear=head.helmet to inspect the wearable parts on the default model. */
export default class FaeryLineup extends Phaser.Scene {
  private build = WINTER;
  private catalogIndex: number | null = null;
  private motion = false;
  private motionTargets: Phaser.GameObjects.Container[] = [];

  constructor() { super('FaeryLineup'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const gear = params.get('gear');
    this.motion = params.get('motion') === '1';
    this.build = params.get('batch') === 'palace' ? PALACE : WINTER;
    if (gear || params.get('catalog') === '1') {
      this.catalogIndex = Math.max(0, CHOICES.findIndex(({ id }) => id === gear));
      this.input.keyboard?.on('keydown-LEFT', () => this.step(-1));
      this.input.keyboard?.on('keydown-RIGHT', () => this.step(1));
    }
    await paintedReady();
    if (this.scene.isActive()) this.draw();
  }

  private step(direction: number): void {
    if (this.catalogIndex === null) return;
    this.catalogIndex = (this.catalogIndex + direction + CHOICES.length) % CHOICES.length;
    this.draw();
  }

  private draw(): void {
    this.tweens.killTweensOf(this.motionTargets);
    this.motionTargets = [];
    this.children.removeAll(true);
    this.cameras.main.setBackgroundColor('#eeedf6');
    const item = this.catalogIndex === null ? null : CHOICES[this.catalogIndex];
    const selected = item ? { ...DEFAULT, [item.aspect as FaeryWearableAspect]: item.id } : this.build;
    const label = item?.name ?? FAERY_VARIANTS.find(({ id }) => id === selected.clothes)!.name;
    for (const [column, view] of FAERY_VIEWS.entries()) {
      this.add.text(670 + column * 650, 22, view === 'front' ? 'Front' : 'Profile', STYLE).setOrigin(0.5, 0);
      for (const [row, build] of [DEFAULT, selected].entries()) {
        const x = 670 + column * 650;
        const y = 307 + row * 465;
        this.add.rectangle(x, y, 610, 440, 0xfafaff).setStrokeStyle(2, 0xd8d7e5);
        this.add.ellipse(x, y + 192, 162, 24, 0xd9d8e6, 0.65);
        const scale = item ? 0.88 : 1.06;
        const { root, lanternPivot } = createFaeryComposite(this, view, build);
        root.setPosition(x, y + 187 - 261 * scale).setScale(scale);
        if (this.motion && lanternPivot) {
          this.motionTargets.push(root, lanternPivot);
          const cycle = { duration: 720, ease: 'Sine.inOut', yoyo: true, repeat: -1 };
          this.tweens.add({ ...cycle, targets: root, x: { from: x - 8, to: x + 8 } });
          this.tweens.add({ ...cycle, targets: lanternPivot, angle: { from: 7, to: -7 } });
        }
      }
    }
    for (const [row, name] of ['Leaf Dress', label].entries()) {
      this.add.text(330, 305 + row * 465, name, { ...STYLE, wordWrap: { width: 285 }, align: 'right' }).setOrigin(1, 0.5);
    }
    if (this.catalogIndex !== null) {
      const control = { ...STYLE, padding: { x: 18, y: 8 }, backgroundColor: '#fafaff' };
      this.add.text(1785, 714, 'Previous', control).setOrigin(0.5, 0).setInteractive({ useHandCursor: true })
        .on('pointerup', () => this.step(-1));
      this.add.text(1785, 799, 'Next', control).setOrigin(0.5, 0).setInteractive({ useHandCursor: true })
        .on('pointerup', () => this.step(1));
    }
  }

}
