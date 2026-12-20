/**
 * station: the configuration menu for ONE aspect (data.aspect). The camera zooms on that part of the model; a strip
 * of swatches shows owned parts and the next shop offers. The model previews the highlighted part live.
 */
import { earnedBirthdayAppearances } from '../logic/birthdayRewards';
import { STARTER_BIRTHDAY_UI } from '../logic/birthday/wording';
import Phaser from 'phaser';
import { buildDetail } from '../art';
import { FaeryBuilderRig, type BuilderRig } from '../art/faery/builderRig';
import { CURRENCY_LABELS, ensureCurrencyIcon, ensurePriceTagIcon } from '../art/icons';
import { playSongCue, playWorkshopSfx } from '../audio';
import { WS_BUDDIES_ENABLED, WS_ELEMENT_FX, WS_FRIEND, WS_ROOM } from '../config';
import type { PaneContext, Screen, ScreenFactory } from '../core/runtime';
import { engine } from '../logic';
import { visibleAspectIds } from '../logic/aspects';
import { showBanner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Confirm } from '../ui/Confirm';
import { promptChip } from '../ui/input';
import { cardColor } from '../ui/screenChrome';
import { COLORS, fitText, makeText, roundedOriginY, roundedTexture } from '../ui/style';
import { roomBackdrop } from './room/backdrop';
import { addFaeryRoomPainting } from './room/faeryBackdrop';
import { mountFriendOrbit, type FriendPreviewHandle } from './room/buddyDisplay';
import { aspectIconTexture, starTexture } from './room/icons';
import { roomLayout } from './room/layout';
import { currentProgress } from './room/progress';
import { guardBackAfterPreview, isBackGuarded } from './backGuard';
import { cameraTarget, clampIndex, stationLayout, stripOffset, swatchLeft, withVariant } from './station/layout';
import { swatchTexture } from './station/swatch';
import { roomReferenceFit } from './modelFit';
import { buildBuilderModel, builderReferenceBounds, faeryBuilderView } from './builderModel';
import { stationOfferPriceLabel, stationWelcomeFree } from './stationWelcome';
import type { Model } from '../core/types';
import { WAND_NEUTRAL_FX } from '../art/faery/elementArt';
import { songFxKind } from '../art/faery/songArt';
import { Fx } from '../run/common/fx';
import {
  lanternFloatLocal, pixieDustLocal, startElementFx, startLanternLightFx, startPixieDustFx,
  startWingArcFx, wandSparkleCount, wandTipLocal,
} from './room/elementFx';

const BAND = 0x232a66;

function fitDetail(detail: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number): void {
  const bounds = detail.getBounds();
  const scale = Math.min(w / bounds.width, h / bounds.height);
  detail.setScale(scale).setPosition(x - bounds.centerX * scale, y - bounds.centerY * scale);
}

