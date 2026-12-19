/**
 * room: the workshop. The player's model and buddy stand in the middle, station signs ring the room, the challenge board
 * hangs bottom-center. Picking a destination (pad focus + A, keyboard, or a tap) makes the little character walk
 * there, then the station / board screen opens. B goes back to the workshop picker.
 */
import { birthdayWaitMessage, getBirthdayStory, reevaluateBirthday } from '../logic/birthday';
import { earnedBirthdayStories } from '../logic/birthdayRewards';
import { allRoomsUnlocked, availableRoomScenes, hasUnseenBackgrounds, ROOM_EMPTY_TEXT } from '../logic/roomScenes';
import { openBirthdayAnnouncement } from './room/birthdayAnnouncement';
import type Phaser from 'phaser';
import { animateBuddyIdle, bakeBuddyTextures } from '../../../shared/buddies';
import { getProfile } from '../../../shared/profiles';
import { playWorkshopSfx } from '../audio';
import { partImage } from '../art/bake';
import type { BuilderRig } from '../art/faery/builderRig';
import { faeryFriendArt } from '../art/faery/buddyArt';
import { WS_BUDDIES, WS_BUDDIES_ENABLED, WS_ELEMENT_FX, WS_FAERY_HOME, WS_FRIEND, WS_ROOM, WS_ROOM_FX, WS_UI } from '../config';
import type { PaneContext, Screen, ScreenFactory } from '../core/runtime';
import { engine } from '../logic';
import { visibleAspectIds } from '../logic/aspects';
import { Button } from '../ui/Button';
import { Confirm } from '../ui/Confirm';
import { FocusGroup } from '../ui/FocusGroup';
import { addTouchBackButton, cardColor } from '../ui/screenChrome';
import { COLORS, makeText, roundedTexture } from '../ui/style';
import { roomBackdrop } from './room/backdrop';
import { addFaeryRoomPainting } from './room/faeryBackdrop';
import { buddyBar, buddyCelebration, buddyImage, flyBuddy, winBar } from './room/buddyDisplay';
import { friendDepth, perchFor } from './room/buddyFlight';
import { Character } from './room/Character';
import { aspectIconTexture, bubbleTexture, globeTexture, starTexture } from './room/icons';
import { currentProgress } from './room/progress';
import { dist, roomLayout, standOf, type Point } from './room/layout';
import { isBackGuarded } from './backGuard';
import { shell } from '../shell/shell';
import { goToWorld } from '../shell/worldSwap';
import { isStore } from '../platform/target';
import { roomReferenceFit } from './modelFit';
import { buildBuilderModel, builderReferenceBounds, faeryBuilderView } from './builderModel';
import { stationWelcomeLine, stationWelcomeNames } from './stationWelcome';
import { Fx } from '../run/common/fx';
import {
  ELEMENT_FX_DEFAULTS, clampElementFxCount, clampElementFxSize, lanternFloatLocal,
  pixieDustLocal, startElementFx, startLanternLightFx, startPixieDustFx, startRoomElementFx,
  wandSparkleCount, wandTipLocal, type ElementFxTunables, type RoomElementFxHandle,
} from './room/elementFx';
import { WAND_NEUTRAL_FX } from '../art/faery/elementArt';
import { startSongFx, type SongFxHandle } from '../art/faery/songArt';
import { getParticleQuality } from '../shell/particleQuality';
import { Slider } from '../ui/Slider';

const STATION_WELCOME_INPUT_GUARD_MS = 350;
const SONG_FX_DEPTH = 135;
/** How high above the ground anchor the song notes/symbol float, as a fraction of her on-screen height —
 * above her head, clear of the chest-level element glow (ELEMENT_FX anchor uses 0.55 of the same height). */
const SONG_FX_HEIGHT_FRACTION = 0.92;

