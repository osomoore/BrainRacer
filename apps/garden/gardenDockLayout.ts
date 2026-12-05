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
export interface GardenWorldControlsLayout {
  menu: DockPoint;
  advanceDay: DockPoint;
  devGrow: DockPoint;
  devDecrease: DockPoint;
  navigation: DockPoint[];
}

/** Largest whole-number scale that fits source art inside a screen-space slot. */
export function gardenIntegerFitScale(sourceWidth: number, sourceHeight: number, slotWidth: number, slotHeight: number): number {
  const sourceW = Number.isFinite(sourceWidth) ? Math.max(1, sourceWidth) : 1;
  const sourceH = Number.isFinite(sourceHeight) ? Math.max(1, sourceHeight) : 1;
  const widthScale = Number.isFinite(slotWidth) ? Math.max(0, slotWidth) / sourceW : 0;
  const heightScale = Number.isFinite(slotHeight) ? Math.max(0, slotHeight) / sourceH : 0;
  return Math.max(1, Math.floor(Math.min(widthScale, heightScale)));
}

/** Screen-space positions for world chrome. Centers and dimensions scale with screen height. */
export function gardenWorldControlsLayout(
  screenWidth: number,
  screenHeight: number,
  insetLeft = 0,
  insetTop = 0,
  insetRight = 0,
  insetBottom = 0,
): GardenWorldControlsLayout {
  const width = Math.max(0, screenWidth);
  const height = Math.max(0, screenHeight);
  const cfg = GARDEN.worldControls;
  const left = Math.min(width, Math.max(0, insetLeft));
  const right = Math.max(left, width - Math.max(0, insetRight));
  const top = Math.min(height, Math.max(0, insetTop));
  const bottom = Math.max(top, height - Math.max(0, insetBottom));
  const mobile = height < 600;
  const pad = Math.min(mobile ? cfg.mobileEdgePadding : cfg.edgePadding, (right - left) / 12, (bottom - top) / 12);
  const availableW = Math.max(0, right - left - 2 * pad);
  const availableH = Math.max(0, bottom - top - 2 * pad);
  const controlSize = (fraction: number, count: number, gap: number) => Math.min(
    availableH,
    Math.max(0, (availableW - gap * (count - 1)) / count),
    Math.max(cfg.minControlSize, height * fraction),
  );
  const mainSize = controlSize(cfg.mainSizeFraction, 2, cfg.mainGap);
  const devSize = controlSize(cfg.devSizeFraction, 2, cfg.devGap);
  const menu = { x: left + pad + mainSize / 2, y: top + pad + mainSize / 2, size: mainSize };
  const advanceDay = { x: menu.x + mainSize + cfg.mainGap, y: menu.y, size: mainSize };
  const navGap = Math.min(mobile ? cfg.mobileNavGap : cfg.navGap, availableW / 12);
  const navSize = Math.min(mobile ? cfg.mobileNavSize : cfg.navSize, availableH / 2, (availableW - 3 * navGap) / 5);
  const canSize=2*navSize;
  const navY=bottom-pad-canSize/2;
  const navigation = [
    {x:left+pad+canSize/2,y:navY,size:canSize},
    ...Array.from({length:3},(_,index)=>({
      x:left+pad+canSize+navGap+navSize/2+index*(navSize+navGap),y:bottom-pad-navSize/2,size:navSize,
    })),
  ];
  const navWidth = canSize + 3 * (navSize + navGap);
  const devWidth = 2 * devSize + cfg.devGap;
  const devY = bottom - pad - devSize / 2 - (navWidth + devWidth > availableW ? canSize + navGap : 0);
  const devDecrease = { x: right - pad - devSize / 2, y: devY, size: devSize };
  const devGrow = { x: devDecrease.x - devSize - cfg.devGap, y: devY, size: devSize };
  return { menu, advanceDay, devGrow, devDecrease, navigation };
}

