import type Phaser from 'phaser';
import { JBQ_GARDEN_TOPICS } from '../../src/data/jbqGardenTopics';
import type { GardenStatistics } from './gardenStatistics';

export interface GardenStatsBounds { x: number; y: number; width: number; height: number }

const INK = '#fff2d2';
const MUTED = '#c5d3ad';
const GOLD = '#f3cb78';
const FONT = 'Trebuchet MS, Arial, sans-serif';

/** Draw a compact, responsive statistics card into the caller's empty child container. */
export function drawGardenStatsSidebar(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  stats: GardenStatistics & { reviewRemaining: number; reviewTotal: number },
  bounds: GardenStatsBounds,
): void {
  const { x, y, width, height } = bounds;
  if (width <= 0 || height <= 0) return;
  const pad = Math.min(20, width * .07, height * .055);
  const rowHeight = (height - pad * 2) / 14;
  const contentWidth = width - pad * 2;
  const row = (index: number, value: string, color = INK, size = 19, bold = false) => {
    const label = scene.add.text(x + pad, y + pad + rowHeight * index, value, {
      fontFamily: FONT, fontSize: Math.min(size, rowHeight * .69), color, fontStyle: bold ? 'bold' : 'normal',
    }).setOrigin(0);
    label.setScale(Math.min(1, contentWidth / Math.max(1, label.width)));
    container.add(label);
  };
  const bar = (index: number, fraction: number, color: number) => {
    const baseline = y + pad + rowHeight * (index + .78);
    container.add([
      scene.add.rectangle(x + pad, baseline, contentWidth, 4, 0x365846).setOrigin(0),
      scene.add.rectangle(x + pad, baseline, contentWidth * fraction, 4, color).setOrigin(0),
    ]);
  };

  container.add(scene.add.rectangle(x, y, width, height, 0x17352b, .96).setOrigin(0).setStrokeStyle(2, 0x9ab37c, .8));
  row(0, 'Garden statistics', GOLD, 23, true);
  row(1, `Wilted plants: ${stats.wilted}`);
  row(2, `Daily review left: ${stats.reviewRemaining}/${stats.reviewTotal}`);
  row(3, 'Regional development', MUTED, 16, true);
  const growing = stats.regions.filter(region => region.developed > 0).length;
  row(4, `${growing} of ${stats.regions.length} regions planted · ${Math.round(stats.development * 100)}%`);
  bar(4, stats.development, 0xb5d27d);
  row(5, 'Garden maturity', MUTED, 16, true);
  row(6, `${Math.round(stats.maturity * 100)}% · ${stats.mature} mature`);
  bar(6, stats.maturity, 0xf1c76b);
  row(7, 'Most active region', MUTED, 16, true);
  const active = stats.activeRegion;
  row(8, active ? JBQ_GARDEN_TOPICS[active.region] ?? active.region : 'No care completed yet');
  row(9, 'Favorites by number planted', MUTED, 16, true);
  const top = stats.favoritePlant;
  row(10, `Plant · ${top ? `${top.name} ×${top.count}` : '—'}`, INK, 16);
  const categories = { flower: 'Flower', shrub: 'Bush', tree: 'Tree' };
  stats.favorites.forEach((favorite, index) => {
    row(index + 11, `${categories[favorite.category]} · ${favorite.count ? `${favorite.name} ×${favorite.count}` : '—'}`, INK, 16);
  });
}
