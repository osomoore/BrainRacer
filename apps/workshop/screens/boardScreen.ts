/**
 * board: the challenge board. Wide layout: three cards over one full-width detail panel.
 * Tall layout: the same single view (challenge tabs, then a tall panel with the selected challenge text). "Test it!" starts a run: go('run', { challengeId }).
 */
import type Phaser from 'phaser';
import { WS_BUDDIES_ENABLED, WS_ELEMENT_FX, WS_ROOM, WS_UI } from '../config';
import type { PaneContext, Screen, ScreenFactory } from '../core/runtime';
import type { Challenge, WorkshopProgress } from '../core/types';
import { ensureCurrencyIcon } from '../art/icons';
import { engine } from '../logic';
import { failLines } from '../logic/failHints';
import { newAdminChallenges } from '../shell/adminMode';
import { Button } from '../ui/Button';
import { Confirm } from '../ui/Confirm';
import { FocusGroup } from '../ui/FocusGroup';
import { Pager } from '../ui/Pager';
import { pageCount, pageItems } from '../ui/paging';
import { promptLabel } from '../ui/input';
import { addTouchBackButton, cardColor } from '../ui/screenChrome';
import { COLORS, circleTexture, fitText, makeText, ringTexture, roundedOriginY, roundedTexture } from '../ui/style';
import { roomBackdrop } from './room/backdrop';
import { buildBlocks, planDetail, type Measure } from './board/cardText';
import { boardLayout, detailFonts, type BoardLayout } from './board/layout';
import { chooseBoardFocus, restoreChallengeIndex, type BoardFocusKey } from './board/focusChoice';
import { challengeReward, rewardLabel, rewardTextWidth, stageTextWidth } from './board/reward';
import { CARD_STATUS_BADGE, cardStatuses, type CardStatus } from './board/cardStatus';
import { isBackGuarded } from './backGuard';
import { currentProgress } from './room/progress';
import { challengeTitle } from '../logic/wording';
import { roomLayout } from './room/layout';
import { builderReferenceBounds, faeryBuilderView } from './builderModel';
import { WAND_NEUTRAL_FX } from '../art/faery/elementArt';
import { startElementFx, startWingArcFx, wandSparkleCount, wandTipLocal } from './room/elementFx';
import { Fx } from '../run/common/fx';

const STAGE_COLORS = [0xffd23f, 0x7fd6ff, 0xffa3b8, 0xb8e986, 0xd5b8ff];
/** Card footer pill (stage count + reward) height and inner margin from the card edge. */
const FOOTER_H = 54;
const CARD_PAD = 8;
/** Selection survives screen swaps and is scoped by pane, profile, workshop, and admin state. */
interface BoardReturn { challengeId?: string; selectedIndex: number; textPage: number; focus?: BoardFocusKey }
const boardReturn = new WeakMap<object, Map<string, BoardReturn>>();
let canvasCtx: CanvasRenderingContext2D | null | undefined;
const measure: Measure = (text, size) => {
  if (canvasCtx === undefined) canvasCtx = document.createElement('canvas').getContext('2d');
  if (!canvasCtx) return text.length * size * 0.6;
  canvasCtx.font = `bold ${size}px ${WS_UI.font}`;
  return canvasCtx.measureText(text).width;
};

/** Corner badge diameter (px) and how far it pokes out past the card corner. */
const BADGE_D = 56;
const BADGE_OUT = 14;

/** The status badge (coloured disc + glyph) exactly as a card shows it, at any diameter: used on the card corner
 * and reused verbatim in the Help popup so the two visuals can never drift apart. */
function drawStatusBadge(scene: Phaser.Scene, x: number, y: number, status: CardStatus, d: number): Phaser.GameObjects.GameObject[] {
  const badge = CARD_STATUS_BADGE[status];
  return [
    scene.add.image(x, y, circleTexture(scene, d, COLORS[badge.color])),
    makeText(scene, x, y + 2, badge.glyph, { size: Math.round(d * 40 / 56), color: badge.color === 'yellow' ? COLORS.ink : COLORS.paper }),
  ];
}
/** Ambient element fx depth: behind the cards/panel (both default/explicit depths above this) but above the
 * backdrop (-900/-850), so it reads as background atmosphere and never covers the challenge UI. */
const AMBIENT_FX_DEPTH = -700;

