import { GARDEN } from '../../src/config/gardenConfig';

export interface DockRect { x: number; y: number; w: number; h: number }
export interface DockPoint { x: number; y: number; size: number; width?: number }
export interface GardenQuestionLayout {
  world: DockRect;
  question: DockRect;
  answers: [DockRect, DockRect, DockRect, DockRect];
}
export interface GardenDockLayout {
  dock: DockRect;
  close: DockPoint;
  header: DockRect;
  summary: DockRect;
  artwork: DockRect;
  instruction: DockRect;
  actions: { replant: DockPoint; contextual: DockPoint };
}

/** Width reserved by the dock. Keep this shared by the map viewport and HUD drawing code. */
export function gardenDockWidth(screenWidth: number, open: boolean, insetRight = 0): number {
  if (!open || screenWidth <= 0) return 0;
  const target = Math.max(GARDEN.dockMinWidth, Math.min(GARDEN.dockMaxWidth, screenWidth * GARDEN.dockWidthFraction));
  return Math.max(0, Math.min(screenWidth, target - Math.max(0, insetRight)));
}

/** Shared screen-space zones for both garden panel modes. Control points are centers. */
export function gardenDockLayout(screenWidth: number, screenHeight: number, insetRight = 0, insetTop = 0, insetBottom = 0): GardenDockLayout {
  const width = gardenDockWidth(screenWidth, true, insetRight);
  const height = Math.max(0, screenHeight);
  const cfg = GARDEN.dockLayout;
  const x = screenWidth - width;
  const topInset = Math.min(height, Math.max(0, insetTop));
  const bottomInset = Math.min(height - topInset, Math.max(0, insetBottom));
  const safeTop = topInset;
  const safeBottom = height - bottomInset;
  const pad = Math.min(cfg.edgePadding, width / 12, Math.max(0, (safeBottom - safeTop) / 12));
  const control = (fraction: number) => Math.max(cfg.minControlSize, Math.min(cfg.maxControlSize, height * fraction));
  const closeSize = control(cfg.closeSizeFraction);
  const actionSize = control(cfg.actionSizeFraction);
  const headerH = Math.min(height * cfg.headerHeightFraction, Math.max(0, height - 2 * pad));
  const summaryH = height * cfg.summaryHeightFraction;
  const instructionH = height * cfg.instructionHeightFraction;
  const footerH = Math.max((safeBottom - safeTop) * cfg.footerHeightFraction, actionSize + 2 * pad);
  const top = safeTop + pad;
  const header = { x: x + pad, y: top, w: Math.max(0, width - 2 * pad), h: headerH };
  const summary = { x: x + pad, y: header.y + header.h, w: header.w, h: summaryH };
  const instruction = { x: x + pad, y: safeBottom - pad - footerH - instructionH, w: header.w, h: instructionH };
  const artwork = {
    x: x + pad,
    y: summary.y + summary.h + pad,
    w: header.w,
    h: Math.max(0, instruction.y - pad - (summary.y + summary.h + pad)),
  };
  const actionY = safeBottom - pad - footerH / 2;
  const actionWidth = actionSize * cfg.actionWidthFactor;
  return {
    dock: { x, y: 0, w: width, h: height },
    close: { x: screenWidth - pad - closeSize / 2, y: top + closeSize / 2, size: closeSize },
    header, summary, artwork, instruction,
    actions: {
      replant: { x: x + pad + actionWidth / 2, y: actionY, size: actionSize, width: actionWidth },
      contextual: { x: screenWidth - pad - actionWidth / 2, y: actionY, size: actionSize, width: actionWidth },
    },
  };
}

/** Screen-space question and answer slots in the world area left of the dock.
 * Measured text heights let long wrapped text claim more of the available vertical space.
 */
export function gardenQuestionLayout(
  screenWidth: number,
  screenHeight: number,
  dockWidth: number,
  questionTextHeight: number,
  answerTextHeights: readonly number[],
  insetLeft = 0,
  insetTop = 0,
  insetRight = 0,
  insetBottom = 0,
): GardenQuestionLayout {
  const width = Math.max(0, screenWidth);
  const height = Math.max(0, screenHeight);
  const left = Math.min(width, Math.max(0, insetLeft));
  const right = Math.max(left, width - Math.max(0, dockWidth) - Math.max(0, insetRight));
  const top = Math.min(height, Math.max(0, insetTop));
  const bottom = Math.max(top, height - Math.max(0, insetBottom));
  const world = { x: left, y: top, w: right - left, h: bottom - top };
  const cfg = GARDEN.questionLayout;
  const pad = Math.min(cfg.edgePadding, world.w / 12, world.h / 12);
  const gap = Math.min(cfg.gap, Math.max(0, world.w / 12), Math.max(0, world.h / 12));
  const contentX = world.x + pad;
  const contentW = Math.max(0, world.w - 2 * pad);
  const contentTop = world.y + pad;
  const contentBottom = world.y + world.h - pad;
  const innerGap = Math.min(gap, Math.max(0, contentBottom - contentTop));
  const contentH = Math.max(0, contentBottom - contentTop - innerGap);
  const positive = (value: number | undefined) => Number.isFinite(value) ? Math.max(1, value!) : 1;
  const heights = [0, 1, 2, 3].map(index => positive(answerTextHeights[index]));
  const rowDemands = [Math.max(heights[0], heights[1]), Math.max(heights[2], heights[3])];
  const questionDemand = positive(questionTextHeight);
  const totalDemand = questionDemand + rowDemands[0] + rowDemands[1];
  const questionH = contentH * questionDemand / totalDemand;
  const answersTop = contentTop + questionH + innerGap;
  const answersH = Math.max(0, contentBottom - answersTop);
  const firstRowH = answersH * rowDemands[0] / (rowDemands[0] + rowDemands[1]);
  const answerGap = Math.min(gap, contentW / 12);
  const answerW = Math.max(0, (contentW - answerGap) / 2);
  const secondRowTop = answersTop + firstRowH;
  const secondRowH = Math.max(0, contentBottom - secondRowTop);
  const question = { x: contentX, y: contentTop, w: contentW, h: questionH };
  const answers: [DockRect, DockRect, DockRect, DockRect] = [
    { x: contentX, y: answersTop, w: answerW, h: firstRowH },
    { x: contentX + answerW + answerGap, y: answersTop, w: answerW, h: firstRowH },
    { x: contentX, y: secondRowTop, w: answerW, h: secondRowH },
    { x: contentX + answerW + answerGap, y: secondRowTop, w: answerW, h: secondRowH },
  ];
  return { world, question, answers };
}
