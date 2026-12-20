import type { Circle, Vec2 } from './types';

/** Camera geometry supplied by the view layer, in local viewport coordinates. */
export interface Viewport {
  center: Vec2;
  rotation: number;
  zoom: number;
  width: number;
  height: number;
}

export function project(view: Viewport, point: Vec2): Vec2 {
  const x = point.x - view.center.x;
  const y = point.y - view.center.y;
  const c = Math.cos(view.rotation);
  const s = Math.sin(view.rotation);
  return { x: view.width / 2 + (x * c - y * s) * view.zoom, y: view.height / 2 + (x * s + y * c) * view.zoom };
}

export function unproject(view: Viewport, point: Vec2): Vec2 {
  const x = (point.x - view.width / 2) / view.zoom;
  const y = (point.y - view.height / 2) / view.zoom;
  const c = Math.cos(view.rotation);
  const s = Math.sin(view.rotation);
  return { x: view.center.x + x * c + y * s, y: view.center.y - x * s + y * c };
}

export function inView(view: Viewport, circle: Circle, margin = 0): boolean {
  const { x, y } = project(view, circle);
  const r = (circle.radius + margin) * view.zoom;
  return x >= -r && x <= view.width + r && y >= -r && y <= view.height + r;
}
