import Phaser from 'phaser';
import type { DeviceAction, DeviceInput } from '../../shared/input/deviceInput';
import { getProfile, resolveActiveProfileId, type PlayerProfile } from '../../shared/profiles';
import { safeAreaInsets } from '../../shared/safeArea';
import { readShared, writeShared } from '../../shared/storage';
import { isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { jbqToday, localDateString } from '../../src/challenge/jbqScope';
import { GARDEN } from '../../src/config/gardenConfig';
import { Rng } from '../../src/core/rng';
import bundledGardenLayout from './default-layout-cclcmqrw-2.json';
import { LEGACY_JBQ_GARDEN_TOPICS, LEGACY_JBQ_GARDEN_TOPIC_RANGES } from '../../src/data/jbqGardenTopics';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { DECORATIONS } from './art';
import { stepGardenMaturity, stepPlantMaturityWithNative, type MaturityDirection } from './devMaturity';
import { GardenMusic } from './GardenMusic';
import { GardenHudScene, type GardenChoice, type GardenPanel } from './GardenHudScene';
import { gardenHelpPanel } from './GardenHelpPanel';
import { gardenEdition, gardenEditionQuestions, gardenEditionRegions, gardenStudyIds } from './editions';
import { gardenDockWidth } from './gardenDockLayout';
import { gardenStatistics } from './gardenStatistics';
import { GARDEN_MAP_ART, gardenMapArtKey, gardenMapArtUrl } from './mapAssets';
import { themeForRegion } from './palette';
import { readGardenPlayMode, writeGardenPlayMode, type GardenPlayMode } from './playMode';
import { gardenAtlasKey, gardenAtlasUrl, plantArtAxis, plantVariantForQuestion, resolvePlantArtKey } from './plantAssets';
import { GARDEN_PLANT_SPECIES, gardenSpeciesName } from './plantAssets';
import { goToHub } from '../../shared/hub';
import { GARDEN_FEATURES } from './featureMetadata';
import { PhaserGardenMap } from './phaserMap';
import { gardenQuiz, type GardenQuestion } from './questions';
import { nextCyclingQuestion, regionalQuestionOrder, type QuestionCycling } from './questionCycling';
import { ghostTap } from './ghosting';
import { DEBUG_CONTROLS, setGhostAlpha, setDebugControlValue } from './debugControls';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden, effectivePlantFor,
  matureSeedProgress, setAllowance, unlockCompletedRegions, type DaySummary, type GardenAction, type GardenState, type PlantKind,
} from './rules';
import { GARDEN_PLAYERS_KEY, prepareGardenImport, readGarden, readGardenEditTime, readGardenLayout, writeGarden } from './storage';
import { gardenWorldFromLayout, nativeGardenPlant,
  type GardenTile, type GardenWorld, type Hex, type PlannerLayout } from './world';

const POINTS = [10, 20, 30] as const;
const CATEGORIES = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' };
const STATE = { wild: 'Wild', seedling: 'Seedling', young: 'Young', wilting: 'Wilting', mature: 'Mature' };
// Legacy saves stored an index into the original Garden bloom palette.
const LEGACY_COLORS = [0xdb6977, 0xebae53, 0xb78bd7, 0xf7df8d, 0xed9572, 0xe9b0cb, 0xc3d96a, 0xa1cbd4];
const STUDY_WINDOWS = { week: 'Week', month: 'Month', all: 'All', none: 'None' } as const;
const CYCLING_LABELS: Record<QuestionCycling,string> = {sequential:'Sequential Cycling',regional:'Regional Cycling'};
type FocusMode = keyof typeof STUDY_WINDOWS;
type WateringGuide = 'wilted' | 'focus';
type QuestionAction = GardenAction | 'redo';
type PlayData = { profile: PlayerProfile; islandCreated?: boolean; firstIsland?: boolean };
const LEGACY_REWARDS = new Map(Object.keys(LEGACY_JBQ_GARDEN_TOPICS).map((id,i)=>[`legacy:${id}`,DECORATIONS[i % DECORATIONS.length]]));
const AUDIO_LABELS = { music:'Music', effects:'Sound effects' } as const;
type AudioChannel = keyof typeof AUDIO_LABELS;
const SOUNDS = { open: 'sfx/select', plant: 'sfx/rustle', water: 'sfx/splash', correct: 'sfx/sparkle', day: 'sting/unlock' } as const;
const key = ({q,r}: Hex) => `${q},${r}`;
const today = () => localDateString(new Date());
const choice = (id:string,label:string,action:()=>void,tone?:GardenChoice['tone']):GardenChoice => ({id,label,action,tone});

export class GardenPlayScene extends Phaser.Scene {
  private profile!: PlayerProfile;
  edition = gardenEdition(undefined);
  questions: readonly GardenQuestion[] = [];
  private byId = new Map<number, GardenQuestion>();
  private regions: Record<string, string> = {};
  private topics = new Map<string, string>();
  private topic(id: string) { return this.regions[id] ?? id; }
  private state!: GardenState;
  private world!: GardenWorld;
  private tiles = new Map<string,GardenTile>();
  private questionTiles = new Map<number,GardenTile>();
  private book: GardenQuestion[] = [];
  private regionalBook: GardenQuestion[] = [];
  private cycling: QuestionCycling = 'sequential';
  private readonly regionalFocusVisited = new Set<number>();
  private studyIds = new Set<number>();
  private reviewedIds = new Set<number>();
  private studyDate = '';
  private focusMode: FocusMode = 'week';
  private focusPoints: readonly (typeof POINTS)[number][] = POINTS;
  private explainedFocus = false;
  private wiltedActive = false;
  private focusActive = false;
  private guideCursors: Partial<Record<WateringGuide,number>> = {};
  private bucketCompleted?: {id:number;day:number};
  private guideTarget?: {guide:WateringGuide; id:number};
  private wateringRetry?: number;
  private pulseWater = false;
  private map!: PhaserGardenMap;
  private hud?: GardenHudScene;
  private selected = '';
  private editTime?: number;
  private entering?: DaySummary;
  private leaving = false;
  private migratedLayout = false;
  private dockOpen = false;
  private islandCreated = false;
  private firstIsland = false;
  private audioLevels: Record<AudioChannel,number> = {music:100,effects:100};
  private music!: GardenMusic;
  private playMode: GardenPlayMode = 'quiz';

  constructor(private readonly devices: DeviceInput) { super('GardenPlay'); }

  init({profile,islandCreated=false,firstIsland=false}: PlayData) {
    this.profile=profile;
    this.islandCreated=islandCreated;
    this.firstIsland=firstIsland;
    this.playMode=readGardenPlayMode(profile.id,today()) ?? 'quiz';
    const saved=readGarden(profile.id);
    const existing=saved?.edition==='phaser' ? saved : undefined;
    const seed=existing?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
    this.edition=gardenEdition(existing?.questionSet);
    this.questions=gardenEditionQuestions(this.edition);
    this.byId=new Map(this.questions.map(question=>[question.id,question]));
    this.regions=gardenEditionRegions(this.edition);
    this.topics=new Map(Object.keys(this.regions).map((id,i)=>[id,DECORATIONS[i % DECORATIONS.length]]));
    this.state=existing ?? {...createGarden(seed,today(),this.edition.pointLevels,this.questions,this.edition.id==='jbq'?undefined:this.edition.id),edition:'phaser'};
    this.studyDate=jbqToday();
    const worldInput={seed,questions:this.questions,schedule:JBQ_SCHEDULE,edition:this.edition,date:new Date(`${this.studyDate}T12:00:00`)};
    const layout=existing ? readGardenLayout(profile.id) : undefined;
    // The JSON import widens `format` to string; gardenWorldFromLayout revalidates the
    // layout anyway, and import.test.ts asserts the bundled map stays valid.
    this.world=gardenWorldFromLayout(layout ?? bundledGardenLayout as unknown as PlannerLayout,worldInput);
  }

