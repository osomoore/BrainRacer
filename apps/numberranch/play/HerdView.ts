import Phaser from 'phaser';
import type { CameraRig } from '../../../src/camera/CameraRig';
import type { PlayerId } from '../../../src/core/types';
import { NUMBERRANCH } from '../config';
import type { Horse } from '../logic/horse';
import type { RiderState } from '../logic/rider';

export interface HerdRiderView {
  state: RiderState;
  targetId: number | null;
  tug: { horseId: number; progress: number } | null;
}
const imageKey = (number: number): string => `nr-horse-baked-${number}`;
const NUMBER_TEXTURE_SIZE = 128;

/** Per-camera views of the small wild herd. Text and silhouette share a cached baked texture. */
export class HerdView {
  private readonly horses = new Map<number, Phaser.GameObjects.Image[]>();
  private readonly lassos: { ring: Phaser.GameObjects.Image; rope: Phaser.GameObjects.Image }[];

  constructor(private readonly scene: Phaser.Scene, private readonly rig: CameraRig, screenCamera: Phaser.Cameras.Scene2D.Camera) {
    this.ensureTexture('nr-horse-highlight', (ctx, c) => {
      ctx.strokeStyle = '#ffe36e'; ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(c, c, c - 9, c - 9, 0, 0, Math.PI * 2); ctx.stroke();
    }, 128);
    this.ensureTexture('nr-lariat-rope', (ctx, c) => {
      ctx.strokeStyle = '#f5dfaa'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, c); ctx.lineTo(256, c); ctx.stroke();
      ctx.strokeStyle = '#594329'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, c); ctx.lineTo(256, c); ctx.stroke();
    }, 256);
    this.lassos = rig.layout().playerViews.map((_, i) => {
      const ring = scene.add.image(0, 0, 'nr-horse-highlight').setDepth(359).setVisible(false);
      rig.showOnlyTo(ring, i as PlayerId);
      ring.cameraFilter |= screenCamera.id;
      const rope = scene.add.image(0, 0, 'nr-lariat-rope').setDepth(355).setVisible(false).setOrigin(0, 0.5);
      return { ring, rope };
    });
  }

  sync(horses: readonly Horse[], riders: readonly HerdRiderView[]): void {
    // Read camera layout once per frame, not once per horse.
    const views = this.rig.layout().playerViews;
    const cameras = this.scene.cameras.cameras;
    const cameraMask = cameras.reduce((mask, cam) => mask | cam.id, 0);
    const panes = views.map((viewport, i) => ({
      viewport,
      player: i as PlayerId,
      camera: cameras[i],
      rotation: this.rig.viewRotation(i as PlayerId),
      zoom: cameras[i]?.zoom ?? 1,
    }));
    const live = new Map(horses.map((horse) => [horse.id, horse]));

    for (const horse of horses) {
      let objects = this.horses.get(horse.id);
      if (!objects) {
        const texture = imageKey(horse.number);
        this.ensureHorseTexture(texture, horse.number);
        objects = panes.map((pane) => {
          const sprite = this.scene.add.image(horse.x, horse.y, texture).setDepth(360);
          sprite.cameraFilter = cameraMask & ~pane.camera.id;
          return sprite;
        });
        this.horses.set(horse.id, objects);
      }

      for (let i = 0; i < panes.length; i++) {
        const pane = panes[i];
        const sprite = objects[i];
        const p = this.rig.worldToScreen(pane.player, horse.x, horse.y);
        const displaySize = horseDisplaySize(horse, pane.zoom);
        const extent = displaySize * pane.zoom / 2;
        const wideExtent = extent * 1.3;
        const inPane = p.x + wideExtent >= pane.viewport.x && p.x - wideExtent <= pane.viewport.x + pane.viewport.w
          && p.y + extent >= pane.viewport.y && p.y - extent <= pane.viewport.y + pane.viewport.h;
        sprite.setVisible(inPane);
        if (inPane) sprite.setPosition(horse.x, horse.y).setRotation(-pane.rotation).setDisplaySize(displaySize * 1.3, displaySize);
      }
    }

    riders.forEach(({ state: rider, targetId, tug }, i) => {
      const { ring, rope } = this.lassos[i];
      const id = tug?.horseId ?? targetId;
      const horse = id === null ? undefined : live.get(id);
      ring.setVisible(!!horse);
      rope.setVisible(false);
      if (!horse) return;
      const size = horseDisplaySize(horse, panes[i].zoom) * 1.35;
      ring.setPosition(horse.x, horse.y).setDisplaySize(size, size).setTint(tug ? 0x57d8ff : 0xffffff);
      if (tug) {
        const dx = horse.x - rider.x; const dy = horse.y - rider.y;
        const length = Math.hypot(dx, dy);
        rope.setPosition(rider.x, rider.y).setRotation(Math.atan2(dy, dx)).setDisplaySize(length, 20);
        let ropeMask = cameraMask;
        for (const pane of panes) {
          const a = this.rig.worldToScreen(pane.player, horse.x, horse.y);
          const b = this.rig.worldToScreen(pane.player, rider.x, rider.y);
          const v = pane.viewport;
          const margin = 28;
          const overlaps = Math.max(a.x, b.x) + margin >= v.x && Math.min(a.x, b.x) - margin <= v.x + v.w
            && Math.max(a.y, b.y) + margin >= v.y && Math.min(a.y, b.y) - margin <= v.y + v.h;
          if (overlaps && pane.camera) ropeMask &= ~pane.camera.id;
        }
        rope.cameraFilter = ropeMask;
        rope.setVisible(length > 1 && ropeMask !== cameraMask);
      }
    });

    for (const [id, sprites] of this.horses) {
      if (live.has(id)) continue;
      sprites.forEach((sprite) => sprite.destroy());
      this.horses.delete(id);
    }
  }

  destroy(): void {
    for (const sprites of this.horses.values()) sprites.forEach((sprite) => sprite.destroy());
    this.lassos.forEach(({ ring, rope }) => { ring.destroy(); rope.destroy(); });
    this.horses.clear();
  }

  private ensureHorseTexture(key: string, number: number): void {
    if (this.scene.textures.exists(key)) return;
    this.ensureTexture(key, (ctx, c) => {
      // Symmetric top-down placeholder; numbers never inherit the horse's heading.
      ctx.fillStyle = '#f6d392'; ctx.strokeStyle = '#4d3022'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(c, c, c * 0.69, c * 0.43, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(c + c * 0.55, c, c * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#253447'; ctx.beginPath(); ctx.ellipse(c, c, c * 0.58, c * 0.39, 0, 0, Math.PI * 2); ctx.fill();
      const font = fontSizeFor(number);
      ctx.font = `bold ${font}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff8df'; ctx.fillStyle = '#fff8df';
      ctx.strokeText(String(number), c, c + 1); ctx.fillText(String(number), c, c + 1);
    }, NUMBER_TEXTURE_SIZE);
  }

  private ensureTexture(key: string, draw: (ctx: CanvasRenderingContext2D, center: number) => void, size: number): void {
    if (this.scene.textures.exists(key)) return;
    const tex = this.scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    draw(tex.context, size / 2);
    tex.refresh();
  }
}

function fontSizeFor(number: number): number { return number > 99 ? 36 : number > 9 ? 50 : 64; }

function horseDisplaySize(horse: Horse, zoom: number): number {
  return Math.max(horse.radius * 2.35, NUMBER_TEXTURE_SIZE * NUMBERRANCH.minTextPx / (fontSizeFor(horse.number) * zoom));
}