/** Width reserved by the dock. Keep this shared by the map viewport and HUD drawing code. */
export function gardenDockWidth(screenWidth: number, open: boolean, insetRight = 0, screenHeight = 0): number {
  if (!open || screenWidth <= 0) return 0;
  const mobile = screenHeight > 0 && screenHeight < 600;
  const target = mobile
    ? Math.max(210, Math.min(276, screenWidth * 0.3))
    : Math.max(GARDEN.dockMinWidth, Math.min(GARDEN.dockMaxWidth, screenWidth * GARDEN.dockWidthFraction));
  return Math.min(screenWidth, target + Math.max(0, insetRight));
}

/** Shared screen-space zones for both garden panel modes. Control points are centers. */
export function gardenDockLayout(screenWidth: number, screenHeight: number, insetRight = 0, insetTop = 0, insetBottom = 0): GardenDockLayout {
  const width = gardenDockWidth(screenWidth, true, insetRight, screenHeight);
  const height = Math.max(0, screenHeight);
  const cfg = GARDEN.dockLayout;
  const x = screenWidth - width;
  const safeRight = Math.max(x, screenWidth - Math.max(0, insetRight));
  const contentWidth = safeRight - x;
  const topInset = Math.min(height, Math.max(0, insetTop));
  const bottomInset = Math.min(height - topInset, Math.max(0, insetBottom));
  const mobile = height < 600;
  const safeTop = topInset;
  const safeBottom = height - bottomInset;
  const pad = Math.min(mobile ? 12 : cfg.edgePadding, contentWidth / 12, Math.max(0, (safeBottom - safeTop) / 12));
  const control = (fraction: number) => Math.max(mobile ? 34 : cfg.minControlSize,
    Math.min(mobile ? 64 : cfg.maxControlSize, height * fraction));
  const closeSize = control(cfg.closeSizeFraction);
  const actionSize = Math.max(mobile ? cfg.mobileActionMinSize : 0, control(cfg.actionSizeFraction));
  const headerH = Math.min(height * cfg.headerHeightFraction, Math.max(0, height - 2 * pad));
  const summaryH = height * cfg.summaryHeightFraction;
  const instructionH = height * cfg.instructionHeightFraction;
  const footerH = Math.max((safeBottom - safeTop) * (mobile ? 0.1 : cfg.footerHeightFraction), actionSize + 2 * pad);
  const top = safeTop + pad;
  const header = { x: x + pad, y: top, w: Math.max(0, contentWidth - 2 * pad), h: headerH };
  const summary = { x: x + pad, y: header.y + header.h, w: header.w, h: summaryH };
  const instruction = { x: x + pad, y: safeBottom - pad - footerH - instructionH, w: header.w, h: instructionH };
  const artwork = {
    x: x + pad,
    y: summary.y + summary.h + pad,
    w: header.w,
    h: Math.max(0, instruction.y - pad - (summary.y + summary.h + pad)),
  };
  const actionY = safeBottom - pad - footerH / 2;
  const actionWidth = Math.max(0,Math.min(actionSize * cfg.actionWidthFactor,(header.w-pad)/2));
  return {
    dock: { x, y: 0, w: width, h: height },
    close: { x: safeRight - pad - closeSize / 2, y: top + closeSize / 2, size: closeSize },
    header, summary, artwork, instruction,
    actions: {
      replant: { x: x + pad + actionWidth / 2, y: actionY, size: actionSize, width: actionWidth },
      contextual: { x: safeRight - pad - actionWidth / 2, y: actionY, size: actionSize, width: actionWidth },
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
  const rowGap = Math.min(gap * .45, answersH / 10);
  const firstRowH = (answersH - rowGap) * rowDemands[0] / (rowDemands[0] + rowDemands[1]);
  const answerGap = Math.min(gap, contentW / 12);
  const answerW = Math.max(0, (contentW - answerGap) / 2);
  const secondRowTop = answersTop + firstRowH + rowGap;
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