  preload() {
    for (const [id,file] of Object.entries(SOUNDS)) this.load.audio(`garden-${id}`,`audio/workshop/${file}.ogg`);
    for (const name of GARDEN_MAP_ART) {
      const key=gardenMapArtKey(name);
      if (!this.textures.exists(key)) this.load.image(key,gardenMapArtUrl(name));
    }
    const themes=new Set(this.world.tiles.filter(tile=>tile.region).map(tile=>tile.theme ?? themeForRegion(tile.region)));
    if (!themes.size) themes.add('meadow');
    for (const theme of themes) {
      const key=gardenAtlasKey(theme);
      if (!this.textures.exists(key)) this.load.atlas(key,gardenAtlasUrl(theme,'png'),gardenAtlasUrl(theme,'json'));
    }
  }

  create({profile}: {profile: PlayerProfile}) {
    setGhostAlpha(readShared(`jbqGarden.debug.ghostAlpha.${profile.id}`,GARDEN.regionGhosting.alpha));
    setDebugControlValue('outlineVibrancy',readShared(`jbqGarden.debug.outlineVibrancy.${profile.id}`,GARDEN.regionGhosting.outlineVibrancy));
    this.leaving=false;
    this.hud=undefined;
    this.dockOpen=false;
    this.explainedFocus=false;
    this.reviewedIds.clear();
    this.wiltedActive=false;
    this.focusActive=false;
    this.guideCursors={};
    this.bucketCompleted=undefined;
    this.guideTarget=undefined;
    this.wateringRetry=undefined;
    this.pulseWater=false;
    const saved=readGarden(profile.id);
    const existing=saved?.edition==='phaser' ? saved : undefined;
    this.editTime=readGardenEditTime(profile.id);
    const seed=this.state.seed;
    for (const plant of Object.values(this.state.plants)) {
      if (plant.state!=='wild') plant.kind.color=LEGACY_COLORS[plant.kind.color] ?? plant.kind.color;
    }
    for (const seed of this.state.seeds) seed.kind.color=LEGACY_COLORS[seed.kind.color] ?? seed.kind.color;
    this.tiles=new Map(this.world.tiles.map(tile=>[key(tile),tile]));
    this.questionTiles=new Map(this.world.tiles.flatMap(tile=>tile.question?[[tile.question.id,tile] as const]:[]));
    this.book=this.questions.filter(q=>this.questionTiles.has(q.id));
    this.regionalBook=regionalQuestionOrder(this.book);
    this.cycling=readShared<string>(`jbqGarden.cycling.${profile.id}`,'sequential')==='regional'?'regional':'sequential';
    const legacyFocus=readShared(`jbqGarden.highlightWeek.${profile.id}`,false) ? 'week'
      : readShared(`jbqGarden.highlightMonth.${profile.id}`,false) ? 'month' : 'off';
    const focus=readShared<unknown>(`jbqGarden.focus.${profile.id}`,undefined);
    const scope=focus==='week' || focus==='month' || focus==='all' || focus==='none' || focus==='off'?focus:legacyFocus;
    this.focusMode=scope==='off'?(focus==='off'?'none':'week'):scope;
    const savedFocusPoints=readShared<unknown>(`jbqGarden.focusPoints.${profile.id}`,POINTS);
    this.focusPoints=scope==='off'?[]:Array.isArray(savedFocusPoints)?POINTS.filter(points=>savedFocusPoints.includes(points)):POINTS;
    this.refreshStudyIds();
    this.migratedLayout=!!existing && existing.worldLayout!=='regional';
    if (this.migratedLayout) this.migrateLayout();
    this.state.worldLayout='regional';
    if (!existing || !this.tiles.has(this.state.position)) this.state.position=key(this.world.origin);
    this.selected=this.state.position;
    this.entering=catchUpGarden(this.state,today(),this.questions);
    this.map=new PhaserGardenMap(this,this.world,{
      seed,start:this.state.position,
      plant:tile=>this.appearance(tile),
      decoration:tile=>this.plazaDecoration(tile),
      isCurrent:tile=>!!tile.question && this.hasPendingReview(tile.question.id),
      onSelect:id=>this.tapTile(id),
      onDismiss:()=>{ if (this.map.ghostedRegion()) this.closeZone(); },
      onEdge:()=>{},
      blocked:()=>!!this.hud?.modal || !!this.hud?.sliderDragging || isAdminPanelOpen(),
    });
    const previousLevel=readShared('jbqGarden.soundOn',true)?100:0;
    for (const channel of ['music','effects'] as const) {
      const level=readShared(`jbqGarden.audio.${channel}`,previousLevel);
      this.audioLevels[channel]=Number.isFinite(level)?Phaser.Math.Clamp(Math.round(level),0,100):previousLevel;
    }
    this.music=new GardenMusic(this,this.audioLevels.music);
    this.scene.launch('GardenHud',{play:this});
    const resize=()=>this.setDockOpen(this.dockOpen);
    resize();
    this.scale.on(Phaser.Scale.Events.RESIZE,resize);
    const remote=(id:string)=>{if(id===this.profile.id)this.refreshProfile();};
    const stopProfile=familySync.subscribeProfiles(remote);
    const storage=(event:StorageEvent)=>{if(event.key===GARDEN_PLAYERS_KEY)this.refreshProfile();};
    const onFocus=()=>this.checkDate();
    window.addEventListener('storage',storage);
    window.addEventListener('focus',onFocus);
    this.time.addEvent({delay:30_000,loop:true,callback:()=>{if(!document.hidden)this.checkDate();}});
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      this.music.destroy();
      this.scale.off(Phaser.Scale.Events.RESIZE,resize);
      stopProfile();
      window.removeEventListener('storage',storage);
      window.removeEventListener('focus',onFocus);
      this.scene.stop('GardenHud');
      this.map.destroy();
    });
  }

  private migrateLayout() {
    const oldUnlocks=new Set(this.state.unlocked);
    this.state.unlocked=[...oldUnlocks].map(region=>`legacy:${region}`).filter(region=>LEGACY_REWARDS.has(region));
    unlockCompletedRegions(this.state,this.questions);
    for (const region of Object.keys(this.regions)) {
      const enabled=this.questions.filter(q=>q.region===region && this.state.enabled.includes(q.points));
      if (this.state.unlocked.includes(region) || !enabled.length) continue;
      if (enabled.every(q=>{
        const previous=LEGACY_JBQ_GARDEN_TOPIC_RANGES.find(([start,end])=>q.id>=start && q.id<=end)?.[2];
        return previous && oldUnlocks.has(previous) && this.state.plants[q.id].state!=='wild';
      })) this.state.unlocked.push(region);
    }
    const decorations=Object.values(this.state.decorations);
    const plazas=this.world.tiles.filter(tile=>tile.kind==='decoration' && this.plaza(tile));
    this.state.decorations=Object.fromEntries(plazas.slice(0,decorations.length).map((tile,i)=>[key(tile),decorations[i]]));
    this.state.position=key(this.world.origin);
    this.state.paths=[];
    delete this.state.closedPaths;
  }

  readyHud(hud:GardenHudScene) {
    this.hud=hud;
    this.render();
    if (this.migratedLayout || this.entering?.advanced) this.save();
    if (this.firstIsland) this.help(true);
    else if (this.islandCreated) this.showPlayMode();
    else if (this.entering) this.showDay(this.entering,()=>this.promptForToday());
    this.entering=undefined;
  }

  update() {
    for (const event of this.devices.poll()) if (event.type==='action') {
      // Space is the first keyboard layout's only confirm key.
      this.handle(event.action,event.device.kind==='kb' && event.device.layout===1);
    }
  }

  snapshot() {
    const plants=this.plants();
    return { day:this.state.day+1, planted:plants.filter(p=>p.state!=='wild').length,
      mature:plants.filter(p=>p.state==='mature').length, wilting:plants.filter(p=>p.state==='wilting').length,
      profile:this.profile.name, position:this.state.position, selected:this.selected, enabled:[...this.state.enabled],
      mode:this.playMode,
      questionId:this.tiles.get(this.selected)?.question?.id, selectedState:this.state.plants[this.tiles.get(this.selected)?.question?.id ?? 0]?.state,
      seeds:this.state.seeds.map(packet=>({...packet,kind:{...packet.kind}})),
      hud:this.hud?.snapshot() };
  }

  zoneActive() { return !!this.map?.ghostedRegion(); }

  /** HUD hook: reserve a right-hand dock area while a plant panel is open. */
  setDockOpen(open:boolean) {
    this.dockOpen=open;
    if (!this.map) return;
    const width=this.scale.width, height=this.scale.height;
    const dock=gardenDockWidth(width,open,safeAreaInsets().right,height);
    this.map.setViewport(0,0,Math.max(1,width-dock),height);
  }

  private handle(action: DeviceAction,spaceLayout:boolean) {
    if (!this.hud || this.leaving || isAdminPanelOpen()) return;
    if (spaceLayout && action==='confirm' && !this.hud.modal) { this.useWateringCan();return; }
    if (this.hud.handleNavigation(action)) return;
    if (this.hud.modal || this.hud.tending && !this.hud.zonePanelOpen && action !== 'menu') {
      this.hud.handle(action);
      return;
    }
    switch (action) {
      case 'menu': this.hud.openWorldMenu(); break;
      case 'back':
        if (this.hud.zonePanelOpen) this.closeZone();
        else if (this.map.ghostedRegion()) this.closeZone();
        else this.hud.openWorldMenu();
        break;
      case 'confirm': this.tapTile(this.map.aimed()); break;
      case 'leftFace': case 'topFace': break;
      default: this.map.aim(action);
    }
  }

  private chooseScene(profile?:PlayerProfile) {
    if (this.leaving) return;
    this.leaving=true;
    this.scene.stop('GardenHud');
    if (profile && readGarden(profile.id)?.edition==='phaser') this.scene.restart({profile});
    else if (profile) this.scene.start('GardenSetup',{profile,mode:'first'});
    else this.scene.start('GardenProfiles');
  }

  /** Return to the shared game launcher from the garden world menu. */
  exitGame() {
    if (this.leaving) return;
    this.leaving=true;
    goToHub();
  }

  private refreshProfile() {
    if (this.leaving) return true;
    const id=resolveActiveProfileId(this.profile.id);
    const profile=getProfile(id);
    if (!profile) {this.chooseScene();return true;}
    if (id!==this.profile.id || readGardenEditTime(profile.id)!==this.editTime) {
      this.chooseScene(profile);
      return true;
    }
    if (profile.name!==this.profile.name) {this.profile=profile;this.render(false);}
    return false;
  }

  private save() {
    if (this.refreshProfile()) return;
    if (writeGarden(this.profile.id,this.state)) this.editTime=readGardenEditTime(this.profile.id);
    else this.notice('Garden progress could not be saved on this device.');
  }

  private sfx(id:keyof typeof SOUNDS,volume=.25) {
    const level=this.audioLevels.effects;
    if (level>0 && this.cache.audio.exists(`garden-${id}`)) {
      this.sound.play(`garden-${id}`,{volume:volume*level/100});
    }
  }
  private notice(text:string,duration?:number) { this.hud?.notice(text,duration); }
  private show(panel:GardenPanel,keep=false) { this.hud?.show(panel,keep); }
  private close() { this.hud?.close(); }
  private isStudy(question:GardenQuestion) { return this.playMode==='study' || question.type==='quote'; }
  private eligibility(question:GardenQuestion) { return actionEligibility(this.state,question,this.isStudy(question)); }
  private plants() {
    return this.questions.filter(q=>this.state.enabled.includes(q.points)).map(q=>this.state.plants[q.id]).filter(Boolean);
  }
  private wiltedQuestions() {
    return this.book.filter(q=>this.state.enabled.includes(q.points) && this.state.plants[q.id]?.state==='wilting');
  }

  selectQuestion(id:number) {
    this.bucketCompleted=undefined;
    this.guideTarget=undefined;
    this.wateringRetry=undefined;
    this.showQuestion(id);
  }

  private showQuestion(id:number) {
    const tile=this.questionTiles.get(id);
    if (!tile || !this.hud || this.hud.modal || this.leaving || isAdminPanelOpen()) return;
    this.map.ghost(tile.region);
    this.selectTile(key(tile));
    this.map.focusQuestion(key(tile));
  }

  toggleWilted() {
    if (this.hud?.modal || this.leaving || isAdminPanelOpen()) return;
    if (!this.wiltedQuestions().length) {
      const back=this.returnToWorld();
      this.show({id:'watering-empty',title:'No plants need watering',
        body:'There are no wilted plants in your garden right now.',onBack:back,
        choices:[choice('continue','Back to the garden',back)]});
      return;
    }
    this.wiltedActive=!this.wiltedActive;
    this.guideTarget=undefined;
    this.render(false);
  }

  toggleFocus() {
    if (this.hud?.modal || this.leaving || isAdminPanelOpen()) return;
    const mode=this.focusMode;
    if (!this.studyIds.size) {
      const back=this.returnToWorld();
      this.show({id:'focus-empty',title:'No focus questions',
        body:this.edition.basics?'Choose a Focus Range in Questions & Study.':'Check Focus Range and turn on Focus for an enabled point level in Questions & Study.',
        onBack:back,choices:[choice('continue','Back to the garden',back)]});
      return;
    }
    this.focusActive=!this.focusActive;
    if (this.guideTarget?.guide==='focus') this.guideTarget=undefined;
    this.render(false);
    if (!this.focusActive || this.explainedFocus) return;
    this.explainedFocus=true;
    const back=this.returnToWorld();
    const title=mode==='week'?'Weekly Focus':mode==='month'?'Monthly Focus':'All Questions Focus';
    this.show({id:'focus-intro',title,
      body:'Use the watering can to find and answer questions in Study Focus.',
      onBack:back,
      choices:[choice('continue','Start studying',back,'accent')]});
  }

  useWateringCan() {
    if (!this.hud || this.hud.modal || this.leaving || isAdminPanelOpen()) return;
    if (this.pulseWater) {
      this.pulseWater=false;
      this.render(false);
    }
    const tile=this.tiles.get(this.selected);
    const selected=tile?.question && this.byId.get(tile.question.id);
    if (tile && selected && selected.id===this.wateringRetry && this.eligibility(selected).actions.includes('water')) {
      this.ask(tile,selected,'water');
      return;
    }
    const wilted=this.wiltedActive?this.wiltedQuestions().filter(q=>this.eligibility(q).actions.includes('water')):[];
    if (wilted.length) {
      this.advanceGuide('wilted',wilted);
    } else if (this.focusActive) {
      const questions=this.book.filter(q=>this.studyIds.has(q.id) && this.plantAction(q));
      if (questions.length) this.advanceGuide('focus',questions);
      else this.notice('No focus questions are ready to tend.');
    } else if (this.wiltedActive) {
      this.notice('No wilted plants are ready to water.');
    } else {
      const completed=this.bucketCompleted;
      const action=selected && (completed?.id!==selected.id || completed.day!==this.state.day)
        ? this.careAction(selected) : undefined;
      if (tile && selected && action) {
        if (!this.hud.plantPanelOpen) this.tend();
        this.ask(tile,selected,action);
        return;
      }
      const available=this.book.filter(q=>q.id!==selected?.id && this.careAction(q));
      const next=this.nextCycleQuestion(available,selected?.id);
      if (next) this.showQuestion(next.id);
      else this.notice('No plants are ready to tend.');
    }
  }

  private advanceGuide(guide:WateringGuide,questions:GardenQuestion[]) {
    const pending=this.guideTarget;
    if (pending?.guide===guide && this.hud?.plantPanelOpen && this.tiles.get(this.selected)?.question?.id===pending.id) {
      const target=questions.find(q=>q.id===pending.id);
      const action=target && (guide==='wilted'?'water':this.plantAction(target));
      if (target && action) {
        this.ask(this.questionTiles.get(target.id)!,target,action);
        return;
      }
    }
    let available=questions;
    if (guide==='focus' && this.cycling==='regional') {
      const remaining=questions.filter(q=>!this.regionalFocusVisited.has(q.id));
      if (remaining.length) available=remaining;
      else this.regionalFocusVisited.clear();
    }
    const next=this.nextCycleQuestion(available,this.guideCursors[guide]);
    if (!next) return;
    this.guideCursors[guide]=next.id;
    this.showQuestion(next.id);
    this.guideTarget={guide,id:next.id};
  }

  private nextCycleQuestion(available: readonly GardenQuestion[], after?: number) {
    const eligible=new Set(available.map(q=>q.id));
    if (this.cycling==='sequential') return nextCyclingQuestion(this.book,eligible,after);
    const region=(after===undefined?undefined:this.questionTiles.get(after)?.region)
      ?? this.map.ghostedRegion() ?? this.tiles.get(this.selected)?.region;
    return nextCyclingQuestion(this.regionalBook,eligible,after,region);
  }

  private returnToWorld() {
    const region=this.map.ghostedRegion();
    if (region && this.hud?.zonePanelOpen) return ()=>this.zonePanel(region);
    if (this.hud?.tending) return ()=>this.tend();
    return ()=>this.close();
  }
  private appearance(tile:GardenTile) {
    if (!tile.question) return undefined;
    const plant=effectivePlantFor(this.state,tile.question,this.questions);
    if (!plant) return undefined;
    const kind=this.state.enabled.includes(tile.question.points) && !plant.kind.variety.startsWith('native-')
      ? plant.kind : this.native(tile);
    const seedReady=plant.state==='mature' && plant.seedReady;
    return {state:plant.state,wiltedFrom:plant.wiltedFrom,seedReady,...kind};
  }
  private native(tile:GardenTile) {
    return nativeGardenPlant(tile);
  }
  private plaza(tile:GardenTile) {
    return tile.kind==='decoration' && !!tile.region && this.state.unlocked.includes(tile.region);
  }
  private plazaDecoration(tile:GardenTile) {
    return this.state.decorations[key(tile)] ?? this.topics.get(tile.region ?? '');
  }
  private tapTile(id:string) {
    const tile=this.tiles.get(id);
    if (!tile) return;
    if (tile.kind==='decoration' || this.map.featureIllustration(tile)) {
      if (id===this.selected && this.hud?.featurePanelOpen && tile.kind==='decoration') {
        this.chooseFeature(tile);
        return;
      }
      const enteringRegion=tile.region && tile.region!==this.map.ghostedRegion() ? tile.region : undefined;
      if (enteringRegion) this.map.ghost(enteringRegion);
      this.selectTile(id);
      if (enteringRegion) this.map.focusRegion(enteringRegion);
      return;
    }
    const result=ghostTap({tileRegion:this.map.regionOf(id),ghostedRegion:this.map.ghostedRegion()});
    if (result.type==='ghost') {
      this.map.ghost(result.region);
      this.map.select(id);
      if (id!==this.selected) {
        this.bucketCompleted=undefined;
        this.guideTarget=undefined;
        this.wateringRetry=undefined;
      }
      this.selected=id;
      this.render(false);
      this.zonePanel(result.region);
      this.map.focusRegion(result.region);
      return;
    }
    if (result.type==='dismiss') { this.closeZone();return; }
    if (result.type==='open' && tile.question) {
      // The plant panel has to open before the question: the dock keeps its plant art and name
      // alongside the question only when `tend` is the panel the question replaces.
      this.selectTile(id);
      this.tendPlantArtwork(tile);
      return;
    }
    if (id===this.selected && this.hud?.tending && !this.hud.zonePanelOpen) {
      this.tendPlantArtwork(tile);
      return;
    }
    this.selectTile(id);
  }
  private selectTile(id:string, show=true) {
    const tile=this.tiles.get(id);
    if (!tile || this.leaving || this.hud?.modal && !this.hud?.zonePanelOpen) return;
    if (id!==this.selected) {
      this.bucketCompleted=undefined;
      this.guideTarget=undefined;
      this.wateringRetry=undefined;
    }
    this.selected=id;
    this.state.position=id;
    this.map.select(id);
    this.save();
    if (this.leaving) return;
    this.render(false);
    if(show && (!this.hud?.modal || this.hud?.zonePanelOpen))this.tend();
  }

  private render(refreshMap=true) {
    const tile=this.tiles.get(this.selected)!;
    const area=tile.region?this.topic(tile.region):'Garden cottage';
    const hasWilted=this.wiltedQuestions().length>0;
    if (!hasWilted) {
      this.wiltedActive=false;
      if (this.guideTarget?.guide==='wilted') this.guideTarget=undefined;
    }
    this.hud?.setInfo({name:this.profile.name,day:this.state.day+1,area,
      navigation:{questionId:tile.question?.id,questionIds:this.book.map(q=>q.id),
        hasWilted,pulseWater:this.pulseWater,wiltedActive:this.wiltedActive,focusActive:this.focusActive},
      action:!this.map.ghostedRegion() && (tile.question || this.plaza(tile))
        ? choice('tend',tile.question?'Tend':'Decorate',()=>this.tend()) : undefined});
    if (refreshMap) this.map.refresh();
  }

  private tendedToday(question: Pick<GardenQuestion,'id'|'points'>) {
    const progress=this.state.progress[question.id];
    return this.state.enabled.includes(question.points)
      && progress?.lastActionDay===this.state.day;
  }

  private plantAction(question:GardenQuestion): Exclude<QuestionAction,'replant'> | undefined {
    return this.tendedToday(question) ? 'redo' : this.careAction(question);
  }

  private careAction(question:GardenQuestion) {
    const {actions}=this.eligibility(question);
    return (['cultivate','water'] as const).find(action=>actions.includes(action));
  }

  private tendPlantArtwork(tile:GardenTile) {
    const question=tile.question && this.byId.get(tile.question.id);
    if (!question) return;
    const action=this.plantAction(question);
    if (action) this.ask(tile,question,action);
  }

  private cooldownCopy(question:GardenQuestion) {
    const remaining=GARDEN.cooldownOtherQuestions-(this.state.progress[question.id]?.retryAttempts?.length ?? 0);
    return `Try ${remaining} other ${remaining===1?'question':'questions'} before retrying this one`;
  }

  private tend(effect?: GardenAction,seedCollected=false) {
    const tile=this.tiles.get(this.selected)!;
    const question=tile.question && this.byId.get(tile.question.id);
    if (!question) {
      if (tile.kind==='decoration') this.decorate(tile);
      else {
        const illustration=this.map.featureIllustration(tile);
        if (illustration) this.show({id:'feature',title:tile.kind==='house'?'Garden Cottage':'Landmark',
          subtitle:'Unlocked',illustration,choices:[],onBack:()=>this.closeZone()});
      }
      return;
    }
    const plant=this.appearance(tile);
    if (!plant) return;
    const status=this.eligibility(question);
    const displaySpecies=plant.state==='wild'?this.native(tile).variety:plant.variety;
    const locked=status.reason==='disabled';
    const actions: GardenChoice[] = [];
    const tended=this.tendedToday(question);
    if (!locked) {
      actions.push(choice('plant-seed',plant.state==='wild'?'Plant a seed':'Replant',
        ()=>plant.state==='wild' && status.actions.includes('replant')?this.chooseSeed(tile,question):this.confirmReplant(tile,question)));
    }
    const contextual=this.plantAction(question);
    if (contextual) {
      const label={cultivate:'Cultivate',water:'Water',redo:'Redo to Review'}[contextual];
      actions.push(choice(contextual,label,()=>this.ask(tile,question,contextual)));
    }
    if (this.showMaturityButtons()) {
      actions.push(
        choice('dev-plant-advance','Dev: Advance stage',()=>this.stepOnePlant(question.id,'advance')),
        choice('dev-plant-decrease','Dev: Decrease stage',()=>this.stepOnePlant(question.id,'decrease')),
      );
    }
    const statuses:string[]=[];
    if (status.reason==='cooldown') statuses.push(this.cooldownCopy(question));
    if (tended) statuses.push('Already Tended Today - Redo to Review');
    this.show({id:'tend',title:`${question.type==='quote'?'Quotation ':''}#${question.id}`,
      subtitle:this.topic(question.region),
      plantName:gardenSpeciesName(displaySpecies),
      plantDetail:`${question.points} points · ${STATE[plant.state]}`,
      body:locked?`Locked to average region growth level. Enable ${question.points}-point questions in Questions & Study to unlock this plant.`:undefined,
      status:statuses,choices:actions,
      seedProgress:!locked && plant.state==='mature'?matureSeedProgress(this.state.plants[question.id]):undefined,
      seedCollected,
      illustration:this.map.plantIllustration(tile),
      onIllustration:locked?undefined:contextual?()=>this.tendPlantArtwork(tile):undefined,
      effect,onBack:()=>this.zonePanel(question.region)});
  }

  private confirmReplant(tile:GardenTile,question:GardenQuestion) {
    this.show({id:'replant-confirm',title:'Replant this hex?',body:'The plant here will be replaced. Choose a seed to plant.',
      onBack:()=>this.tend(),choices:[
        choice('continue-replant','Continue',()=>{
          const eligibility=this.eligibility(question);
          if(eligibility.actions.includes('replant')) { this.chooseSeed(tile,question);return; }
          const message=eligibility.reason==='cooldown'
            ?this.cooldownCopy(question)
            :eligibility.reason==='already-acted-today'?'This plant has already been tended today.':'This plant cannot be replanted right now.';
          this.show({id:'replant-unavailable',title:'Replant not available',body:message,onBack:()=>this.tend(),
            choices:[choice('back-to-plant','Back to plant',()=>this.tend())]});
        },'good'),
        choice('cancel-replant','Cancel',()=>this.tend()),
      ]});
  }

  private closeZone() {
    this.map.ghost();
    this.hud?.close();
    this.render(false);
  }

  private zonePanel(region:string) {
    const regionTiles=this.world.tiles.filter(tile=>tile.region===region&&tile.question);
    const theme=regionTiles[0]?.theme ?? themeForRegion(region);
    const questions=regionTiles.map(tile=>tile.question!).filter(question=>this.state.enabled.includes(question.points));
    const plants=questions.map(question=>this.state.plants[question.id]).filter(Boolean);
    const counts={planted:plants.filter(plant=>plant.state!=='wild').length,
      mature:plants.filter(plant=>plant.state==='mature').length,wilting:plants.filter(plant=>plant.state==='wilting').length};
    const stats=[`Planted: ${counts.planted} / ${questions.length}`,`Mature: ${counts.mature}`,`Need water: ${counts.wilting}`];
    const hero=([['flower',GARDEN_PLANT_SPECIES.flower[0]],['shrub',GARDEN_PLANT_SPECIES.shrub[0]],
      ['tree',GARDEN_PLANT_SPECIES.tree[0]]] as const).map(([kind,fallback])=>{
      const tile=regionTiles.find(item=>item.plant?.kind===kind);
      const species=tile?.plant?.variety ?? fallback;
      const atlasKey=gardenAtlasKey(theme);
      const atlas=this.textures.get(atlasKey);
      // The shipped theme atlases contain the mature map tier; there are no panel-tier frames in
      // the atlas yet, so use that loaded art for the hero specimen instead of an absent key.
      const frame=resolvePlantArtKey('mature','map',plantArtAxis(species,theme),species,
        tile?.question?.id?plantVariantForQuestion(tile.question.id):1,key=>atlas.has(key));
      return frame?{texture:atlasKey,frame,label:gardenSpeciesName(species)}:undefined;
    }).filter((item):item is {texture:string;frame:string;label:string}=>!!item);
    const gardenName=theme[0].toUpperCase()+theme.slice(1);
    this.show({id:'zone',title:this.topic(region),subtitle:gardenName,stats,hero,instruction:'Select a plant tile to tend it.',
      onBack:()=>this.closeZone(),choices:[]});
  }

  private chooseSeed(tile: GardenTile,question:GardenQuestion) {
    this.show({id:'planting',title:this.appearance(tile)?.state==='wild'?'Plant a seed':'Replant this hex',
      choices:[
        choice('native',`Native ${gardenSpeciesName(this.native(tile).variety)}`,()=>this.ask(tile,question,'replant')),
        ...this.state.seeds.map((packet,i)=>
          ({...choice(`seed:${i}`,`${gardenSpeciesName(packet.kind.variety)} ×${packet.count}`,()=>this.ask(tile,question,'replant',packet.kind)),swatch:packet.kind.color})),
        choice('back','Back to plant',()=>this.tend()),
      ],onBack:()=>this.tend()});
  }

  private ask(tile: GardenTile,question:GardenQuestion,action:QuestionAction,seedChoice?:PlantKind) {
    if (action==='redo'?!this.tendedToday(question):!this.eligibility(question).actions.includes(action)) {
      this.tend();
      return;
    }
    const closeQuestion=()=>this.zonePanel(question.region);
    const study=this.isStudy(question);
    const quotation=question.type==='quote';
    const quiz=study?undefined:gardenQuiz(question,this.questions,
      new Rng(crypto.getRandomValues(new Uint32Array(1))[0]));
    const title=`${quotation?'Quotation ':''}Question #${question.id}`;
    const prompt={caption:`${title} - ${question.points} Points`,title,prompt:question.q,onBack:closeQuestion};
    const finish=(correct:boolean)=>{
      const retry=!correct && action==='water' && this.state.plants[question.id]?.state==='wilting';
      const result=action==='redo'?undefined:applyAnswer(this.state,question,correct,this.questions,
        {action,native:this.native(tile),seed:seedChoice,study});
      this.wateringRetry=retry?question.id:undefined;
      if (!retry) this.bucketCompleted={id:question.id,day:this.state.day};
      if (!retry && this.guideTarget?.id===question.id) {
        if (this.cycling==='regional' && this.guideTarget.guide==='focus') this.regionalFocusVisited.add(question.id);
        this.guideTarget=undefined;
      }
      this.reviewedIds.add(question.id);
      if (result) this.save();
      if (!correct && quiz) {
        if (this.studyIds.has(question.id)) this.map.refresh();
        const correctIndex=quiz.choices.indexOf(quiz.answer);
        this.show({...prompt,id:'answer',retryAnswer:retry,onBack:retry?()=>this.tend():closeQuestion,
          body:retry?'Tap the correct answer to retry watering.':undefined,
          choices:[choice(`answer:${correctIndex}`,quiz.answer,retry?()=>this.ask(tile,question,'water'):closeQuestion,'good')]});
        return;
      }
      this.render();
      this.tend(result?.action,result?.seedCollected);
      if (!result?.action) { if (correct) this.sfx('correct',.19); return; }
      this.map.act(key(tile),result.action);
      this.sfx(result.action==='water'?'water':'plant');
      this.sfx('correct',.19);
      if (result.seedCollected) this.notice('Seed added to your pouch',GARDEN.seedPipFillMs);
      else if (result.unlocked.length) this.notice(`Landscaping unlocked in ${result.unlocked.map(region=>this.topic(region)).join(', ')}`);
    };
    if (quiz) {
      this.show({...prompt,id:'quiz',choices:quiz.choices.map((option,i)=>choice(`answer:${i}`,option,()=>finish(option===quiz.answer)))});
      return;
    }
    const reveal=()=>{
      const done=()=>finish(true);
      const answer=quotation && question.verse
        ? [question.ref,question.verse].filter(Boolean).join('\n')
        : question.a;
      this.show({...prompt,id:'study-answer',body:answer,onBack:done,
        choices:[choice('study-continue','Continue',done,'good')]});
    };
    this.show({...prompt,id:'study',body:'Say your answer aloud, then reveal it.',
      choices:[choice('study-reveal','Reveal answer',reveal,'accent')]});
  }

  journal() {
    const plants=this.plants();
    const planted=plants.filter(p=>p.state!=='wild').length;
    const mature=plants.filter(p=>p.state==='mature').length;
    const wilting=plants.filter(p=>p.state==='wilting').length;
    this.show({id:'journal',title:'Garden journal',caption:`${this.profile.name} · DAY ${this.state.day+1}`,
      body:`${planted} planted   ·   ${mature} mature\n${wilting} need water   ·   ${this.state.unlocked.filter(region=>this.topics.has(region)).length} regions unlocked`,
      choices:[choice('continue','Back to the garden',()=>this.close())]});
  }

  private hasPendingReview(id:number) {
    return this.studyIds.has(id) && !this.reviewedIds.has(id);
  }

  statistics() {
    const stats=gardenStatistics(this.state,this.book,question=>{
      const variety=this.state.plants[question.id].kind.variety;
      return variety.startsWith('native-')?this.native(this.questionTiles.get(question.id)!).variety:variety;
    });
    return {...stats,reviewRemaining:[...this.studyIds].filter(id=>this.hasPendingReview(id)).length,
      reviewTotal:this.studyIds.size};
  }

  tools() { this.sfx('open',.16); this.settings(); }
  help(onboarding=false, page=0) {
    const done=()=>onboarding?this.showPlayMode():this.hud?.openWorldMenu();
    this.show(gardenHelpPanel(page,next=>this.help(onboarding,next),done,this.edition));
  }

  private promptForToday() {
    const current=readGardenPlayMode(this.profile.id,today());
    if (current) this.playMode=current;
    else this.showPlayMode();
  }

  private showPlayMode(fromSettings=false) {
    const select=(mode:GardenPlayMode)=>{
      this.playMode=mode;
      this.wateringRetry=undefined;
      writeGardenPlayMode(this.profile.id,today(),mode);
      if (fromSettings) this.settings();
      else this.close();
    };
    this.show({id:'play-mode',title:'How will you play?',
      body:'Quiz gives you four answers to choose from. In Study, say the answer aloud and reveal it. Your plant always gets cared for in Study.',
      required:!fromSettings,onBack:fromSettings?()=>this.settings():undefined,
      choices:[choice('mode-quiz','Quiz',()=>select('quiz'),'accent'),
        choice('mode-study','Study',()=>select('study'),'accent')]});
  }
  private settings(keep=false) {
    const back=()=>this.hud?.openWorldMenu();
    this.show({id:'settings',title:'Garden Settings',onBack:back,choices:[
      choice('play-mode',`Play mode · ${this.playMode==='quiz'?'Quiz':'Study'}`,()=>this.showPlayMode(true)),
      choice('questions-study','Questions & Study',()=>this.questionsAndStudy()),
      choice('rebuild-island','Rebuild Island',()=>this.rebuildIsland()),
      choice('back','Back to menu',back),
    ]},keep);
  }

  private questionsAndStudy(keep=false) {
    const back=()=>this.settings();
    const rows=this.edition.allowsPointLevels ? POINTS.map(points=>{
      const disabled=!this.state.enabled.includes(points);
      const focused=this.focusPoints.includes(points);
      const focus={...choice(`focus-points:${points}`,focused?'On':'Off',()=>{
          this.focusPoints=POINTS.filter(level=>level===points?!focused:this.focusPoints.includes(level));
          this.applyFocusSettings();
        }),toggled:focused};
      const disable={...choice(`points:${points}`,disabled?'Yes':'No',
        ()=>this.confirmAllowanceChange(points,!disabled),disabled?'bad':undefined),toggled:disabled};
      return {label:`${points} points`,choices:[focus,disable]};
    }) : [];
    const ranges=(Object.keys(STUDY_WINDOWS) as FocusMode[]).map(mode=>({
      ...choice(`focus-${mode}`,STUDY_WINDOWS[mode],()=>{
        this.focusMode=mode;
        this.applyFocusSettings();
      }),toggled:this.focusMode===mode,
    }));
    const cycling=choice('question-cycling',CYCLING_LABELS[this.cycling],()=>{
      this.cycling=this.cycling==='sequential'?'regional':'sequential';
      writeShared(`jbqGarden.cycling.${this.profile.id}`,this.cycling);
      this.guideCursors={};
      this.guideTarget=undefined;
      this.regionalFocusVisited.clear();
      this.questionsAndStudy(true);
    });
    this.show({id:'questions-study',title:'Questions & Study',onBack:back,
      studyGrid:{rows,ranges,cycling},choices:[...rows.flatMap(row=>row.choices),...ranges,cycling]},keep);
  }

  private applyFocusSettings() {
    writeShared(`jbqGarden.focus.${this.profile.id}`,this.focusMode);
    writeShared(`jbqGarden.focusPoints.${this.profile.id}`,this.focusPoints);
    this.refreshStudyIds();
    this.render();this.questionsAndStudy(true);
  }

  private advanced(keep=false) {
    const back=()=>this.config();
    const devMode=this.devMode();
    const maturity=this.showMaturityButtons();
    this.show({id:'advanced',title:'Advanced',onBack:back,choices:[
      choice('import-layout','Import Map',()=>this.chooseGardenLayout()),
      choice('dev-mode',`Dev Mode · ${devMode?'On':'Off'}`,()=>{
        writeShared(`jbqGarden.devMode.${this.profile.id}`,!devMode);
        this.advanced(true);
      },devMode?'accent':undefined),
      choice('maturity-buttons',`Mature / Regress buttons · ${maturity?'On':'Off'}`,()=>{
        writeShared(`jbqGarden.maturityButtons.${this.profile.id}`,!maturity);
        this.advanced(true);
      },maturity?'accent':undefined),
      choice('debug','Debug',()=>this.debugMenu()),
      choice('back','Back to Configure',back),
    ]},keep);
  }
  debugControl() {
    const id=readShared<string>(`jbqGarden.debugControl.${this.profile.id}`,'none');
    return DEBUG_CONTROLS.find(control=>control.id===id);
  }
  setDebugValue(value:number) {
    const id=this.debugControl()?.id;
    if (!id) return;
    const current=setDebugControlValue(id,value);
    writeShared(`jbqGarden.debug.${id}.${this.profile.id}`,current);
    if (id==='ghostAlpha') this.map.reapplyGhostAlpha();
    else if (id==='outlineVibrancy') this.map.reapplyOutlineVibrancy();
  }
  private debugMenu(keep=false) {
    const active=this.debugControl()?.id ?? 'none';
    const entries=[{id:'none',label:'None'},...DEBUG_CONTROLS];
    this.show({id:'debug',title:'Debug',onBack:()=>this.advanced(),choices:[...entries.map(entry=>choice(entry.id,entry.label,()=>{
      writeShared(`jbqGarden.debugControl.${this.profile.id}`,entry.id);this.debugMenu(true);
    },entry.id===active?'accent':undefined)),choice('back','Back to Advanced',()=>this.advanced())]},keep);
  }
  config() {
    const back=()=>this.hud?.openWorldMenu();
    const choices: GardenChoice[]=(['music','effects'] as const).map(channel=>({
      id:`volume-${channel}`,
      label:AUDIO_LABELS[channel],
      slider:{value:this.audioLevels[channel],onChange:level=>{
        this.audioLevels[channel]=level;
        if (channel==='music') this.music.setVolume(level);
        else if (level===0) for (const id of Object.keys(SOUNDS)) this.sound.stopByKey(`garden-${id}`);
        writeShared(`jbqGarden.audio.${channel}`,level);
      }},
    }));
    if (familySync.enabled) choices.push(choice('family','Family sync',()=>{this.close();openFamilySyncPanel();}));
    choices.push(choice('menu-advanced','Advanced',()=>this.advanced()),choice('back','Back to menu',back));
    this.show({id:'config',title:'Configure',onBack:back,choices});
  }
  private confirmAllowanceChange(points:typeof POINTS[number],enabled:boolean) {
    if (!this.edition.allowsPointLevels) return;
    const back=()=>this.questionsAndStudy();
    if (enabled && this.state.enabled.length<=1) {
      this.show({id:'allowance-last',title:'Keep at least one question level on',
        body:'At least one question level must stay on.',
        choices:[choice('back','Back to Questions & Study',back)],onBack:back});
      return;
    }
    const next=enabled?this.state.enabled.filter(p=>p!==points):[...this.state.enabled,points];
    const title=enabled?`Turn off ${CATEGORIES[points]} · ${points} pt?`:`Turn on ${CATEGORIES[points]} · ${points} pt?`;
    const body=enabled
      ?`${CATEGORIES[points]} lose their growth and their question progress. They become maintenance-free and follow their region’s average growth.`
      :`${CATEGORIES[points]} start again as seedlings, and their question progress resets.`;
    this.show({id:'allowance-confirm',title,body,onBack:back,choices:[
      choice('confirm-allowance',enabled?'Turn off':'Turn on',()=>{
        setAllowance(this.state,next,this.questions);
        this.refreshStudyIds();
        this.save();this.render();this.questionsAndStudy(true);
      },enabled?'bad':'good'),
      choice('cancel-allowance','Cancel',back),
    ]});
  }
  private devMode() { return readShared(`jbqGarden.devMode.${this.profile.id}`,false); }
  private showMaturityButtons() { return readShared(`jbqGarden.maturityButtons.${this.profile.id}`,this.devMode()); }
  /** Controls rendered in the HUD's map chrome while the plant dock is closed. */
  mapDevChoices():GardenChoice[] {
    if (!this.showMaturityButtons()) return [];
    return [choice('dev-advance','Grow all plants',()=>this.stepAllPlants('advance')),
      choice('dev-decrease','Decrease all plants',()=>this.stepAllPlants('decrease'))];
  }
  private nativeForQuestion(id:number) {
    const tile=this.world.tiles.find(t=>t.question?.id===id);
    return tile ? this.native(tile) : undefined;
  }
  private stepDevPlant(id:number,direction:MaturityDirection) {
    const plant=this.state.plants[id];
    if (!plant) return false;
    return stepPlantMaturityWithNative(plant,direction,this.nativeForQuestion(id));
  }
  private stepOnePlant(id:number,direction:MaturityDirection) {
    const changed=Number(this.stepDevPlant(id,direction));
    this.save();this.render();this.tend();
    this.notice(changed?'Plant stage changed.':`Plant is already ${direction==='advance'?'mature':'wild'}.`);
  }
  private stepAllPlants(direction:MaturityDirection) {
    const changed=stepGardenMaturity(this.state,direction,id=>this.nativeForQuestion(id));
    this.save();this.render();
    this.notice(changed
      ?`${direction==='advance'?'Advanced':'Decreased'} ${changed} plant${changed===1?'':'s'}.`
      :`All plants are already ${direction==='advance'?'mature':'wild'}.`);
    if (this.hud?.tending) this.tend();
  }
  private rebuildIsland() {
    if (this.leaving) return;
    this.leaving=true;
    this.scene.stop('GardenHud');
    this.scene.start('GardenSetup',{profile:this.profile,mode:'rebuild'});
  }
  private chooseGardenLayout() {
    const input=document.createElement('input');
    input.type='file';
    input.accept='.json,application/json';
    input.addEventListener('change',()=>{
      const file=input.files?.[0];
      if (!file) return;
      void file.text().then(text=>{
        let prepared:ReturnType<typeof prepareGardenImport>;
        try { prepared=prepareGardenImport(this.state,text); }
        catch (error) {
          const message=error instanceof Error?error.message:'That layout could not be read.';
          this.show({id:'import-error',title:'Layout not imported',body:message,choices:[
            choice('try-again','Choose another file',()=>this.chooseGardenLayout()),
            choice('back','Back to Advanced',()=>this.advanced()),
          ]});
          return;
        }
        this.show({id:'import-confirm',title:'Reshape this island?',
          body:`The land will be reshaped. Your plants and question progress will stay. ${prepared.dropped} question${prepared.dropped===1?'':'s'} from this garden will be removed.`,
          choices:[
            choice('confirm-import','Import layout',()=>{
              if (this.refreshProfile()) return;
              const terrain=prepared.layout.terrain ?? readGardenLayout(this.profile.id)?.terrain;
              if (!writeGarden(this.profile.id,prepared.state,{...prepared.layout,terrain})) {
                this.show({id:'import-error',title:'Layout not imported',body:'This garden could not be saved on this device.',choices:[
                  choice('back','Back to Advanced',()=>this.advanced()),
                ]});
                return;
              }
              this.leaving=true;
              this.scene.restart({profile:this.profile});
            },'good'),
            choice('cancel-import','Cancel',()=>this.advanced()),
          ]});
      }).catch(()=>this.show({id:'import-error',title:'Layout not imported',body:'That file could not be opened. Choose a garden layout JSON file.',choices:[
        choice('try-again','Choose another file',()=>this.chooseGardenLayout()),
        choice('back','Back to Advanced',()=>this.advanced()),
      ]}));
    },{once:true});
    input.click();
  }
  seeds() {
    const seeds=this.state.seeds;
    const back=()=>this.hud?.openWorldMenu();
    this.show({id:'seeds',title:'Seed collection',onBack:back,
      body:seeds.length?'Plant your seeds on any enabled question.':'You don’t have any seeds yet. Water a healthy mature plant on three different days to add a seed to your pouch.',
      choices:[...seeds.map((packet,i)=>({id:`seed:${i}`,label:`${packet.count} × ${gardenSpeciesName(packet.kind.variety)}`,swatch:packet.kind.color})),
        choice('back','Back to menu',back)]});
  }
  private decorate(tile:GardenTile) {
    const current=this.plazaDecoration(tile);
    const feature=GARDEN_FEATURES.find(item=>item.name===current);
    const unlocked=!feature || this.unlockedFeatures().has(feature.name);
    this.show({id:'feature',title:feature?.name ?? 'Open plaza',
      subtitle:unlocked?'Unlocked':'Locked',
      illustration:feature?.illustration,body:unlocked?feature?.description ?? 'An open space for a garden feature.'
        :'Complete a region that contains this feature by cultivating every enabled question and keeping the plants healthy.',
      onBack:()=>tile.region?this.zonePanel(tile.region):this.close(),
      choices:[choice('change-feature','Change Feature',()=>this.chooseFeature(tile))]});
  }
  private unlockedFeatures() {
    return new Set(this.state.unlocked.map(region=>this.topics.get(region) ?? LEGACY_REWARDS.get(region)));
  }

  private chooseFeature(tile:GardenTile) {
    const unlocked=this.unlockedFeatures();
    const set=(name:string)=>{
      this.state.decorations[key(tile)]=name;
      this.save();
      this.render();
      this.decorate(tile);
      this.sfx('plant');
    };
    const options:GardenChoice[]=GARDEN_FEATURES.map(item=>{
      const available=unlocked.has(item.name);
      return {id:`feature:${item.name.toLowerCase()}`,label:item.name,muted:!available,action:available?()=>set(item.name):()=>{
        this.show({id:'feature-locked',title:`${item.name} is locked`,
          body:'Complete a region that already contains this feature to unlock it.',
          choices:[choice('back-to-features','Back to features',()=>this.chooseFeature(tile))],
          onBack:()=>this.chooseFeature(tile)});
      }};
    });
    if (this.plazaDecoration(tile)) options.push(choice('feature:remove','Remove feature',()=>set('')));
    this.show({id:'feature-picker',title:'Change Feature',choices:options,onBack:()=>this.decorate(tile)});
  }
  private refreshStudyIds() {
    delete this.guideCursors.focus;
    this.regionalFocusVisited.clear();
    if (this.guideTarget?.guide==='focus') this.guideTarget=undefined;
    const mode=this.focusMode;
    this.studyIds.clear();
    if (mode==='none') {
      this.focusActive=false;
      return;
    }
    this.studyIds=gardenStudyIds({edition:this.edition,book:this.book,mode,date:this.studyDate,enabled:this.state.enabled,focusPoints:this.focusPoints});
    if (!this.studyIds.size) this.focusActive=false;
  }

  private updateStudy() {
    const date=jbqToday();
    if (date===this.studyDate) return false;
    this.studyDate=date;
    this.refreshStudyIds();
    return true;
  }
  private checkDate() {
    if (!this.hud || this.hud.modal || this.leaving) return;
    const studyChanged=this.updateStudy();
    const summary=catchUpGarden(this.state,today(),this.questions);
    if (summary.advanced) {this.save();this.render();this.showDay(summary,()=>this.promptForToday());}
    else {
      if (studyChanged) this.render();
      this.promptForToday();
    }
  }
  nextDay() {
    this.updateStudy();
    const days=catchUpGarden(this.state,today(),this.questions);
    const extra=advanceGardenDay(this.state,this.state.realDate,this.questions);
    this.save();this.render();
    this.showDay({...extra,advanced:days.advanced+extra.advanced,wilted:[...days.wilted,...extra.wilted]},()=>this.promptForToday());
  }
  private showDay(summary:DaySummary,after:()=>void) {
    if (summary.advanced) this.sfx('day',.22);
    this.pulseWater=false;
    delete this.guideCursors.wilted;
    this.guideTarget=undefined;
    this.wateringRetry=undefined;
    const needs=this.wiltedQuestions().length;
    const done=()=>{
      this.pulseWater=needs>0;
      this.render(false);
      this.close();
      after();
    };
    this.show({id:'day',title:`Garden day ${summary.toDay+1}`,
      caption:summary.advanced>1?`${summary.advanced} DAYS PASSED`:summary.advanced?'A NEW DAY':'GARDEN STATUS',
      body:needs?`${needs} ${needs===1?'plant needs':'plants need'} water.`:'No plants need watering.',
      onBack:done,choices:[choice('continue','Back to the garden',done,'accent')]});
  }
}