const stationScreen: ScreenFactory = (): Screen => {
  let ctx: PaneContext;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  let timer: Phaser.Time.TimerEvent | undefined;
  let rig: BuilderRig | undefined;
  // Song and Element show as particles above her head: neither changes anything on the body.
  let fx: Fx | undefined;
  let fxStream: { stop(): void } | undefined;
  let fxAnchor: { x: number; y: number } | undefined;
  // Pixie Dust (from the Extra) and the Lantern's light are live on every faery station, not just their own —
  // tracked separately from fxStream/fxAnchor above so they don't get caught up in that pair's song/element-only
  // restart logic. `extraOrigin` is her ground anchor + scale, the same on every aspect's station.
  let extraFx: { stop(): void } | undefined;
  let lanternFx: { stop(): void } | undefined;
  let extraOrigin: { x: number; y: number; scale: number } | undefined;
  // The ambient wing-arc + wand-sparkle fx (every aspect except Song, which keeps its own louder head-anchored
  // preview — see `playAspectFx`). Previewing a swatch can change the equipped element/wings art (most directly
  // on the Element/Wings stations themselves), so this has to be re-run on every highlight change, not just once
  // at setup — see `preview()`'s call to it below, and its own doc for the bug this fixes.
  let refreshAmbientFx: ((model: Model) => void) | undefined;
  /** The Friend creature circling her on the Friend station, so the choice is visible while you make it. */
  let friendOrbit: FriendPreviewHandle | undefined;
  let detail: Phaser.GameObjects.Container | null = null;
  let busy = false;
  let popup: Confirm | undefined;
  let moveBy: (d: number) => void = () => {};
  let doApply: () => void = () => {};
  let doLeave: () => void = () => {};
  let cleanSwatches: () => void = () => {};
  let focusAppearance: ((focused: boolean) => void) | undefined;
  let appearanceButton: Button | undefined;

  return {
    create(c, data) {
      ctx = c;
      const scene = ctx.scene;
      const ws = ctx.workshop ?? 'race';
      const cat = engine.catalog(ws);
      let progress = currentProgress(ctx, ws);
      const rewardParents = new Set(earnedBirthdayAppearances(progress.birthday).map(({ parent }) => parent));
      const shown = visibleAspectIds(cat, progress);
      const aspect = data.aspect && shown.includes(data.aspect) ? data.aspect : shown[0];
      const springsCloseup = ws === 'race' && aspect === 'springs';
      const aspectDef = cat.aspects.find((a) => a.id === aspect) ?? cat.aspects[0];
      let owned = engine.availableFor(ws, progress, aspect);
      let offers = ctx.adminMode ? [] : engine.shopOffers(ws, progress, aspect);
      let options = [...owned, ...offers.map((offer) => offer.variant)];
      const installed = progress.model[aspect];
      const nameOf = (id: string) => cat.variants.find((v) => v.id === id)?.name ?? id;
      let index = Math.max(0, options.indexOf(installed));
      let lastTouchTap: number | undefined;
      const L = stationLayout(ctx.layout);
      const RL = roomLayout(ctx.layout, shown, WS_BUDDIES_ENABLED[ws]);
      ctx.audio.music(ws === 'race' ? 'raceShop' : 'dinoLab');

      // ---- world: room backdrop + model, zoomed like a camera
      const world = scene.add.container(0, 0).setDepth(-500);
      objs.push(world);
      /**
       * Restart the Song notes above her head for the model being previewed. Song is the only aspect that
       * keeps this head-anchored preview (singing comes from her mouth) — Element used to share this path too,
       * which is why its particles appeared to come from her head (playtest); Element now goes through the
       * same wing-anchored `refreshAmbientFx` as every other station, just louder (see that function's doc).
       */
      const playAspectFx = (model: Model): void => {
        if (!fx || !fxAnchor) return;
        fxStream?.stop();
        fxStream = undefined;
        const spec = { kind: songFxKind(model.song ?? ''), over: undefined as Record<string, unknown> | undefined };
        fxStream = fx.stream(world, spec.kind, null, fxAnchor.x, fxAnchor.y, 320, spec.over ?? {});
      };
      /**
       * Pixie Dust and the lantern light, live on every faery station (unlike `playAspectFx` above, which only
       * covers the Song/Element stations' own louder preview). `aspect === 'lantern'` gates the light so it
       * only shows on the Lantern station itself, the way the wand-tip sparkle already behaves for 'wand'.
       */
      const updateExtraFx = (model: Model): void => {
        if (!fx || !extraOrigin) return;
        extraFx?.stop();
        extraFx = undefined;
        lanternFx?.stop();
        lanternFx = undefined;
        const view = faeryBuilderView(scene);
        const hand = pixieDustLocal(view);
        extraFx = startPixieDustFx(fx, world, { x: extraOrigin.x + hand.x * extraOrigin.scale, y: extraOrigin.y + hand.y * extraOrigin.scale }, model.extra) ?? undefined;
        if (aspect === 'lantern') {
          const floatPoint = lanternFloatLocal(view);
          lanternFx = startLanternLightFx(fx, world, { x: extraOrigin.x + floatPoint.x * extraOrigin.scale, y: extraOrigin.y + floatPoint.y * extraOrigin.scale }, model.lantern) ?? undefined;
        }
      };
      const bg = roomBackdrop(scene, ws, ctx.layout, RL.floorY);
      const backdrop = scene.add.image(0, 0, bg.key).setOrigin(0);
      if (ws === 'faery') {
        objs.push(backdrop.setDepth(-900), addFaeryRoomPainting(scene, L.size, progress.faeryBirthdayBackground));
      } else {
        world.add(backdrop);
        objs.push(scene.add.rectangle(0, 0, L.size.w, L.size.h, 0xffffff, 0.28).setOrigin(0).setDepth(-400));
      }

      const candidate = () => withVariant(progress.model, aspect, options[index]);
      const revealSprings = (modelRig: BuilderRig) => {
        for (const wheel of modelRig.parts.wheels as Phaser.GameObjects.Image[]) wheel.setAlpha(WS_ROOM.stationSpringsWheelAlpha);
      };
      const placeDetail = (preview: Phaser.GameObjects.Container) => {
        fitDetail(preview, L.stage.cx, L.stage.cy, Math.min(1100, L.size.w - 120), L.strip.bandY - L.topBandH - 36);
        preview.setDepth(-300);
      };

      let zoomTo = (_ms: number) => {};
      /** Reverses the entry zoom back to the room's framing (the world container at identity); no-op without a zoomed rig. */
      const zoomOut = (): number => {
        if (!rig) return 0;
        scene.tweens.killTweensOf(world);
        tweens.push(scene.tweens.add({ targets: world, x: 0, y: 0, scaleX: 1, scaleY: 1, duration: WS_ROOM.stationZoomMs, ease: 'Cubic.easeInOut' }));
        return WS_ROOM.stationZoomMs;
      };
      detail = buildDetail(scene, ws, candidate(), aspect);
      if (detail) {
        placeDetail(detail);
      } else {
        const modelRig = rig = buildBuilderModel(ctx, ws, progress.model, progress.faeryBirthdayLooks);
        const baseW = modelRig.width; // measured before the root is scaled (setModel re-measures including the scale)
        const roomBounds = builderReferenceBounds(ctx, ws, progress.model);
        let s0 = roomReferenceFit(roomBounds, RL, ctx.layout, ws, ctx.input.touch).scale;
        if (aspect === 'size' || ws === 'faery') {
          const availableW = L.size.w - 2 * WS_ROOM.modelTopClearancePx;
          const availableH = L.strip.bandY - L.topBandH - 2 * WS_ROOM.modelTopClearancePx;
          s0 = Math.min(s0, availableW / roomBounds.width, availableH / roomBounds.height);
        }
        let springsFrame: { x: number; y: number; scale: number } | undefined;
        if (springsCloseup) {
          // Measure unscaled previews once so swapping springs keeps the wheel and raised body in the same frame.
          const bounds = modelRig.root.getBounds();
          for (const { id: option } of cat.variants.filter((v) => v.aspect === aspect)) {
            if (option === installed) continue;
            modelRig.setModel(withVariant(progress.model, aspect, option));
            Phaser.Geom.Rectangle.Union(bounds, modelRig.root.getBounds(), bounds);
          }
          modelRig.setModel(candidate());
          revealSprings(modelRig);
          const margin = WS_ROOM.stationSpringsMarginPx;
          const scale = Math.min(
            (L.size.w - 2 * margin) / bounds.width,
            (L.strip.bandY - L.topBandH - 2 * margin) / bounds.height,
            WS_ROOM.stationMaxScale,
          );
          springsFrame = { x: bounds.centerX, y: bounds.centerY, scale };
          s0 = Math.min(s0, scale);
        }
        modelRig.root.setPosition(RL.model.x, RL.model.groundY).setScale(s0);
        world.add(modelRig.root);
        if (modelRig instanceof FaeryBuilderRig) {
          // Enables the live rig's own idle animations (wing flutter, lantern bob, bell sway — see
          // `builderRig.ts`'s `playFlutter`), which otherwise only ran in the room. Re-applied after every
          // `setModel` call inside `draw()`, so browsing swatches here keeps them running.
          modelRig.play('idle');
        }
        if (ws === 'faery') {
          extraOrigin = { x: RL.model.x, y: RL.model.groundY, scale: s0 };
          fx ??= new Fx({ scene, layer: world });
        }
        if (ws === 'faery' && aspect === 'song') {
          fxAnchor = { x: RL.model.x, y: RL.model.groundY - modelRig.height * s0 * 0.88 };
          playAspectFx(progress.model);
        } else if (ws === 'faery') {
          // Ambient element fx for every other aspect station: a quieter version of the room stream, so her
          // element still reads as "hers" while this station's own part is in the spotlight — EXCEPT on the
          // Element station itself, which gets the same anchors but a louder count (WS_ELEMENT_FX
          // .elementStationCount), the way the Wand station already does for its own tip sparkle. Two emission
          // sites (see elementFx.ts's module doc): wing motes arcing behind her, a small sparkle at the wand
          // tip in front. The wing layer is inserted just before the rig in `world`'s child list so it paints
          // behind it (Phaser Containers paint children in list order, not by `.depth`).
          fxAnchor = { x: RL.model.x, y: RL.model.groundY };
          const behindRig = scene.add.container(0, 0);
          world.addAt(behindRig, world.list.indexOf(modelRig.root));
          // Previewing a swatch can change the equipped element/wings art (most directly on the Element/Wings
          // stations themselves), so this has to re-run on every highlight change — see `preview()` below.
          // Assigning to the outer `refreshAmbientFx` lets `preview()` call it without re-deriving the layer
          // the ambient streams live behind (`behindRig`) or the per-station wing count.
          refreshAmbientFx = (model: Model) => {
            if (!fx || !fxAnchor) return;
            fxStream?.stop();
            fxStream = undefined;
            const view = faeryBuilderView(scene);
            const wingCount = aspect === 'element' ? WS_ELEMENT_FX.elementStationCount : WS_ELEMENT_FX.stationCount;
            const wing = startWingArcFx(fx, behindRig, fxAnchor, model.element, model.wings, wingCount, s0, WS_ELEMENT_FX.ambientSize, view);
            const tip = wandTipLocal(view);
            // The Wand station gets its own stronger tip sparkle (WS_ELEMENT_FX.wandStationCount) instead of the
            // usual quieter wandSparkleCount(wingCount) — you're looking right at the wand.
            const wandCount = aspect === 'wand' ? WS_ELEMENT_FX.wandStationCount : wandSparkleCount(wingCount);
            const wand = startElementFx(fx, world, { x: fxAnchor.x + tip.x * s0, y: fxAnchor.y + tip.y * s0 }, model.element,
              { count: wandCount, size: WS_ELEMENT_FX.ambientSize }, { fallback: WAND_NEUTRAL_FX });
            fxStream = (wing || wand) ? { stop: () => { wing?.stop(); wand?.stop(); } } : undefined;
          };
          refreshAmbientFx(progress.model);
          if (aspect === 'friend') {
            // The creature must circle (or, for a friend:ground variant, pace the floor) WHILE you are
            // choosing, updating on highlight rather than on confirm. Mounted into `world` so it shares the
            // station's zoom transform with the model.
            friendOrbit = mountFriendOrbit(
              scene,
              {
                center: () => ({ x: RL.model.x, y: RL.model.groundY - modelRig.height * s0 * WS_FRIEND.centreOfRig }),
                ground: () => ({ x: RL.model.x, y: RL.model.groundY }),
              },
              modelRig.height * s0 * WS_FRIEND.sizeOfRig,
              candidate().friend ?? '',
              1,
              world,
            );
          }
        }
        if (ws === 'faery') updateExtraFx(progress.model);
        zoomTo = (ms) => {
          const f = { ...modelRig.focus(aspect) };
          if (ws === 'faery') {
            const margin = WS_ROOM.modelTopClearancePx;
            f.x = roomBounds.x + roomBounds.width / 2;
            f.y = roomBounds.y + roomBounds.height / 2;
            f.zoom = Math.min(
              (L.size.w - 2 * margin) / roomBounds.width,
              (L.strip.bandY - L.topBandH - 2 * margin) / roomBounds.height,
            ) / s0;
          } else if (springsFrame) {
            f.x = springsFrame.x;
            f.y = springsFrame.y;
            f.zoom = springsFrame.scale / s0;
          } else if (ws === 'race' && aspect === 'bumpers') {
            // Both bumpers must be visible: centre on the car and zoom just enough to fit its whole length.
            f.x = 0;
            f.zoom = (L.size.w - 2 * WS_ROOM.stationBumperMarginPx) / ((baseW + 2 * WS_ROOM.stationBumperPadPx) * s0);
          } else if (aspect === 'size') {
            // Keep the largest option visible between the chrome bands; the same frame serves every size.
            f.x = roomBounds.x + roomBounds.width / 2;
            f.y = roomBounds.y + roomBounds.height / 2;
            f.zoom = 1;
          }
          const focus = { x: RL.model.x + f.x * s0, y: RL.model.groundY + f.y * s0 };
          const stage = ws === 'faery' || springsFrame || aspect === 'size'
            ? { cx: L.stage.cx, cy: (L.topBandH + L.strip.bandY) / 2 }
            : L.stage;
          const t = cameraTarget(focus, f.zoom, stage, WS_ROOM.stationMaxScale / s0);
          scene.tweens.killTweensOf(world);
          tweens.push(scene.tweens.add({ targets: world, x: t.x, y: t.y, scaleX: t.scale, scaleY: t.scale, duration: ms, ease: 'Cubic.easeInOut' }));
        };
        zoomTo(WS_ROOM.stationZoomMs);
      }

      // ---- bands
      const topH = L.topBandH;
      const top = scene.add.image(L.size.w / 2, topH, roundedTexture(scene, L.size.w + 80, topH + 60, BAND, { radius: 40, shadow: 0, strokeW: 0, gloss: false }))
        .setOrigin(0.5, 1).setDepth(10);
      const botH = L.size.h - L.strip.bandY;
      const bot = scene.add.image(L.size.w / 2, L.strip.bandY, roundedTexture(scene, L.size.w + 80, botH + 60, BAND, { radius: 40, shadow: 0, strokeW: 0, gloss: false }))
        .setOrigin(0.5, 0).setDepth(10);
      objs.push(top, bot);

      const aspectText = makeText(scene, L.aspect.x + 40, L.aspect.y, aspectDef.label, { size: L.aspect.size, color: COLORS.yellow, stroke: COLORS.ink }).setDepth(12);
      const aspectIcon = scene.add.image(L.aspect.x - aspectText.width / 2 - 34, L.aspect.y, aspectIconTexture(scene, ws, aspect)).setScale(0.8).setDepth(12);
      const nameText = makeText(scene, L.name.x, L.name.y, '', { size: L.name.size, color: COLORS.paper, stroke: COLORS.ink }).setDepth(12);
      const status = makeText(scene, L.size.w / 2, topH - 25, '', { size: 40, color: COLORS.yellow, stroke: COLORS.ink }).setDepth(12);
      const currency = CURRENCY_LABELS[ws];
      objs.push(aspectText, aspectIcon, nameText, status);

      // ---- swatches
      let swatches: Button[] = [];
      const buildSwatches = () => options.map((v, i) => {
        const offer = offers[i - owned.length];
        const b = new Button(scene, { x: 0, y: L.strip.y, w: L.strip.swatch, h: L.strip.swatch, color: offer ? (offer.affordable ? 0xffe4b8 : 0xe3dce5) : cardColor(i + 2), onClick: () => {
          if (busy) return;
          if (popup) return;
          focusAppearance?.(false);
          if (ctx.input.touch) {
            if (lastTouchTap !== i) {
              if (i !== index) select(i);
              lastTouchTap = i;
              return;
            }
            apply('equip', true);
            return;
          }
          if (i !== index) select(i);
          if (i === index || i >= owned.length) apply();
        } });
        const swatchSize = L.strip.swatch - 24;
        const detailSwatch = buildDetail(scene, ws, withVariant(progress.model, aspect, v), aspect);
        if (detailSwatch) {
          fitDetail(detailSwatch, 0, offer ? -20 : 0, swatchSize, offer ? swatchSize - 56 : swatchSize);
          b.add(detailSwatch);
        } else {
          const size = offer ? swatchSize - 36 : swatchSize;
          b.add(scene.add.image(0, offer ? -20 : 0, swatchTexture(ctx, ws, progress.model, aspect, v, size, progress.faeryBirthdayLooks)));
        }
        if (offer) {
          const y = L.strip.swatch / 2 - 30;
          const tag = scene.add.image(0, y, ensurePriceTagIcon(scene)).setDisplaySize(150, 74);
          b.add(tag);
          const free = stationWelcomeFree(offer, progress.freeParts[aspect]);
          if (!free) b.add(scene.add.image(-11, y, ensureCurrencyIcon(scene, ws)).setDisplaySize(48, 48));
          const price = makeText(scene, free ? 0 : 29, y, stationOfferPriceLabel(offer, progress.freeParts[aspect]), { size: 40, color: COLORS.ink });
          b.add(price);
        }
        if (v === installed) {
          const chip = scene.add.image(0, L.strip.swatch / 2 - 30, roundedTexture(scene, 150, 56, COLORS.green, { radius: 28, shadow: 0, strokeW: 4, gloss: false })).setOrigin(0.5, roundedOriginY(56, 0));
          b.add([chip, makeText(scene, 0, L.strip.swatch / 2 - 30, '✓ Now', { size: 40, color: COLORS.paper })]);
        }
        b.setDepth(14);
        return b;
      });
      const arrow = (x: number, label: string, dir: number) => {
        const b = new Button(scene, { x, y: L.strip.arrowY, w: L.strip.arrowW, h: L.strip.arrowH, label, fontSize: 72, color: COLORS.yellow, onClick: () => { if (!busy) select(index + dir); } });
        b.setDepth(15);
        objs.push(b);
        return b;
      };
      const left = arrow(L.strip.arrowL, '<', -1);
      const right = arrow(L.strip.arrowR, '>', 1);

      const use = new Button(scene, { x: L.use.x, y: L.use.y, w: L.use.w, h: L.use.h, label: 'Use it!', fontSize: 64, color: COLORS.green, textColor: COLORS.paper, badge: promptChip(ctx.input, 'confirm'), onClick: () => apply('equip', ctx.input.touch) });
      const back = new Button(scene, { x: L.back.x, y: L.back.y, w: L.back.w, h: L.back.h, label: 'Back', fontSize: 52, color: 0xffb3b3, badge: promptChip(ctx.input, 'back'), onClick: () => leave() });
      use.setDepth(16); back.setDepth(16);
      objs.push(use, back);

      // Scrolling row: every option sits at its content x minus the scroll offset; the camera clips the half-visible
      // neighbours at the pane edge and the arrows (drawn above) cover the inset.
      const geom = () => ({ count: options.length, swatch: L.strip.swatch, gap: L.strip.gap, windowW: L.size.w - 2 * L.strip.inset, peek: WS_ROOM.swatchPeek });
      let scroll = 0;
      let scrollTween: Phaser.Tweens.Tween | undefined;
      const placeSwatches = () => {
        const reach = L.strip.swatch / 2 + 4;
        swatches.forEach((b, i) => {
          b.x = L.strip.inset + swatchLeft(geom(), i) + L.strip.swatch / 2 - scroll;
          b.setVisible(b.x + reach > 0 && b.x - reach < L.size.w);
        });
      };
      const scrollTo = (animate: boolean) => {
        placeSwatches();
        const target = stripOffset(geom(), index, scroll);
        scrollTween?.remove();
        scrollTween = undefined;
        if (!animate || target === scroll) { scroll = target; placeSwatches(); return; }
        const state = { o: scroll };
        scrollTween = scene.tweens.add({ targets: state, o: target, duration: WS_ROOM.swatchScrollMs, ease: 'Quad.easeOut',
          onUpdate: () => { scroll = state.o; placeSwatches(); },
          onComplete: () => { scroll = target; placeSwatches(); scrollTween = undefined; } });
        tweens.push(scrollTween);
      };
      let firstRefresh = true;
      const refresh = () => {
        scrollTo(!firstRefresh);
        firstRefresh = false;
        swatches.forEach((b, i) => {
          b.setFocused(!appearanceButton?.isFocused && i === index);
          b.setEnabled(true);
        });
        left.setEnabled(index > 0).setVisible(options.length > 1);
        right.setEnabled(index < options.length - 1).setVisible(options.length > 1);
        const v = options[index];
        const offer = offers[index - owned.length];
        const free = offer ? stationWelcomeFree(offer, progress.freeParts[aspect]) : false;
        use.setLabel(ctx.input.touch ? (offer ? (free ? 'Get it free!' : `Buy ${offer.price}`) : 'OK') : (offer ? (free ? 'Get it free!' : `Buy for ${offer.price}`) : 'Use it!'));
        status.setText(ctx.input.touch ? (offer ? (free ? 'Price: Free' : `Price: ${offer.price} ${currency}`) : 'Owned') : '');
        nameText.setText(nameOf(v) + (v === installed ? '  ✓' : ''));
        nameText.setFontSize(L.name.size);
        fitText(nameText, L.name.maxW);
        if (appearanceButton) {
          const hasLook = owned.includes(v) && rewardParents.has(v);
          appearanceButton.setEnabled(hasLook).setVisible(hasLook);
          if (!hasLook) focusAppearance?.(false);
        }
      };

      const preview = () => {
        const model = candidate();
        const nextDetail = buildDetail(scene, ws, model, aspect);
        if (nextDetail) {
          detail?.destroy();
          detail = nextDetail;
          placeDetail(detail);
        } else if (rig) {
          rig.setModel(model);
          if (springsCloseup) revealSprings(rig);
          zoomTo(260);
        }
        // Song keeps its own head-anchored preview; every other faery aspect (including Element) re-runs the
        // wing/wand ambient fx so a previewed element/wings swap shows immediately (see refreshAmbientFx's doc
        // above — calling the wrong one of these two unconditionally used to stop the ambient stream on every
        // swatch move and not restart it, which is why the Wand station's particles used to flash once then
        // vanish, playtest).
        if (ws === 'faery' && aspect === 'song') playAspectFx(model);
        else refreshAmbientFx?.(model);
        if (ws === 'faery') updateExtraFx(model);
        // The Song is the one aspect you cannot see, so previewing it has to be audible; the cue's own
        // retrigger gate (WS_SONG_AUDIO.retriggerMs) keeps a fast arrow sweep from stacking voices.
        if (ws === 'faery' && aspect === 'song') playSongCue(ctx.audio, model.song ?? '');
        friendOrbit?.setVariant(model.friend ?? '');
      };
      const select = (i: number) => {
        const n = clampIndex(i, options.length);
        if (n === index) return;
        lastTouchTap = undefined;
        index = n;
        ctx.audio.sfx('click');
        refresh();
        preview();
      };
      const leave = (viaBack = true) => {
        if (busy || (viaBack && isBackGuarded(ctx, scene.time.now))) return;
        busy = true;
        ctx.audio.sfx('back');
        if (viaBack) guardBackAfterPreview(ctx, scene.time.now);
        timer = scene.time.delayedCall(zoomOut(), () => ctx.go('room', { from: aspect }));
      };
      const apply = (cue: 'equip' | 'buy' = 'equip', touchConfirm = false) => {
        if (busy) return;
        const variant = options[index];
        if (index >= owned.length) {
          const offer = offers[index - owned.length];
          if (!offer || popup) return;
          const free = stationWelcomeFree(offer, progress.freeParts[aspect]);
          const open = (text: string, single: boolean, onYes: () => void) => {
            popup = new Confirm(scene, {
              cx: L.size.w / 2, cy: L.size.h / 2, w: Math.min(L.size.w - 80, 900), text, single, defaultYes: true,
              audio: ctx.audio, touch: ctx.input.touch, depth: 500,
              onYes: () => { popup = undefined; onYes(); },
              onNo: () => { popup = undefined; },
            });
          };
          if (!offer.affordable) {
            playWorkshopSfx(ctx.audio, 'notEnough');
            open(`You have ${currentProgress(ctx, ws).wallet} ${currency}. You need ${offer.price}.`, true, () => {});
          } else if (touchConfirm) {
            buy(variant);
          } else {
            ctx.audio.sfx('select');
            open(free ? 'Get it for free?' : `Pay ${offer.price} ${currency}?`, false, () => buy(variant));
          }
          return;
        }
        if (variant === installed) { leave(false); return; }
        busy = true;
        const next = engine.setPart(ws, progress, aspect, variant);
        const cur = ctx.save();
        ctx.commit({ ...cur, workshops: { ...cur.workshops, [ws]: next } });
        playWorkshopSfx(ctx.audio, cue);
        rig?.play('happy');
        const star = starTexture(scene, 56);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const st = scene.add.image(L.stage.cx, L.stage.cy, star).setDepth(20).setScale(0.3);
          objs.push(st);
          tweens.push(scene.tweens.add({
            targets: st, x: L.stage.cx + Math.cos(a) * (240 + (i % 3) * 60), y: L.stage.cy + Math.sin(a) * (180 + (i % 3) * 40),
            scale: 1.1, alpha: 0, angle: 180, duration: WS_ROOM.stationConfirmMs, ease: 'Quad.easeOut',
          }));
        }
        timer = scene.time.delayedCall(Math.max(WS_ROOM.stationConfirmMs, zoomOut()), () => ctx.go('room', { from: aspect, partChanged: true }));
      };
      const buy = (variant: string) => {
        if (busy) return;
        {
          const purchase = engine.purchase(ws, currentProgress(ctx, ws), aspect, variant);
          if (purchase.status !== 'bought') {
            playWorkshopSfx(ctx.audio, 'notEnough');
            use.pulse();
            return;
          }
          const save = ctx.save();
          progress = purchase.progress;
          ctx.commit({ ...save, workshops: { ...save.workshops, [ws]: progress } });
          owned = engine.availableFor(ws, progress, aspect);
          offers = engine.shopOffers(ws, progress, aspect);
          options = [...owned, ...offers.map((offer) => offer.variant)];
          index = owned.indexOf(variant);
          swatches.forEach((b) => b.destroy());
          swatches = buildSwatches();
          refresh();
          preview();
          objs.push(showBanner(scene, { x: L.stage.cx, y: topH + 76, text: 'Bought!', color: 0xa8e6a1, ms: 900 }));
          apply('buy'); // buying also equips the new variant, like pressing "Use it!"
        }
      };

      moveBy = (d) => select(index + d); doApply = apply; doLeave = leave;
      swatches = buildSwatches();
      cleanSwatches = () => swatches.forEach((b) => b.destroy());
      if (ws === 'faery' && rewardParents.size) {
        appearanceButton = new Button(scene, {
          x: 170, y: L.topBandH + 60, w: 305, h: 100,
          label: ctx.reading() === 1 ? STARTER_BIRTHDAY_UI.look : 'Appearance', fontSize: 42, color: 0xf4b8e8,
          onClick: () => {
            if (!busy && !popup) ctx.go('birthdayRewards', { aspect, variant: options[index] });
          },
        }).setDepth(16).setName('birthday-appearance');
        objs.push(appearanceButton);
        focusAppearance = (focused) => {
          appearanceButton?.setFocused(focused);
          swatches[index]?.setFocused(!focused);
        };
      }
      refresh();
    },
    update() {
      for (const a of ctx.input.poll()) {
        if (popup) { popup.handle(a); continue; }
        if (busy) continue;
        if (a === 'left' || a === 'right') {
          focusAppearance?.(false);
          moveBy(a === 'left' ? -1 : 1);
        } else if (a === 'up' && appearanceButton?.isEnabled) focusAppearance?.(true);
        else if (a === 'down') focusAppearance?.(false);
        else if (a === 'confirm' && appearanceButton?.isFocused) appearanceButton.activate();
        else if (a === 'confirm') doApply();
        else if (a === 'back') doLeave();
      }
    },
    destroy() {
      popup?.destroy();
      popup = undefined;
      cleanSwatches();
      timer?.remove(false);
      tweens.forEach((t) => t.remove());
      tweens.length = 0;
      fxStream?.stop();
      fxStream = undefined;
      extraFx?.stop();
      extraFx = undefined;
      lanternFx?.stop();
      lanternFx = undefined;
      friendOrbit?.destroy();
      friendOrbit = undefined;
      fx = undefined;
      fxAnchor = undefined;
      extraOrigin = undefined;
      rig?.destroy();
      rig = undefined;
      detail?.destroy();
      detail = null;
      objs.forEach((o) => { if (o.scene) o.destroy(); });
      objs.length = 0;
    },
  };
};

export default stationScreen;