const boardScreen: ScreenFactory = (): Screen => {
  let ctx: PaneContext;
  let L: BoardLayout;
  let group: FocusGroup;
  let progress: WorkshopProgress;
  let sel = 0;
  let cardPage = 0;
  let textPage = 0;
  let busy = false;
  let cardPager: Pager | undefined;
  let textPager: Pager | undefined;
  let cardBtns: Button[] = [];
  let lastFocus: Button | undefined;
  const staticObjs: Phaser.GameObjects.GameObject[] = [];
  let cardObjs: Phaser.GameObjects.GameObject[] = [];
  let detailObjs: Phaser.GameObjects.GameObject[] = [];
  let backBtn: Button;
  let helpBtn: Button;
  let help: Confirm | undefined;
  let newBtn: Button | undefined;
  let testBtn: Button | undefined;
  let ring: Phaser.GameObjects.Image | undefined;
  let sessionReturnKey = '';
  // Ambient element fx (see screens/room/elementFx.ts): a quieter version of her equipped Element's room stream,
  // so it still reads as "hers" on the challenge board. No model is drawn here, so this uses the room layout's
  // reserved model position purely as a virtual anchor/size for the same wing-arc + wand-sparkle math.
  let ambientFx: { stop(): void } | undefined;
  const ws = () => ctx.workshop ?? 'race';
  const wide = () => ctx.layout === 'wide';
  const ids = () => progress.active;
  const challenge = (): Challenge | undefined => progress.challenges[ids()[sel]];
  const displayTitle = (c: Challenge, _position?: number) => challengeTitle(c, ctx.reading());
  /** Direct hints remembered from the last failed run of a challenge (until it is won). */
  const hintsOf = (c: Challenge): string[] => failLines(engine.catalog(ws()), c, progress.failHints?.[c.id], ctx.reading());
  const hook = (fn: () => void): Phaser.GameObjects.GameObject => ({ destroy: fn, scene: ctx.scene } as unknown as Phaser.GameObjects.GameObject);
  const kill = (list: Phaser.GameObjects.GameObject[]) => { list.forEach((o) => { if (o.scene) o.destroy(); }); list.length = 0; };

  const readProgress = () => {
    const save = ctx.save();
    const p = currentProgress(ctx, ws());
    if (!ctx.adminMode && JSON.stringify(save.workshops[ws()]) !== JSON.stringify(p)) ctx.commit({ ...save, workshops: { ...save.workshops, [ws()]: p } });
    progress = p;
  };

  // ------------------------------------------------------------ cards
  const buildCards = () => {
    kill(cardObjs);
    cardBtns = [];
    const scene = ctx.scene;
    const list = ids();
    const first = cardPage * L.perPage;
    const statuses = cardStatuses(engine.catalog(ws()), progress);
    pageItems(list, cardPage, L.perPage).forEach((id, k) => {
      const c = progress.challenges[id];
      const slot = L.cards[k];
      const gi = first + k;
      const b = new Button(scene, {
        x: slot.x, y: slot.y, w: slot.w, h: slot.h, color: cardColor(c.boardColor ?? gi),
        onClick: () => {
          ctx.audio.sfx('select');
          group.focus(b); lastFocus = b; select(gi);
        },
      });
      const stages = c.stages.length;
      const reward = challengeReward(c);
      if (L.compactCards) {
        const t = makeText(scene, -slot.w / 2 + 30, 0, displayTitle(c, gi), { size: slot.h > 120 ? 56 : 48, align: 'left', origin: [0, 0.5] });
        fitText(t, slot.w - 330);
        b.add(t);
        addFooter(b, slot.h / 2 - 40, stages, reward);
      } else { // the title above the reward footer (the stage count is in the detail on narrow tabs)
        const footerY = slot.h / 2 - CARD_PAD - FOOTER_H / 2;
        const titleBox = slot.h - 2 * CARD_PAD - FOOTER_H - CARD_PAD;
        // keep the corner badges (status top-right, hint top-left) clear of the centred title
        const t = makeText(scene, 0, -slot.h / 2 + CARD_PAD + titleBox / 2, displayTitle(c, gi), { size: wide() ? 48 : 44, wrap: slot.w - 24 - 2 * (BADGE_D - BADGE_OUT) });
        for (let size = wide() ? 44 : 40; t.height > titleBox && size >= 32; size -= 4) t.setFontSize(size);
        b.add(t);
        addFooter(b, footerY, wide() ? stages : 1, reward);
      }
      { // top-right badge: check = you own everything, $ = you can buy what is missing, X = not yet
        const d = BADGE_D, bx = slot.w / 2 - d / 2 + BADGE_OUT, by = -slot.h / 2 + d / 2 - BADGE_OUT;
        b.add(drawStatusBadge(scene, bx, by, statuses.of(c), d));
      }
      if (hintsOf(c).length) { // a yellow "!" (top-left) says this card remembers a hint (shown in the detail)
        const d = BADGE_D, hx = -slot.w / 2 + d / 2 - BADGE_OUT, hy = -slot.h / 2 + d / 2 - BADGE_OUT;
        b.add([scene.add.image(hx, hy, circleTexture(scene, d, COLORS.yellow)), makeText(scene, hx, hy, '!', { size: 40, color: COLORS.ink })]);
      }
      cardBtns.push(b);
      cardObjs.push(b);
    });
    const pages = pageCount(list.length, L.perPage);
    if (pages > 1) {
      cardPager = new Pager(scene, { x: L.pager.x, y: L.pager.y, gap: L.pager.gap, pages, page: cardPage, onChange: (p) => { cardPage = p; sel = Math.min(p * L.perPage, list.length - 1); refreshAll(); } });
      cardObjs.push(hook(() => { cardPager?.destroy(); cardPager = undefined; }));
    }
    ring = scene.add.image(0, 0, ringTexture(scene, L.cards[0].w + 24, L.cards[0].h + 24, COLORS.blue, 14)).setDepth(-1);
    cardObjs.push(ring);
    placeRing();
  };

  function placeRing(): void {
    if (!ring) return;
    const idx = sel - cardPage * L.perPage;
    if (idx >= 0 && idx < cardBtns.length) ring.setPosition(L.cards[idx].x, L.cards[idx].y).setVisible(true); else ring.setVisible(false);
  }

  /** Card footer: one white pill centred on (0, y) with the stage count (when several stages) and the reward coins. */
  function addFooter(b: Button, y: number, stages: number, reward: number): void {
    const scene = ctx.scene;
    const pad = 20, gap = 24, icon = 48, iconGap = 6;
    const showStages = stages > 1;
    const stageText = `${stages} stages`;
    const stageW = showStages ? stageTextWidth(stageText, measure) : 0;
    const rewardW = icon + iconGap + rewardTextWidth(reward, measure);
    const w = pad * 2 + stageW + (showStages ? gap : 0) + rewardW;
    const h = FOOTER_H;
    const objs: Phaser.GameObjects.GameObject[] = [
      scene.add.image(0, y, roundedTexture(scene, w, h, 0xffffff, { radius: 27, shadow: 0, strokeW: 4, gloss: false })).setOrigin(0.5, roundedOriginY(h, 0)),
    ];
    let x = -w / 2 + pad;
    if (showStages) {
      objs.push(makeText(scene, x, y, stageText, { size: 40, color: COLORS.ink, align: 'left', origin: [0, 0.5] }));
      x += stageW + gap;
    }
    objs.push(scene.add.image(x + icon / 2, y, ensureCurrencyIcon(scene, ws())).setDisplaySize(icon, icon));
    objs.push(makeText(scene, x + icon + iconGap, y, rewardLabel(reward), { size: 40, color: COLORS.ink, align: 'left', origin: [0, 0.5] }));
    b.add(objs);
  }

  // ------------------------------------------------------------ detail
  const buildDetail = () => {
    kill(detailObjs);
    textPager = undefined;
    testBtn = undefined;
    const scene = ctx.scene;
    const c = challenge();
    if (!c) return;
    const P = L.panel;
    detailObjs.push(scene.add.image(P.x, P.y, roundedTexture(scene, P.w, P.h, 0xffffff, { radius: 36 })).setOrigin(0.5, roundedOriginY(P.h)).setDepth(-300));
    if (!wide()) { // The selected card already shows the title in the wide layout.
      const title = makeText(scene, L.title.x, L.title.y, displayTitle(c, sel), { size: L.title.size, align: 'left', origin: [0, 0.5], color: COLORS.ink });
      fitText(title, L.title.maxW);
      detailObjs.push(title);
    }

    const T = L.textArea;
    const multi = c.stages.length > 1;
    const indent = 96;
    const blocks = buildBlocks(c, ctx.reading(), hintsOf(c));
    const planAt = (boxH: number) => planDetail(blocks, {
      maxW: T.w, indent, boxH, sizes: detailFonts(ctx.layout), lineGap: WS_ROOM.detailLineGap, blockGap: 14, measure,
    });
    // Everything normally fits on one page; only when it does not, make room for the text pager and paginate.
    let plan = planAt(T.h);
    if (plan.pages.length > 1) plan = planAt(T.h - L.pagerReserve);
    textPage = Math.min(textPage, plan.pages.length - 1);
    for (const pb of plan.pages[textPage] ?? []) {
      const isReq = pb.block.kind === 'req';
      const isHint = pb.block.kind === 'hint';
      const tx = T.x + (isReq || isHint ? indent : 0);
      const t = makeText(scene, tx, T.y + pb.y, pb.lines.join('\n'), { size: plan.size, align: 'left', origin: [0, 0], bold: isReq || isHint, color: isReq ? COLORS.ink : isHint ? WS_ROOM.hintText : 0x4a4a6a });
      t.setLineSpacing(Math.round(plan.size * 0.1));
      detailObjs.push(t);
      if (isReq) {
        const d = 64;
        const cy = T.y + pb.y + Math.min(plan.size * 0.7, 34);
        detailObjs.push(scene.add.image(T.x + d / 2, cy, circleTexture(scene, d, STAGE_COLORS[pb.block.stage % STAGE_COLORS.length])));
        detailObjs.push(makeText(scene, T.x + d / 2, cy, multi ? String(pb.block.stage + 1) : '★', { size: 44, color: COLORS.ink }));
      } else if (isHint) {
        const d = 64;
        const cy = T.y + pb.y + Math.min(plan.size * 0.7, 34);
        detailObjs.push(scene.add.image(T.x + d / 2, cy, circleTexture(scene, d, COLORS.yellow)));
        detailObjs.push(makeText(scene, T.x + d / 2, cy, '!', { size: 44, color: COLORS.ink }));
      }
    }
    if (plan.pages.length > 1) {
      textPager = new Pager(scene, { x: L.textPager.x, y: L.textPager.y, gap: L.textPager.gap, pages: plan.pages.length, page: textPage, onChange: (p) => { textPage = p; buildDetail(); setFocusables(); } });
      if (!wide() && textPage < plan.pages.length - 1) detailObjs.push(makeText(scene, L.textPager.x, L.textPager.y - 95, 'More ▼', { size: 48, color: COLORS.ink }));
      detailObjs.push(hook(() => { textPager?.destroy(); textPager = undefined; }));
    }

    const test = new Button(scene, {
      x: L.testBtn.x, y: L.testBtn.y, w: L.testBtn.w, h: L.testBtn.h, label: 'Test it!', fontSize: 64, color: COLORS.green, textColor: COLORS.paper,
      badge: promptLabel(ctx.input, 'confirm'), onClick: () => startRun(c.id, 'test'),
    });
    detailObjs.push(test);
    testBtn = test;
  };

  function focusKey(button: Button | undefined): BoardFocusKey | undefined {
    if (!button) return undefined;
    const card = cardBtns.indexOf(button);
    if (card >= 0) return `card:${ids()[cardPage * L.perPage + card]}`;
    if (cardPager?.prev === button) return 'cardPrev';
    if (cardPager?.next === button) return 'cardNext';
    if (textPager?.prev === button) return 'textPrev';
    if (textPager?.next === button) return 'textNext';
    if (newBtn === button) return 'newChallenges';
    if (testBtn === button) return 'test';
    if (backBtn === button) return 'back';
    return undefined;
  }

  function saveReturn(challengeId?: string, focus = focusKey(group.focused)): void {
    const selectedId = challenge()?.id;
    challengeId ??= focus?.startsWith('card:') ? focus.slice(5) : selectedId;
    const records = boardReturn.get(ctx) ?? new Map<string, BoardReturn>();
    records.set(sessionReturnKey, {
      challengeId, selectedIndex: restoreChallengeIndex(ids(), challengeId, sel),
      textPage: challengeId === selectedId ? textPage : 0, focus,
    });
    boardReturn.set(ctx, records);
  }

  function startRun(id: string, focus: BoardFocusKey): void {
    if (busy) return;
    ctx.selectBoardChallenge(id);
    saveReturn(id, focus);
    busy = true;
    ctx.audio.sfx('select');
    ctx.go('run', { challengeId: id });
  }

  // ------------------------------------------------------------ focus / modes
  function setFocusables(restore?: BoardReturn): void {
    const list: Button[] = [...cardBtns];
    if (cardPager) list.push(...cardPager.buttons);
    if (newBtn) list.push(newBtn);
    if (textPager) list.push(...textPager.buttons);
    if (testBtn) list.push(testBtn);
    list.push(backBtn, helpBtn);
    group.set(list);
    const selectedCard = cardBtns[sel - cardPage * L.perPage];
    let target: Button | undefined = lastFocus && list.includes(lastFocus) ? lastFocus : selectedCard;
    if (restore) {
      const available = new Map<BoardFocusKey, Button>();
      for (const button of list) {
        const key = focusKey(button);
        if (key && button.isEnabled) available.set(key, button);
      }
      const key = chooseBoardFocus(restore.focus, [...available.keys()], focusKey(selectedCard));
      if (key) target = available.get(key);
    }
    group.focus(target ?? list[0]);
    lastFocus = group.focused;
  }

  function select(i: number): void {
    if (i === sel) return;
    sel = i;
    textPage = 0;
    placeRing();
    buildDetail();
    setFocusables();
    ctx.selectBoardChallenge(challenge()?.id);
  }

  function refreshAll(restore?: BoardReturn): void {
    buildCards();
    buildDetail();
    setFocusables(restore);
    ctx.selectBoardChallenge(challenge()?.id);
  }

  /** Explanation rows for the Help popup, in the same order as the card corner badges. */
  const HELP_ROWS: { status: CardStatus; label: string }[] = [
    { status: 'owned', label: 'You own all the parts.' },
    { status: 'buyable', label: 'You can buy the parts.' },
    { status: 'locked', label: 'Parts you can’t get yet.' },
  ];

  const openHelp = () => {
    if (busy || help?.open) return;
    ctx.audio.sfx('select');
    const scene = ctx.scene;
    const cx = L.size.w / 2, cy = L.size.h / 2;
    const w = Math.min(900, L.size.w - 60);
    const d = 64, pad = 40, iconGap = 28, rowGap = 76;
    const iconX = cx - w / 2 + pad + d / 2;
    const textX = iconX + d / 2 + iconGap;
    const startY = cy - 100 - rowGap; // same vertical centre the old 3-line text block used
    help = new Confirm(scene, {
      cx, cy, w,
      // Each row's icon is drawn by `decorate` below (the same badge the card shows); this text carries only the
      // wording, so there is nothing left for the glyph-and-colour-word approximation to drift out of sync with.
      text: '',
      decorate: (depth) => {
        const objs: Phaser.GameObjects.GameObject[] = [];
        HELP_ROWS.forEach((row, i) => {
          const y = startY + i * rowGap;
          objs.push(...drawStatusBadge(scene, iconX, y, row.status, d));
          objs.push(makeText(scene, textX, y, row.label, { size: 44, align: 'left', origin: [0, 0.5] }));
        });
        objs.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(depth));
        return objs;
      },
      single: true, touch: ctx.input.touch, audio: ctx.audio,
      onYes: () => { help = undefined; },
    });
  };

  const handleBack = () => {
    if (isBackGuarded(ctx, ctx.scene.time.now)) return;
    leave();
  };

  const leave = () => {
    if (busy) return;
    saveReturn();
    busy = true;
    ctx.audio.sfx('back');
    ctx.go('room', { from: 'center' });
  };

  const leaveToPicker = () => {
    if (busy) return;
    busy = true;
    ctx.audio.sfx('back');
    ctx.go('pickWorkshop');
  };

  const rebuildAdmin = () => {
    if (!newAdminChallenges(ctx)) return;
    ctx.audio.sfx('sparkle');
    sel = 0; cardPage = 0; textPage = 0;
    progress = currentProgress(ctx, ws());
    lastFocus = undefined;
    refreshAll();
  };

  return {
    create(c) {
      ctx = c;
      sessionReturnKey = `${ws()}|${ctx.profileId ?? ''}|${ctx.adminMode ? 'admin' : 'player'}`;
      const scene = ctx.scene;
      ctx.audio.music(ws() === 'race' ? 'raceShop' : 'dinoLab');
      readProgress();
      L = boardLayout(ctx.layout, ctx.adminMode);
      const records = boardReturn.get(ctx);
      const restore = records?.get(sessionReturnKey);
      records?.delete(sessionReturnKey);
      if (restore) {
        sel = restoreChallengeIndex(ids(), restore.challengeId, restore.selectedIndex);
        cardPage = Math.floor(sel / L.perPage);
        textPage = ids()[sel] === restore.challengeId ? restore.textPage : 0;
      }
      const RL = roomLayout(ctx.layout, [], WS_BUDDIES_ENABLED[ws()]);
      const bg = roomBackdrop(scene, ws(), ctx.layout, RL.floorY);
      staticObjs.push(scene.add.image(0, 0, bg.key).setOrigin(0).setDepth(-900));
      staticObjs.push(scene.add.rectangle(0, 0, L.size.w, L.size.h, 0xffffff, 0.45).setOrigin(0).setDepth(-850));
      if (ws() === 'faery') {
        const anchor = { x: RL.model.x, y: RL.model.groundY };
        const bounds = builderReferenceBounds(ctx, ws(), progress.model);
        const fitScale = Math.min(RL.model.maxW / bounds.width, RL.model.maxH / bounds.height);
        const fxLayer = scene.add.container(0, 0).setDepth(AMBIENT_FX_DEPTH);
        staticObjs.push(fxLayer);
        const fx = new Fx({ scene, layer: fxLayer });
        const wing = startWingArcFx(fx, fxLayer, anchor, progress.model.element, progress.model.wings, WS_ELEMENT_FX.boardCount, fitScale);
        const tip = wandTipLocal(faeryBuilderView(scene));
        const wand = startElementFx(fx, fxLayer, { x: anchor.x + tip.x * fitScale, y: anchor.y + tip.y * fitScale }, progress.model.element,
          { count: wandSparkleCount(WS_ELEMENT_FX.boardCount), size: WS_ELEMENT_FX.ambientSize }, { fallback: WAND_NEUTRAL_FX });
        ambientFx = (wing || wand) ? { stop: () => { wing?.stop(); wand?.stop(); } } : undefined;
      }
      group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
      backBtn = new Button(scene, { x: L.back.x, y: L.back.y, w: L.back.w, h: L.back.h, label: ctx.input.touch ? 'Room' : 'Back', fontSize: 52, color: 0xffb3b3, badge: promptLabel(ctx.input, 'back'), onClick: handleBack });
      helpBtn = new Button(scene, {
        x: wide() ? L.testBtn.x - L.testBtn.w / 2 - 120 : L.size.w - 130,
        y: !wide() && ctx.adminMode ? 72 : L.back.y,
        w: 170, h: WS_UI.tapMin, label: 'Help', fontSize: 48,
        color: COLORS.blue, textColor: COLORS.paper, onClick: openHelp,
      });
      staticObjs.push(backBtn, helpBtn);
      if (ctx.input.touch) {
        staticObjs.push(addTouchBackButton(scene, leaveToPicker));
      }
      if (ctx.adminMode) {
        newBtn = new Button(scene, { x: L.newBtn.x, y: L.newBtn.y, w: L.newBtn.w, h: L.newBtn.h, label: 'New Challenges', fontSize: 48, color: COLORS.blue, textColor: COLORS.paper, onClick: () => rebuildAdmin() });
        staticObjs.push(newBtn);
      }
      refreshAll(restore);
    },
    update() {
      for (const a of ctx.input.poll()) {
        if (help?.open) { help.handle(a); return; }
        if (busy) continue;
        const f = group.focused;
        if (a === 'back') { handleBack(); continue; }
        if (a === 'confirm' && f && cardBtns.includes(f)) {
          const id = ids()[cardPage * L.perPage + cardBtns.indexOf(f)];
          startRun(id, `card:${id}`);
          continue;
        }
        // Rare long text: Down from the Test button or the text pager turns to the next page, so a pad needs no hunting.
        if (a === 'down' && textPager && f && (f === testBtn || textPager.buttons.includes(f)) && textPager.page < textPager.count - 1) {
          ctx.audio.sfx('click');
          textPager.go(1);
          if (testBtn) { group.focus(testBtn); lastFocus = testBtn; }
          continue;
        }
        group.handle(a);
      }
      const f = group.focused;
      if (f !== lastFocus) {
        lastFocus = f;
        const k = f ? cardBtns.indexOf(f) : -1;
        if (k >= 0) select(cardPage * L.perPage + k);
      }
    },
    destroy() {
      if (!busy && group) saveReturn();
      help?.destroy();
      group?.destroy();
      cardPager?.destroy(); textPager?.destroy();
      cardPager = undefined; textPager = undefined;
      ambientFx?.stop();
      ambientFx = undefined;
      for (const list of [cardObjs, detailObjs, staticObjs]) kill(list);
      cardBtns = [];
    },
  };
};

export default boardScreen;