const roomScreen: ScreenFactory = (): Screen => {
  let ctx: PaneContext;
  let group: FocusGroup;
  let character: Character | undefined;
  let rig: BuilderRig | undefined;
  let celebration: Phaser.GameObjects.Container | undefined;
  let celebrationTimer: Phaser.Time.TimerEvent | undefined;
  let updateBuddyFocus: (() => void) | undefined;
  let buddyTween: Phaser.Tweens.Tween | undefined;
  let busy = false;
  let popup: Confirm | undefined;
  let inputShield: Phaser.GameObjects.Rectangle | undefined;
  let inputShieldTimer: Phaser.Time.TimerEvent | undefined;
  let stationWelcomeSequence = false;
  let cancelWorldRequest: (() => void) | undefined;
  let worldBanner: Phaser.GameObjects.Container | undefined;
  let declineTimer: Phaser.Time.TimerEvent | undefined;
  let requestLeave: () => void = () => {};
  let requestWorld: () => void = () => {};
  let canGoToWorld = false;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  let elementFxHandle: RoomElementFxHandle | undefined;
  let wandFxHandle: { stop(): void } | undefined;
  let pixieDustHandle: { stop(): void } | undefined;
  let lanternFxHandle: { stop(): void } | undefined;
  let songFxHandle: SongFxHandle | undefined;

  const walk = (stand: Point, then: () => void) => {
    if (!character) { then(); return; }
    if (dist(character.position, stand) < 2) { then(); return; }
    character.walkTo(stand, then);
  };

  const walkThen = (stand: Point, then: () => void) => {
    if (busy) return;
    busy = true;
    ctx.audio.sfx('select');
    walk(stand, then);
  };

  const goToPicker = () => {
    if (busy || cancelWorldRequest || (stationWelcomeSequence && celebration)) return;
    busy = true;
    popup = undefined;
    ctx.audio.sfx('back');
    ctx.go('pickWorkshop');
  };

  return {
    create(c, data) {
      ctx = c;
      const ws = ctx.workshop ?? 'race';
      const buddiesOn = WS_BUDDIES_ENABLED[ws];
      canGoToWorld = !isStore && ws !== 'faery';
      const scene = ctx.scene;
      ctx.audio.music(ws === 'race' ? 'raceShop' : 'dinoLab');
      let progress = currentProgress(ctx, ws);
      const cat = engine.catalog(ws);
      if (ws === 'faery' && progress.birthday && !ctx.adminMode) {
        const birthday = reevaluateBirthday(progress.birthday, cat, engine.available(ws, progress));
        if (birthday.assignedStoryId !== progress.birthday.assignedStoryId) {
          progress = { ...progress, birthday };
          const save = ctx.save();
          ctx.commit({ ...save, workshops: { ...save.workshops, faery: progress } });
        }
      }
      const L = roomLayout(ctx.layout, visibleAspectIds(cat, progress), buddiesOn);
      bakeBuddyTextures(scene);

      const bg = roomBackdrop(scene, ws, ctx.layout, L.floorY);
      objs.push(scene.add.image(0, 0, bg.key).setOrigin(0).setDepth(-900));
      if (ws === 'faery') objs.push(addFaeryRoomPainting(scene, L.size, progress.faeryBirthdayBackground));
      const bubble = bubbleTexture(scene);
      for (const t of bg.tanks) {
        // two bubbles per tank (each looping tween costs per-frame work, and the 2P room runs two scenes)
        for (let i = 0; i < 2; i++) {
          const img = scene.add.image(t.x + 20 + ((i * 74) % Math.max(20, t.w - 40)), t.y + t.h - 60, bubble).setDepth(-800).setScale(0.5 + ((i * 2) % 3) * 0.2).setAlpha(0);
          objs.push(img);
          tweens.push(scene.tweens.add({ targets: img, y: t.y + t.h * 0.34, alpha: { from: 0.9, to: 0 }, duration: 1800 + i * 700, delay: i * 1040, repeat: -1 }));
        }
      }

      // model
      rig = buildBuilderModel(ctx, ws, progress.model, progress.faeryBirthdayLooks);
      // The root is grounded at y=0, so clamp by the silhouette's height above that anchor.
      const referenceBounds = builderReferenceBounds(ctx, ws, progress.model);
      const roomFit = roomReferenceFit(referenceBounds, L, ctx.layout, ws, ctx.input.touch);
      const s = roomFit.scale;
      objs.push(scene.add.ellipse(L.model.x, L.model.groundY + 6, Math.min(roomFit.width, rig.width * s * 1.05), 40, 0x000000, 0.22).setDepth(90));
      rig.root.setPosition(L.model.x, L.model.groundY).setScale(s).setDepth(100);
      if (ws === 'faery') {
        // Her element throws its particles around her in the room, not only in the station preview. The wing-
        // arc emitters sit BEHIND the model (depth 99 < the model's 100), matching stations/board — this used
        // to be a single centred stream in FRONT of her at a flat fraction of her height (roughly her neck),
        // which read as the element shooting out of her throat instead of coming from her wings.
        const fxLayer = scene.add.container(0, 0).setDepth(99);
        objs.push(fxLayer);
        const fx = new Fx({ scene, layer: fxLayer });
        const anchor = { x: L.model.x, y: L.model.groundY };
        const tunables: ElementFxTunables = { ...ELEMENT_FX_DEFAULTS };
        elementFxHandle = startRoomElementFx(fx, fxLayer, anchor, progress.model.element, progress.model.wings, s, tunables, faeryBuilderView(scene)) ?? undefined;
        // The wand only sparkled on its own station and the board — the room (the main view) never started
        // one. Same tip-sparkle accent as boardScreen.ts, just with the room's own base count instead of the
        // board's much quieter one (WS_ELEMENT_FX.roomWandCount, not boardCount).
        const tip = wandTipLocal(faeryBuilderView(scene));
        wandFxHandle = startElementFx(fx, fxLayer, { x: anchor.x + tip.x * s, y: anchor.y + tip.y * s }, progress.model.element,
          { count: wandSparkleCount(WS_ELEMENT_FX.roomWandCount), size: WS_ELEMENT_FX.ambientSize }, { fallback: WAND_NEUTRAL_FX }) ?? undefined;
        // Pixie Dust falls from wherever the Extra is held, and the Lantern's light falls from its float
        // point — both in front of her (a separate top-level layer, same reason as the song layer below:
        // Containers paint children in list order, not by `.depth`). The Lantern light used to only run on
        // its own station preview, which read as "not visible at all" to a player who mostly stays in the
        // room — it now shows here too, same as Pixie Dust already did.
        const extraFxLayer = scene.add.container(0, 0).setDepth(101);
        objs.push(extraFxLayer);
        const view = faeryBuilderView(scene);
        const handOffset = pixieDustLocal(view);
        pixieDustHandle = startPixieDustFx(fx, extraFxLayer, { x: anchor.x + handOffset.x * s, y: anchor.y + handOffset.y * s }, progress.model.extra) ?? undefined;
        const floatPoint = lanternFloatLocal(view);
        lanternFxHandle = startLanternLightFx(fx, extraFxLayer, { x: anchor.x + floatPoint.x * s, y: anchor.y + floatPoint.y * s }, progress.model.lantern) ?? undefined;
        // Her equipped Song is otherwise invisible on her (it only shows as an icon on its station sign);
        // notes (and her song's own theme symbol) floating around her in the room give it a presence here too.
        // A separate top-level layer + depth, not nested in fxLayer: Containers paint children in list order
        // and ignore .depth (see elementFx.ts's module doc), so a shared depth only sorts correctly between
        // top-level scene children like this one and fxLayer, not for anything added inside either of them.
        const songFxLayer = scene.add.container(0, 0).setDepth(SONG_FX_DEPTH);
        objs.push(songFxLayer);
        const songAnchor = { x: L.model.x, y: L.model.groundY - rig.height * s * SONG_FX_HEIGHT_FRACTION };
        songFxHandle = startSongFx(scene, fx, songFxLayer, songAnchor, progress.model.song) ?? undefined;
        if (elementFxHandle && ctx.adminMode && getParticleQuality() !== 'off') {
          // Tuning controls, grown-ups only: bottom left, clear of the board and the station ring.
          const retune = (next: Partial<ElementFxTunables>) => {
            Object.assign(tunables, next);
            elementFxHandle?.setTunables(tunables);
          };
          const sliderX = ctx.layout === 'tall' ? L.size.w / 2 : 300;
          objs.push(
            new Slider(scene, {
              x: sliderX, y: L.size.h - 104, w: 360, min: WS_ROOM_FX.sizeMin, max: WS_ROOM_FX.sizeMax,
              value: tunables.size, label: 'Element size', format: (v) => v.toFixed(2),
              onChange: (v) => retune({ size: clampElementFxSize(v) }),
            }).setDepth(140),
            new Slider(scene, {
              x: sliderX, y: L.size.h - 44, w: 360, min: WS_ROOM_FX.countMin, max: WS_ROOM_FX.countMax,
              value: tunables.count, label: 'Element count',
              onChange: (v) => retune({ count: clampElementFxCount(v) }),
            }).setDepth(140),
          );
        }
      }
      rig.play('idle');
      const home = { x: L.buddy.x, y: L.buddy.y - L.buddy.size / 2 };
      const buddyPose = { ...home, angle: 0, scaleX: 1 };
      // Faery Tale has its own companion aspect (friend) instead of the win-based buddy: the equipped creature
      // roams the same way a buddy does, but there's no progress bar, station tile or unlock-on-win for it.
      let buddy: Phaser.GameObjects.Image | undefined;
      if (buddiesOn) {
        buddy = buddyImage(scene, progress.buddies.selected, home.x, home.y, L.buddy.size);
      } else if (ws === 'faery') {
        const friendSpec = faeryFriendArt(progress.model.friend);
        if (friendSpec) {
          buddy = partImage(scene, friendSpec, home.x, home.y);
          buddy.setScale(L.buddy.size / Math.max(buddy.width, buddy.height));
        }
      }
      if (buddy) {
        // A buddy crossing the narrower pane flies behind the model on its way to a station. The win-based
        // buddy (race/dino) keeps the old fixed-per-layout depth unchanged; the Faery Friend instead gets a
        // per-frame depth from `friendDepth` (below `home.y` = nearer the viewer/in front, at or above = behind)
        // so it reads correctly whichever side of her it's currently flying past, in both pane layouts.
        const buddyDepth = ctx.layout === 'tall' ? 99 : 110;
        objs.push(buddy.setDepth(ws === 'faery' ? WS_FRIEND.depth.front : buddyDepth).setName('workshop-buddy'));
        if (buddiesOn) objs.push(buddyBar(scene, L.buddyBar, progress.buddies));
      }
      // Faery earns room backgrounds on the same ten-win cadence buddies use, so it shows the same meter in the
      // same place. Drawn outside the `buddy` branch above: the Friend is an equipped part and may be absent,
      // but the bar reflects wins and must be on the wall either way.
      if (ws === 'faery' && progress.faeryRooms) {
        const rooms = progress.faeryRooms;
        objs.push(winBar(scene, L.roomBar, rooms.progress, !allRoomsUnlocked(rooms), 'faery-room-progress'));
      }
      if (buddy) {
        animateBuddyIdle(scene, buddy, buddyPose);
        // Keep the wing animation, but leave position, heading, turn-skew and (faery only) depth to the path
        // while the buddy moves - animateBuddyIdle's own 'update' listener runs before 'postupdate' and would
        // otherwise overwrite them with its idle bob/scale.
        const activeBuddy = buddy;
        const applyMovingPose = () => {
          if (!buddyTween?.isPlaying()) return;
          activeBuddy.setPosition(buddyPose.x, buddyPose.y).setAngle(buddyPose.angle)
            .setScale(activeBuddy.scaleY * (buddyPose.scaleX ?? 1), activeBuddy.scaleY);
          if (ws === 'faery') activeBuddy.setDepth(friendDepth(buddyPose.y, home.y));
        };
        scene.events.on('postupdate', applyMovingPose);
        activeBuddy.once('destroy', () => scene.events.off('postupdate', applyMovingPose));
      }
      const drift = (at: Point, lean = 0, pointAt?: Point) => {
        if (!buddy) return;
        buddyTween?.remove();
        // `holdFacing` scoped to Faery only (see flyBuddy's doc): the Friend backs up between menu options on
        // the same side instead of flipping and flipping back for a vertical move; the shared race/dino buddy
        // keeps its current per-instant flip behaviour unchanged.
        const holdFacing = ws === 'faery';
        buddyTween = flyBuddy(scene, buddy, buddyPose, at, pointAt ? { pointAt, holdFacing } : { endAngle: lean, endFlipX: lean < 0 ? true : undefined, holdFacing });
      };
      const allTiles = buddiesOn ? [...L.stations, L.buddyStation, L.board] : [...L.stations, L.board];
      const peekAt = (st: { x: number; y: number; w: number; h: number }) => drift(perchFor(st, L.size, L.buddy.size, allTiles), 0, { x: st.x, y: st.y });
      const peekBoard = () => {
        if (ctx.layout === 'tall') drift(WS_ROOM.tallRoom.boardBuddy, 0, L.board);
        else peekAt(L.board);
      };

      // stations
      const signs: Button[] = [];
      L.stations.forEach((st, i) => {
        const def = cat.aspects.find((a) => a.id === st.aspect)!;
        const b = new Button(scene, { x: st.x, y: st.y, w: st.w, h: st.h, color: cardColor(i), onClick: () => {
          if (busy || cancelWorldRequest || (stationWelcomeSequence && celebration)) return;
          peekAt(st);
          walkThen(st.stand, () => ctx.go('station', { aspect: st.aspect }));
        } }).setDepth(130);
        const tall = ctx.layout === 'tall';
        const icon = scene.add.image(0, tall ? -28 : -36, aspectIconTexture(scene, ws, st.aspect)).setScale(tall ? 0.72 : 0.85);
        const label = makeText(scene, 0, tall ? 39 : 52, def.label, { size: tall ? 40 : 44, color: COLORS.ink });
        b.add([icon, label]);
        signs.push(b);
      });
      // Buddy station tile: no tile, and the buddy station screen is unreachable, where buddies are off.
      const buddies = buddiesOn ? new Button(scene, { ...L.buddyStation, color: cardColor(signs.length), onClick: () => {
        if (busy || cancelWorldRequest || (stationWelcomeSequence && celebration)) return;
        peekAt(L.buddyStation);
        walkThen(L.buddyStation.stand, () => ctx.go('buddyStation'));
      } }).setDepth(130) : undefined;
      buddies?.add([
        buddyImage(scene, 'dino', 0, -24, 58),
        makeText(scene, 0, 34, 'Buddies', { size: 44, color: COLORS.ink }),
      ]);

      // challenge board
      const board = new Button(scene, {
        x: L.board.x, y: L.board.y, w: L.board.w, h: L.board.h, color: COLORS.yellow,
        label: 'Test', fontSize: 64,
        onClick: () => {
          if (busy || cancelWorldRequest || (stationWelcomeSequence && celebration)) return;
          busy = true;
          ctx.audio.sfx('boing', { volume: 0.55, rate: 1.3 });
          if (buddy) {
            buddyTween?.remove();
            buddyTween = scene.tweens.add({
              targets: buddyPose, y: buddyPose.y - L.buddy.size * 0.55, angle: -12,
              duration: WS_BUDDIES.hopMs, ease: 'Quad.easeOut', yoyo: true,
              onComplete: () => {
                playWorkshopSfx(ctx.audio, 'land', { volume: 0.45, rate: 1.2 });
                walk(L.board.stand, () => ctx.go('board'));
              },
            });
          } else {
            walk(L.board.stand, () => ctx.go('board'));
          }
        },
      }).setDepth(130);
      const starL = scene.add.image(-L.board.w / 2 + 52, 0, starTexture(scene, 64)).setAngle(-12);
      const starR = scene.add.image(L.board.w / 2 - 52, 0, starTexture(scene, 64)).setAngle(12);
      board.add([starL, starR]);
      objs.push(...signs, ...(buddies ? [buddies] : []), board);

      // character
      if (ws !== 'faery') {
        const player = ctx.index === 0 ? COLORS.p1 : COLORS.p2;
        character = new Character(scene, player, standOf(L, data.from), () => ctx.audio.sfx('step', { volume: 0.5 }), ctx.layout === 'tall');
        objs.push(character.root);
      }

      group = new FocusGroup({ audio: ctx.audio, touch: ctx.input.touch });
      const clearWorldBanner = () => {
        declineTimer?.remove(false);
        declineTimer = undefined;
        worldBanner?.destroy();
        worldBanner = undefined;
      };
      const showWorldBanner = (text: string) => {
        clearWorldBanner();
        const panel = scene.add.image(0, 0, roundedTexture(scene, 270, 86, COLORS.paper));
        worldBanner = scene.add.container(L.model.x, ctx.layout === 'tall' ? 160 : 260, [
          panel, makeText(scene, 0, 0, text, { size: 48 }),
        ]).setDepth(710);
      };
      const showDecline = () => {
        showWorldBanner('Not now');
        declineTimer = scene.time.delayedCall(WS_UI.worldButton.declineMs, clearWorldBanner);
      };
      requestWorld = () => {
        if (stationWelcomeSequence && celebration) return;
        if (busy || popup || cancelWorldRequest) return;
        const solo = shell.count === 1;
        const target = shell.panes[solo ? ctx.index : 1 - ctx.index];
        const name = getProfile(ctx.profileId)?.name ?? `Player ${ctx.index + 1}`;
        const text = solo ? 'Go to the World?' : `${name} wants to go to the World. OK?`;
        cancelWorldRequest = target?.askToGoToWorld(text, (yes) => {
          cancelWorldRequest = undefined;
          clearWorldBanner();
          if (yes) goToWorld();
          else if (!solo) showDecline();
        });
        if (cancelWorldRequest) {
          ctx.audio.sfx('select');
          if (!solo) showWorldBanner('Waiting…');
        } else if (!solo) showDecline();
      };
      if (canGoToWorld) {
        const globe = L.worldButton;
        const image = scene.add.image(globe.x, globe.y, globeTexture(scene)).setDisplaySize(WS_UI.worldButton.diameter, WS_UI.worldButton.diameter).setDepth(140);
        const zone = scene.add.zone(globe.x, globe.y, globe.w, globe.h).setName('world-globe').setDepth(140).setInteractive({ useHandCursor: true });
        zone.on('pointerdown', requestWorld);
        objs.push(image, zone);
      }
      const birthdayButtons: Button[] = [];
      if (ws === 'faery') {
        const tall = ctx.layout === 'tall';
        const add = (name: string, label: string, color: number, x: number, y: number,
          target: 'birthday' | 'birthdayRewards' | (() => void)): Button => {
          const button = new Button(scene, { x, y, w: tall ? 315 : 370, h: 105, label, fontSize: 45, color,
            onClick: () => {
              if (busy || popup || inputShield) return;
              ctx.audio.sfx('select');
              if (typeof target === 'function') target(); else ctx.go(target);
            },
          }).setDepth(130).setName(name);
          birthdayButtons.push(button);
          objs.push(button);
          return button;
        };
        const story = progress.birthday?.assignedStoryId;
        if (story && getBirthdayStory(story)) {
          add('birthday-test', 'Birthday', 0xf4b8e8, tall ? 480 : 1475, tall ? 170 : 980, 'birthday');
        } else if (progress.birthday) {
          // The button stays put with nothing to play, and says why. Without it the feature simply vanishes
          // between birthdays and a child has no way to tell "not yet" from "broken". Dimmed so it does not
          // read as the same invitation as a real birthday waiting to be played.
          const waiting = progress.birthday;
          add('birthday-waiting', 'Birthday', 0xd9c6d6, tall ? 480 : 1475, tall ? 170 : 980, () => {
            popup = new Confirm(scene, {
              cx: ctx.size.w / 2, cy: ctx.size.h / 2, w: Math.min(ctx.size.w - 80, 900),
              text: birthdayWaitMessage(waiting, ctx.reading()), yes: 'OK', single: true,
              audio: ctx.audio, touch: ctx.input.touch, depth: 800,
              onYes: () => { popup = undefined; },
            });
          });
        }
        // Home is always reachable. A child who has earned a background needs to find it without being told,
        // and one who has not needs to learn the button exists and what fills it.
        const earnedBackgrounds = earnedBirthdayStories(progress.birthday).length;
        const earnedRooms = availableRoomScenes(progress.faeryRooms).length - 1;
        const wideAdmin = ctx.adminMode && !tall;
        const homeX = tall ? 480 : wideAdmin ? L.size.w / 2 : 445;
        const homeY = tall ? 300 : wideAdmin ? 226 : 980;
        const home = earnedBackgrounds + earnedRooms > 0
          ? add('birthday-backgrounds', 'Home', 0xc5e1ff, homeX, homeY, 'birthdayRewards')
          : add('birthday-backgrounds', 'Home', 0xc5e1ff, homeX, homeY, () => {
            popup = new Confirm(scene, {
              cx: ctx.size.w / 2, cy: ctx.size.h / 2, w: Math.min(ctx.size.w - 80, 900),
              text: ROOM_EMPTY_TEXT[ctx.reading()], yes: 'OK', single: true,
              audio: ctx.audio, touch: ctx.input.touch, depth: 800,
              onYes: () => { popup = undefined; },
            });
          });
        // Something new is waiting behind the button: pulse until the picker has actually been opened.
        if (hasUnseenBackgrounds(progress.faeryRooms, earnedBackgrounds)) {
          tweens.push(scene.tweens.add({
            targets: home, scaleX: WS_FAERY_HOME.pulseScale, scaleY: WS_FAERY_HOME.pulseScale,
            duration: WS_FAERY_HOME.pulseMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
          }));
        }
      }
      group.set([...signs, ...(buddies ? [buddies] : []), ...birthdayButtons, board]);
      const from = data.from;
      const fi = L.stations.findIndex((st) => st.aspect === from);
      group.focus(from === 'buddies' && buddies ? buddies : fi >= 0 ? signs[fi] : board);
      const stops = buddiesOn ? [...L.stations, L.buddyStation] : [...L.stations];
      const stationButtons = buddies ? [...signs, buddies] : [...signs];
      let lastFocus: Button | undefined;
      updateBuddyFocus = () => {
        const focused = group.focused;
        if (focused === lastFocus) return;
        lastFocus = focused;
        if (focused === board) { peekBoard(); return; }
        const st = focused && stops[stationButtons.indexOf(focused)];
        if (!st) { drift(home); return; }
        peekAt(st);
      };
      if (data.partChanged) {
        lastFocus = group.focused;
        drift({ x: L.model.x + rig.width * s / 2 + L.buddy.size * 0.25, y: home.y - L.buddy.size * 0.25 }, -24);
      } else {
        updateBuddyFocus();
      }

      const celebrateNext = () => {
        const kind = ctx.takeBuddyUnlock(ws);
        if (!kind) {
          const pane = shell.panes[ctx.index];
          const welcome = pane?.peekStationWelcome(ws);
          if (!welcome) return;
          const names = stationWelcomeNames(engine.catalog(ws), welcome.aspect, welcome.freePart);
          inputShield?.destroy();
          inputShieldTimer?.remove(false);
          inputShield = scene.add.rectangle(ctx.size.w / 2, ctx.size.h / 2, ctx.size.w, ctx.size.h, 0x000000, 0)
            .setDepth(810).setInteractive();
          inputShieldTimer = scene.time.delayedCall(STATION_WELCOME_INPUT_GUARD_MS, () => {
            inputShield?.destroy();
            inputShield = undefined;
            inputShieldTimer = undefined;
          });
          popup = new Confirm(scene, {
            cx: ctx.size.w / 2, cy: ctx.size.h / 2, w: Math.min(ctx.size.w - 80, 900),
            text: stationWelcomeLine(ctx.reading(), names.aspect, names.part), yes: 'OK', single: true,
            audio: ctx.audio, touch: ctx.input.touch, depth: 800,
            onYes: () => {
              popup = undefined;
              pane?.takeStationWelcome(ws);
              celebrateNext();
            },
          });
          return;
        }
        celebration = buddyCelebration(scene, L.model.x, 430, kind);
        ctx.audio.sting('unlock');
        celebrationTimer = scene.time.delayedCall(WS_BUDDIES.celebrationMs, () => {
          celebration?.destroy();
          celebration = undefined;
          celebrationTimer = undefined;
          celebrateNext();
        });
      };
      stationWelcomeSequence = !!shell.panes[ctx.index]?.peekStationWelcome(ws);
      popup = openBirthdayAnnouncement(ctx, () => {
        popup = undefined;
        celebrateNext();
      });
      if (popup) {
        rig.play('happy');
        inputShield = scene.add.rectangle(L.size.w / 2, L.size.h / 2, L.size.w, L.size.h, 0x000000, 0)
          .setDepth(810).setInteractive();
        inputShieldTimer = scene.time.delayedCall(STATION_WELCOME_INPUT_GUARD_MS, () => {
          inputShield?.destroy();
          inputShield = undefined;
          inputShieldTimer = undefined;
        });
      } else {
        celebrateNext();
      }

      const leave = () => {
        if (popup || (stationWelcomeSequence && celebration)) return;
        popup = new Confirm(scene, {
          cx: ctx.size.w / 2, cy: ctx.size.h / 2, w: Math.min(ctx.size.w - 80, 900),
          text: 'Leave the workshop?', yes: 'Yes', no: 'No', defaultYes: false,
          audio: ctx.audio, touch: ctx.input.touch, depth: 500,
          onYes: goToPicker,
          onNo: () => { popup = undefined; },
        });
      };
      requestLeave = leave;
      if (ctx.input.touch) {
        objs.push(addTouchBackButton(scene, goToPicker, WS_UI.roomBack).setDepth(140));
      }
    },
    update(dt) {
      character?.update(dt);
      const actions = ctx.input.poll();
      if (busy || cancelWorldRequest) return;
      if (stationWelcomeSequence && celebration) return;
      if (inputShield) return;
      if (popup) {
        const currentPopup = popup;
        for (const action of actions) currentPopup.handle(action);
        return;
      }
      for (const a of actions) {
        if (canGoToWorld && a === 'topFace') {
          requestWorld();
          return;
        }
        if (a === 'back') {
          if (isBackGuarded(ctx, ctx.scene.time.now)) continue;
          requestLeave();
          return;
        }
        if (a === 'confirm') {
          const target = group.focused;
          if (target?.isEnabled) {
            target.pulse();
            target.activate();
          }
          return;
        }
        group.handle(a);
      }
      if (!busy) updateBuddyFocus?.();
    },
    destroy() {
      elementFxHandle?.stop();
      elementFxHandle = undefined;
      wandFxHandle?.stop();
      wandFxHandle = undefined;
      pixieDustHandle?.stop();
      pixieDustHandle = undefined;
      lanternFxHandle?.stop();
      lanternFxHandle = undefined;
      songFxHandle?.stop();
      songFxHandle = undefined;
      cancelWorldRequest?.();
      cancelWorldRequest = undefined;
      declineTimer?.remove(false);
      worldBanner?.destroy();
      group?.destroy();
      popup?.destroy();
      popup = undefined;
      inputShieldTimer?.remove(false);
      inputShield?.destroy();
      inputShield = undefined;
      requestLeave = () => {};
      celebrationTimer?.remove(false);
      celebration?.destroy();
      buddyTween?.remove();
      updateBuddyFocus = undefined;
      tweens.forEach((t) => t.remove());
      tweens.length = 0;
      rig?.destroy();
      rig = undefined;
      character = undefined;
      objs.forEach((o) => { if (o.scene) o.destroy(); });
      objs.length = 0;
    },
  };
};

export default roomScreen;
