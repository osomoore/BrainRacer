import Phaser from 'phaser';

/** Return the clamped content offset used by a vertical scroll list. */
export function clampScroll(offset: number, contentHeight: number, viewportHeight: number): number {
  return Math.min(Math.max(offset, 0), Math.max(0, contentHeight - viewportHeight));
}

/** Find the smallest scroll offset that makes an item fully visible. */
export function scrollIntoViewOffset(
  currentOffset: number,
  itemTop: number,
  itemHeight: number,
  viewportHeight: number,
  contentHeight: number,
): number {
  const top = Math.max(0, itemTop);
  const bottom = top + Math.max(0, itemHeight);
  let next = currentOffset;
  if (top < currentOffset) next = top;
  else if (bottom > currentOffset + viewportHeight) next = bottom - viewportHeight;
  return clampScroll(next, contentHeight, viewportHeight);
}

/** Return the drag distance once the pointer has crossed the tap threshold. */
export function dragDistance(startY: number, currentY: number, threshold = 8): number | undefined {
  const distance = currentY - startY;
  return Math.abs(distance) >= threshold ? distance : undefined;
}

/** Use from a control's pointerup callback to ignore a gesture that scrolled a list. */
export function isScrollListDragPointer(pointer: Phaser.Input.Pointer): boolean {
  return Boolean((pointer as Phaser.Input.Pointer & { scrollListDragged?: boolean }).scrollListDragged);
}

export interface ScrollListOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  contentHeight: number;
  /** Indicator colors default to a light track and green thumb. */
  indicator?: boolean;
  trackColor?: number;
  thumbColor?: number;
}

/** Phaser container with a fixed viewport, masked content, wheel/drag scrolling and a thumb. */
export class ScrollList {
  readonly content: Phaser.GameObjects.Container;
  private readonly maskShape: Phaser.GameObjects.Graphics;
  private readonly mask: Phaser.Display.Masks.GeometryMask;
  private readonly hitArea: Phaser.GameObjects.Zone;
  private readonly track?: Phaser.GameObjects.Rectangle;
  private readonly thumb?: Phaser.GameObjects.Rectangle;
  private offset = 0;
  private contentHeight: number;
  private pointerId: number | undefined;
  private dragY = 0;
  private dragOffset = 0;
  private readonly wheelHandler: (...args: any[]) => void;
  private readonly downHandler: (pointer: Phaser.Input.Pointer) => void;
  private readonly moveHandler: (pointer: Phaser.Input.Pointer) => void;
  private readonly upHandler: (pointer: Phaser.Input.Pointer) => void;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene, readonly options: ScrollListOptions) {
    const { x, y, width, height } = options;
    this.contentHeight = Math.max(height, options.contentHeight);
    this.maskShape = scene.add.graphics().setVisible(false);
    this.maskShape.fillStyle(0xffffff).fillRect(x, y, width, height);
    this.mask = this.maskShape.createGeometryMask();
    this.content = scene.add.container(x, y).setMask(this.mask);
    this.hitArea = scene.add.zone(x + width / 2, y + height / 2, width, height)
      .setInteractive().setDepth(-1);
    const indicator = options.indicator !== false;
    if (indicator) {
      const ix = x + width - 6;
      this.track = scene.add.rectangle(ix, y + height / 2, 4, height, options.trackColor ?? 0x526a52, 0.65);
      this.thumb = scene.add.rectangle(ix, y, 6, height, options.thumbColor ?? 0xc3dc9b, 0.95);
      this.track.setOrigin(0.5, 0.5).setDepth(5);
      this.thumb.setOrigin(0.5, 0).setDepth(6);
    }
    this.wheelHandler = (pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      if (this.contains(pointer.x, pointer.y)) this.scrollBy(dy);
    };
    this.downHandler = pointer => {
      if (!this.contains(pointer.x, pointer.y) || pointer.button !== 0) return;
      this.pointerId = pointer.id;
      this.dragY = pointer.y;
      this.dragOffset = this.offset;
      (pointer as Phaser.Input.Pointer & { scrollListDragged?: boolean }).scrollListDragged = false;
    };
    this.moveHandler = pointer => {
      if (pointer.id !== this.pointerId) return;
      const distance = dragDistance(this.dragY, pointer.y);
      if (distance === undefined) return;
      (pointer as Phaser.Input.Pointer & { scrollListDragged?: boolean }).scrollListDragged = true;
      this.scrollTo(this.dragOffset - distance);
    };
    this.upHandler = pointer => {
      if (pointer.id !== this.pointerId) return;
      this.pointerId = undefined;
    };
    scene.input.on('wheel', this.wheelHandler);
    scene.input.on('pointerdown', this.downHandler);
    scene.input.on('pointermove', this.moveHandler);
    scene.input.on('pointerup', this.upHandler);
    scene.input.on('pointerupoutside', this.upHandler);
    this.updateThumb();
  }

  get scrollOffset(): number { return this.offset; }
  get maxScroll(): number { return Math.max(0, this.contentHeight - this.options.height); }

  setContentHeight(height: number): void {
    this.contentHeight = Math.max(this.options.height, height);
    this.scrollTo(this.offset);
  }

  scrollTo(offset: number): void {
    this.offset = clampScroll(offset, this.contentHeight, this.options.height);
    this.content.y = this.options.y - this.offset;
    this.updateThumb();
  }

  scrollBy(delta: number): void { this.scrollTo(this.offset + delta); }

  scrollIntoView(itemTop: number, itemHeight: number): void {
    this.scrollTo(scrollIntoViewOffset(this.offset, itemTop, itemHeight, this.options.height, this.contentHeight));
  }

  /** True only for taps released inside this viewport without a list drag. */
  acceptsTap(pointer: Phaser.Input.Pointer): boolean {
    return this.contains(pointer.x, pointer.y) && !isScrollListDragPointer(pointer);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const input = this.scene.input;
    input.off('wheel', this.wheelHandler);
    input.off('pointerdown', this.downHandler);
    input.off('pointermove', this.moveHandler);
    input.off('pointerup', this.upHandler);
    input.off('pointerupoutside', this.upHandler);
    this.content.destroy();
    this.maskShape.destroy();
    this.hitArea.destroy();
    this.mask.destroy();
    this.track?.destroy();
    this.thumb?.destroy();
  }

  private contains(x: number, y: number): boolean {
    const { x: left, y: top, width, height } = this.options;
    return x >= left && x <= left + width && y >= top && y <= top + height;
  }

  private updateThumb(): void {
    if (!this.thumb || !this.track) return;
    const { y, height } = this.options;
    const thumbHeight = this.maxScroll === 0 ? height : Math.max(24, height * height / this.contentHeight);
    this.thumb.height = Math.min(height, thumbHeight);
    this.thumb.y = y + (height - thumbHeight) * (this.maxScroll ? this.offset / this.maxScroll : 0);
    this.thumb.setVisible(this.maxScroll > 0);
    this.track.setVisible(this.maxScroll > 0);
  }
}
