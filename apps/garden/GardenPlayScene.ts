import Phaser from 'phaser';
import type { DeviceAction, DeviceInput } from '../../shared/input/deviceInput';
import { getProfile, resolveActiveProfileId, type PlayerProfile } from '../../shared/profiles';
import { safeAreaInsets } from '../../shared/safeArea';
import { readShared, writeShared } from '../../shared/storage';
import { isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { jbqRange, jbqToday, localDateString } from '../../src/challenge/jbqScope';
import { GARDEN } from '../../src/config/gardenConfig';
import { Rng } from '../../src/core/rng';
import rawQuestions from '../../src/data/jbq.json';
import bundledGardenLayout from './default-layout-cclcmqrw-2.json';
import { JBQ_GARDEN_TOPICS, LEGACY_JBQ_GARDEN_TOPICS, LEGACY_JBQ_GARDEN_TOPIC_RANGES } from '../../src/data/jbqGardenTopics';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { DECORATIONS } from './art';
import { stepGardenMaturity, stepPlantMaturityWithNative, type MaturityDirection } from './devMaturity';
import { GardenHudScene, type GardenChoice, type GardenPanel } from './GardenHudScene';
import { gardenDockWidth } from './gardenDockLayout';
import { GARDEN_MAP_ART, gardenMapArtKey, gardenMapArtUrl } from './mapAssets';
import { paletteForRegion, themeForRegion } from './palette';
import { gardenAtlasKey, gardenAtlasUrl, plantArtAxis, plantVariantForQuestion, resolvePlantArtKey } from './plantAssets';
import { GARDEN_PLANT_SPECIES, gardenSpeciesName } from './plantAssets';
import { goToHub } from '../../shared/hub';
import { GARDEN_FEATURES } from './featureMetadata';
import { PhaserGardenMap } from './phaserMap';
import { gardenQuiz, type GardenQuestion } from './questions';
import { ghostTap } from './ghosting';
import { DEBUG_CONTROLS, setGhostAlpha, setDebugControlValue } from './debugControls';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden, effectivePlantFor,
  setEnabledCategories, unlockCompletedRegions, type DaySummary, type GardenAction, type GardenState, type PlantKind,
} from './rules';
import { GARDEN_PLAYERS_KEY, prepareGardenImport, readGarden, readGardenEditTime, readGardenLayout, writeGarden } from './storage';
import { gardenWorldFromLayout, hexDistance,
  type GardenEdge, type GardenTile, type GardenWorld, type Hex, type PlannerLayout } from './world';

const POINTS = [10, 20, 30] as const;
const CATEGORIES = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' };
const STATE = { wild: 'Wild', seedling: 'Seedling', young: 'Young', wilting: 'Wilting', mature: 'Mature' };
// Legacy saves stored an index into the original Garden bloom palette.
const LEGACY_COLORS = [0xdb6977, 0xebae53, 0xb78bd7, 0xf7df8d, 0xed9572, 0xe9b0cb, 0xc3d96a, 0xa1cbd4];
type FocusMode = 'week' | 'month' | 'off';
const QUESTIONS = [...rawQuestions as GardenQuestion[]].sort((a,b)=>a.id-b.id);
const BY_ID = new Map(QUESTIONS.map(question => [question.id, question]));
const TOPICS = new Map(Object.keys(JBQ_GARDEN_TOPICS).map((id,i)=>[id,DECORATIONS[i % DECORATIONS.length]]));
const LEGACY_REWARDS = new Map(Object.keys(LEGACY_JBQ_GARDEN_TOPICS).map((id,i)=>[`legacy:${id}`,DECORATIONS[i % DECORATIONS.length]]));
const SOUNDS = { open: 'sfx/select', plant: 'sfx/rustle', water: 'sfx/splash', correct: 'sfx/sparkle', day: 'sting/unlock' } as const;
const key = ({q,r}: Hex) => `${q},${r}`;
const edgeKey = (a:string,b:string) => a<b ? `${a}|${b}` : `${b}|${a}`;
const topic = (id: string) => JBQ_GARDEN_TOPICS[id] ?? id;
const today = () => localDateString(new Date());
const choice = (id:string,label:string,action:()=>void,tone?:GardenChoice['tone']):GardenChoice => ({id,label,action,tone});

export class GardenPlayScene extends Phaser.Scene {
  private profile!: PlayerProfile;
  private state!: GardenState;
  private world!: GardenWorld;
  private tiles = new Map<string,GardenTile>();
  private questionTiles = new Map<number,GardenTile>();
  private book: GardenQuestion[] = [];
  private studyIds = new Set<number>();
  private reviewedIds = new Set<number>();
  private studyDate = '';
  private focusMode: FocusMode = 'off';
  private explainedFocus = false;
  private waterCursor?: number;
  private focusCursor?: number;
  private pulseWater = false;
  private map!: PhaserGardenMap;
  private hud?: GardenHudScene;
  private selected = '';
  private editTime?: number;
  private entering?: DaySummary;
  private leaving = false;
  private migratedLayout = false;
  private dockOpen = false;
  private pathMode = false;
  private pathAnchor?: string;
  private pathKeys = new Set<string>();

  constructor(private readonly devices: DeviceInput) { super('GardenPlay'); }

  init({profile}: {profile: PlayerProfile}) {
    this.profile=profile;
    const saved=readGarden(profile.id);
    const existing=saved?.edition==='phaser' ? saved : undefined;
    const seed=existing?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
    this.state=existing ?? {...createGarden(seed,today(),POINTS,QUESTIONS),edition:'phaser'};
    this.studyDate=jbqToday();
    const worldInput={seed,questions:QUESTIONS,schedule:JBQ_SCHEDULE,date:new Date(`${this.studyDate}T12:00:00`)};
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
    const themes=new Set(this.world.tiles.filter(tile=>tile.region).map(tile=>themeForRegion(tile.region)));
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
    this.pathMode=false;
    this.pathAnchor=undefined;
    this.explainedFocus=false;
    this.reviewedIds.clear();
    this.waterCursor=undefined;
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
    this.book=QUESTIONS.filter(q=>this.questionTiles.has(q.id));
    const legacyFocus=readShared(`jbqGarden.highlightWeek.${profile.id}`,false) ? 'week'
      : readShared(`jbqGarden.highlightMonth.${profile.id}`,false) ? 'month' : 'off';
    const focus=readShared<unknown>(`jbqGarden.focus.${profile.id}`,legacyFocus);
    this.focusMode=focus==='week' || focus==='month' || focus==='off'?focus:legacyFocus;
    this.refreshStudyIds();
    this.migratedLayout=!!existing && existing.worldLayout!=='regional';
    if (this.migratedLayout) this.migrateLayout();
    this.state.worldLayout='regional';
    if (!existing || !this.tiles.has(this.state.position)) this.state.position=key(this.world.origin);
    this.selected=this.state.position;
    this.entering=catchUpGarden(this.state,today(),QUESTIONS);
    this.pathKeys=new Set(this.state.paths);
    this.map=new PhaserGardenMap(this,this.world,{
      seed,start:this.state.position,
      plant:tile=>this.appearance(tile),
      decoration:tile=>this.plazaDecoration(tile),
      isCurrent:tile=>!!tile.question && this.studyIds.has(tile.question.id) && !this.reviewedIds.has(tile.question.id),
      onSelect:id=>this.tapTile(id),
      onDismiss:()=>{ if (this.map.ghostedRegion()) this.closeZone(); },
      onEdge:edge=>this.editPath(edge),
      blocked:()=>!!this.hud?.modal || !!this.hud?.sliderDragging || isAdminPanelOpen(),
    });
    for (const id of this.pathKeys) this.map.setPath(id,true);
    this.sound.setMute(!readShared('jbqGarden.soundOn',true));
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
    unlockCompletedRegions(this.state,QUESTIONS);
    for (const region of Object.keys(JBQ_GARDEN_TOPICS)) {
      const enabled=QUESTIONS.filter(q=>q.region===region && this.state.enabled.includes(q.points));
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
    if (this.entering) this.showDay(this.entering);
    this.entering=undefined;
  }

  update() {
    for (const event of this.devices.poll()) if (event.type==='action') this.handle(event.action);
  }

  snapshot() {
    const plants=this.plants();
    return { day:this.state.day+1, planted:plants.filter(p=>p.state!=='wild').length,
      mature:plants.filter(p=>p.state==='mature').length, wilting:plants.filter(p=>p.state==='wilting').length,
      profile:this.profile.name, position:this.state.position, selected:this.selected, enabled:[...this.state.enabled],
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

  private handle(action: DeviceAction) {
    if (!this.hud || this.leaving || isAdminPanelOpen()) return;
    if (this.hud.handleNavigation(action)) return;
    if (action==='topFace' && !this.hud.modal) { this.focusNext();return; }
    if (this.hud.modal || this.hud.tending && !this.hud.zonePanelOpen && action !== 'menu') {
      this.hud.handle(action);
      return;
    }
    switch (action) {
      case 'menu': this.hud.openWorldMenu(); break;
      case 'back':
        if (this.pathMode) this.setPathMode(false);
        else if (this.hud.zonePanelOpen) this.closeZone();
        else if (this.map.ghostedRegion()) this.closeZone();
        else this.tools();
        break;
      case 'confirm':
        if (this.pathMode) this.confirmPathTile(this.map.aimed());
        else this.tapTile(this.map.aimed());
        break;
      case 'leftFace': case 'topFace': break;
      default: this.map.aim(action);
    }
  }

  private chooseScene(profile?:PlayerProfile) {
    if (this.leaving) return;
    this.leaving=true;
    this.scene.stop('GardenHud');
    if (profile) this.scene.restart({profile});
    else this.scene.start('GardenProfiles');
  }

  /** Called by the garden world menu. */
  switchProfile() { this.chooseScene(); }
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
    if (this.cache.audio.exists(`garden-${id}`)) this.sound.play(`garden-${id}`,{volume});
  }
  private notice(text:string) { this.hud?.notice(text); }
  private show(panel:GardenPanel,keep=false) { this.hud?.show(panel,keep); }
  private close() { this.hud?.close(); }
  private plants() {
    return QUESTIONS.filter(q=>this.state.enabled.includes(q.points)).map(q=>this.state.plants[q.id]).filter(Boolean);
  }
  private wiltedQuestions() {
    return this.book.filter(q=>this.state.enabled.includes(q.points) && this.state.plants[q.id]?.state==='wilting');
  }

  navigateQuestion(direction: -1 | 1) {
    const current=this.tiles.get(this.selected)?.question?.id;
    const index=this.book.findIndex(q=>q.id===current);
    const next=index<0 ? (direction===1?0:this.book.length-1)
      : (index+direction+this.book.length)%this.book.length;
    const question=this.book[next];
    if (question) this.selectQuestion(question.id);
  }

  selectQuestion(id:number) {
    const tile=this.questionTiles.get(id);
    if (!tile || !this.hud || this.hud.modal || this.leaving || isAdminPanelOpen()) return;
    if (this.pathMode) this.setPathMode(false);
    this.map.ghost(tile.region);
    this.selectTile(key(tile));
    this.map.focusQuestion(key(tile));
  }

  waterNext() {
    if (this.hud?.modal || this.leaving || isAdminPanelOpen()) return;
    this.pulseWater=false;
    this.render(false);
    const wilted=this.wiltedQuestions();
    if (!wilted.length) {
      const back=this.returnToWorld();
      this.show({id:'watering-empty',title:'No plants need watering',
        body:'There are no wilted plants in your garden right now.',onBack:back,
        choices:[choice('continue','Back to the garden',back)]});
      return;
    }
    this.cycleQuestions(wilted,'waterCursor','water');
  }

  focusNext() {
    if (this.hud?.modal || this.leaving || isAdminPanelOpen()) return;
    const mode=this.focusMode;
    if (mode==='off') {
      const back=this.returnToWorld();
      this.show({id:'focus-off',title:'Focus is off',
        body:'Choose Weekly Focus or Monthly Focus in Settings → Config.',
        onBack:back,choices:[choice('continue','Back to the garden',back)]});
      return;
    }
    const run=()=>this.cycleQuestions(this.book.filter(q=>this.studyIds.has(q.id)),'focusCursor');
    if (this.explainedFocus) { run(); return; }
    this.explainedFocus=true;
    const back=this.returnToWorld();
    const proceed=()=>{back();run();};
    this.show({id:'focus-intro',title:mode==='week'?'Weekly Focus':'Monthly Focus',
      body:`You’re studying this ${mode}'s focus questions. Press the sparkle to find and answer them.`,
      onBack:back,
      choices:[choice('continue','Start studying',proceed,'accent')]});
  }

  private cycleQuestions(questions:GardenQuestion[],cursor:'waterCursor'|'focusCursor',action?:GardenAction) {
    if (!questions.length) {
      this.notice('There are no focus questions in your enabled categories.');
      return;
    }
    const current=this.tiles.get(this.selected)?.question?.id;
    const start=this[cursor];
    let index=start===undefined ? questions.findIndex(q=>q.id===current) : questions.findIndex(q=>q.id>=start);
    if (index<0) index=0;
    const target=questions[index];
    if (this.hud?.tending && !this.hud.zonePanelOpen && target.id===current) {
      const tile=this.questionTiles.get(current)!;
      const {actions}=actionEligibility(this.state,target);
      const nextAction=action ? actions.find(candidate=>candidate===action) : this.contextualAction(actions);
      if (nextAction) {
        this[cursor]=target.id+1;
        this.ask(tile,target,nextAction);
        return;
      }
      index=(index+1)%questions.length;
    }
    this[cursor]=questions[index].id;
    this.selectQuestion(questions[index].id);
  }

  private returnToWorld() {
    const region=this.map.ghostedRegion();
    if (region && this.hud?.zonePanelOpen) return ()=>this.zonePanel(region);
    if (this.hud?.tending) return ()=>this.tend();
    return ()=>this.close();
  }
  private appearance(tile:GardenTile) {
    if (!tile.question) return undefined;
    const plant=effectivePlantFor(this.state,tile.question);
    if (!plant) return undefined;
    const kind=this.state.enabled.includes(tile.question.points) && !plant.kind.variety.startsWith('native-')
      ? plant.kind : this.native(tile);
    const seedReady=plant.state==='mature' && plant.seedReady;
    return {state:plant.state,wiltedFrom:plant.wiltedFrom,seedReady,...kind};
  }
  private native(tile:GardenTile) {
    const palette=paletteForRegion(tile.region);
    const colors=tile.question?.points===30?[palette.fruit,...palette.flowers]:palette.flowers;
    const color=colors[(tile.plant?.color ?? 0)%colors.length];
    return {variety:tile.plant?.variety ?? 'wildflower',color:parseInt(color.slice(1),16)};
  }
  private plaza(tile:GardenTile) {
    return tile.kind==='decoration' && !!tile.region && this.state.unlocked.includes(tile.region);
  }
  private plazaDecoration(tile:GardenTile) {
    return this.state.decorations[key(tile)] ?? TOPICS.get(tile.region ?? '');
  }
  private tapTile(id:string) {
    const tile=this.tiles.get(id);
    if (!tile) return;
    if (tile.kind==='decoration' || this.map.featureIllustration(tile)) {
      if (id===this.selected && this.hud?.featurePanelOpen && tile.kind==='decoration') {
        this.chooseFeature(tile);
        return;
      }
      if (tile.region && tile.region!==this.map.ghostedRegion()) {
        this.map.ghost(tile.region);
        this.map.focusRegion(tile.region);
      }
      this.selectTile(id);
      return;
    }
    const result=ghostTap({tileRegion:this.map.regionOf(id),ghostedRegion:this.map.ghostedRegion()});
    if (result.type==='ghost') {
      this.map.ghost(result.region);
      this.map.focusRegion(result.region);
      this.map.select(id);
      this.selected=id;
      this.render();
      this.zonePanel(result.region);
      return;
    }
    if (result.type==='dismiss') { this.closeZone();return; }
    if (id===this.selected && this.hud?.tending && !this.hud.zonePanelOpen) {
      this.tendPlantArtwork(tile);
      return;
    }
    this.selectTile(id);
  }
  private selectTile(id:string, show=true) {
    const tile=this.tiles.get(id);
    if (!tile || this.leaving || this.hud?.modal && !this.hud?.zonePanelOpen) return;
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
    const area=tile.region?topic(tile.region):'Garden cottage';
    this.hud?.setInfo({name:this.profile.name,day:this.state.day+1,area,
      pathMode:this.pathMode,
      navigation:{questionId:tile.question?.id,questionIds:this.book.map(q=>q.id),
        hasWilted:this.wiltedQuestions().length>0,pulseWater:this.pulseWater},
      action:!this.map.ghostedRegion() && (tile.question || this.plaza(tile))
        ? choice('tend',tile.question?'Tend':'Decorate',()=>this.tend()) : undefined});
    if (refreshMap) this.map.refresh();
  }

  private contextualAction(actions: readonly GardenAction[]) {
    return (['cultivate','harvest','water'] as const).find(action=>actions.includes(action));
  }

  private tendPlantArtwork(tile:GardenTile) {
    const question=tile.question && BY_ID.get(tile.question.id);
    if (!question) return;
    const action=this.contextualAction(actionEligibility(this.state,question).actions);
    if (action) this.ask(tile,question,action);
  }

  private cooldownCopy(question:GardenQuestion) {
    const remaining=GARDEN.cooldownOtherQuestions-(this.state.progress[question.id]?.retryAttempts?.length ?? 0);
    return `Try ${remaining} other ${remaining===1?'question':'questions'} before retrying this one`;
  }

  private tend(effect?: GardenAction) {
    const tile=this.tiles.get(this.selected)!;
    const question=tile.question && BY_ID.get(tile.question.id);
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
    const status=actionEligibility(this.state,question);
    const displaySpecies=plant.state==='wild'?this.native(tile).variety:plant.variety;
    const actions: GardenChoice[] = [];
    actions.push(choice('plant-seed','Replant',()=>this.confirmReplant(tile,question)));
    const contextual=this.contextualAction(status.actions);
    if (contextual) {
      const label={cultivate:'Cultivate',harvest:'Collect Seeds',water:'Water'}[contextual];
      actions.push(choice(contextual,label,()=>this.ask(tile,question,contextual)));
    }
    if (this.devMode()) {
      actions.push(
        choice('dev-plant-advance','Dev: Advance stage',()=>this.stepOnePlant(question.id,'advance')),
        choice('dev-plant-decrease','Dev: Decrease stage',()=>this.stepOnePlant(question.id,'decrease')),
      );
    }
    const statuses:string[]=[];
    if (status.reason==='cooldown') statuses.push(this.cooldownCopy(question));
    if (status.reason!=='disabled' && this.state.progress[question.id]?.lastActionDay===this.state.day) statuses.push('Already Tended Today');
    if (plant.seedReady) statuses.push('Seeds Ready');
    this.show({id:'tend',title:topic(question.region),
      plantName:gardenSpeciesName(displaySpecies),
      plantDetail:`${question.points} points · ${STATE[plant.state]}`,
      body:status.reason==='disabled'?'Maintenance-free plant':undefined,status:statuses,choices:actions,
      illustration:this.map.plantIllustration(tile),
      onIllustration:contextual?()=>this.tendPlantArtwork(tile):undefined,
      effect,onBack:()=>this.zonePanel(question.region)});
  }

  private confirmReplant(tile:GardenTile,question:GardenQuestion) {
    this.show({id:'replant-confirm',title:'Replant this hex?',body:'The plant here will be replaced. Choose a seed to plant.',
      onBack:()=>this.tend(),choices:[
        choice('continue-replant','Continue',()=>{
          const eligibility=actionEligibility(this.state,question);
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
    const questions=regionTiles.map(tile=>tile.question!).filter(question=>this.state.enabled.includes(question.points));
    const plants=questions.map(question=>this.state.plants[question.id]).filter(Boolean);
    const counts={planted:plants.filter(plant=>plant.state!=='wild').length,
      mature:plants.filter(plant=>plant.state==='mature').length,wilting:plants.filter(plant=>plant.state==='wilting').length};
    const stats=[`Planted: ${counts.planted} / ${questions.length}`,`Mature: ${counts.mature}`,`Need water: ${counts.wilting}`];
    const hero=([['flower',GARDEN_PLANT_SPECIES.flower[0]],['shrub',GARDEN_PLANT_SPECIES.shrub[0]],
      ['tree',GARDEN_PLANT_SPECIES.tree[0]]] as const).map(([kind,fallback])=>{
      const tile=regionTiles.find(item=>item.plant?.kind===kind);
      const theme=themeForRegion(region);
      const species=tile?.plant?.variety ?? fallback;
      const atlasKey=gardenAtlasKey(theme);
      const atlas=this.textures.get(atlasKey);
      // The shipped theme atlases contain the mature map tier; there are no panel-tier frames in
      // the atlas yet, so use that loaded art for the hero specimen instead of an absent key.
      const frame=resolvePlantArtKey('mature','map',plantArtAxis(species,theme),species,
        tile?.question?.id?plantVariantForQuestion(tile.question.id):1,key=>atlas.has(key));
      return frame?{texture:atlasKey,frame,label:gardenSpeciesName(species)}:undefined;
    }).filter((item):item is {texture:string;frame:string;label:string}=>!!item);
    const gardenName=themeForRegion(region)[0].toUpperCase()+themeForRegion(region).slice(1);
    this.show({id:'zone',title:topic(region),subtitle:gardenName,stats,hero,instruction:'Select a plant tile to tend it.',
      onBack:()=>this.closeZone(),choices:[]});
  }

  private chooseSeed(tile: GardenTile,question:GardenQuestion) {
    this.show({id:'planting',title:this.appearance(tile)?.state==='wild'?'Plant a seed':'Replant this hex',
      choices:[
        choice('native',`Native ${gardenSpeciesName(this.native(tile).variety)}`,()=>this.ask(tile,question,'replant')),
        ...this.state.seeds.filter(packet=>packet.points===question.points).map((packet,i)=>
          ({...choice(`seed:${i}`,`${gardenSpeciesName(packet.kind.variety)} ×${packet.count}`,()=>this.ask(tile,question,'replant',packet.kind)),swatch:packet.kind.color})),
        choice('back','Back to plant',()=>this.tend()),
      ],onBack:()=>this.tend()});
  }

  private ask(tile: GardenTile,question:GardenQuestion,action:GardenAction,seedChoice?:PlantKind) {
    if (!actionEligibility(this.state,question).actions.includes(action)) {
      this.tend();
      return;
    }
    const rng=new Rng(crypto.getRandomValues(new Uint32Array(1))[0]);
    const quiz=gardenQuiz(question,this.state.progress[question.id]?.quoteIndex ?? 0,QUESTIONS,rng);
    const caption=quiz.total>1?`${question.points} POINTS · ${question.ref ?? 'Quotation'} · ${quiz.index+1}/${quiz.total}`:`${question.points} POINTS`;
    const closeQuestion=()=>this.zonePanel(question.region);
    const prompt={caption,title:question.q,quote:quiz.prefix,
      body:quiz.prefix?'Choose the next section.':undefined,onBack:closeQuestion};
    const pick=(value:string)=>{
      const correct=value===quiz.answer;
      const result=applyAnswer(this.state,question,correct,QUESTIONS,{action,native:this.native(tile),seed:seedChoice});
      this.reviewedIds.add(question.id);
      this.save();
      if (!correct) {
        if (this.studyIds.has(question.id)) this.map.refresh();
        const retry=action==='water' && this.state.plants[question.id]?.state==='wilting';
        const correctIndex=quiz.choices.indexOf(quiz.answer);
        this.show({...prompt,id:'answer',retryAnswer:retry,onBack:retry?()=>this.tend():closeQuestion,
          body:retry?'Tap the correct answer to retry watering.':prompt.body,
          choices:[choice(`answer:${correctIndex}`,quiz.answer,retry?()=>this.ask(tile,question,'water'):closeQuestion,'good')]});
        return;
      }
      this.render();
      this.tend(result.action);
      if (!result.action) return;
      this.map.act(key(tile),result.action);
      this.sfx(result.action==='water'?'water':'plant');
      this.sfx('correct',.19);
      if (result.unlocked.length) this.notice(`Landscaping unlocked in ${result.unlocked.map(topic).join(', ')}`);
    };
    this.show({...prompt,id:'quiz',choices:quiz.choices.map((option,i)=>choice(`answer:${i}`,option,()=>pick(option)))});
  }

  journal() {
    const plants=this.plants();
    const planted=plants.filter(p=>p.state!=='wild').length;
    const mature=plants.filter(p=>p.state==='mature').length;
    const wilting=plants.filter(p=>p.state==='wilting').length;
    this.show({id:'journal',title:'Garden journal',caption:`${this.profile.name} · DAY ${this.state.day+1}`,
      body:`${planted} planted   ·   ${mature} mature\n${wilting} need water   ·   ${this.state.unlocked.filter(region=>TOPICS.has(region)).length} regions unlocked`,
      choices:[choice('seeds','Seed collection',()=>this.seeds(()=>this.journal())),
        choice('continue','Back to the garden',()=>this.close())]});
  }

  nearby() {
    const here=this.tiles.get(this.selected)!;
    const questions=this.book
      .map(question=>({question,tile:this.questionTiles.get(question.id)!}))
      .filter(({tile})=>tile.territory===here.territory && hexDistance(tile,here)<=3)
      .sort((a,b)=>hexDistance(a.tile,here)-hexDistance(b.tile,here));
    this.show({id:'nearby',title:'Nearby plants',
      body:questions.length?undefined:'Explore the map to find a plant.',
      choices:questions.slice(0,6).map(({question,tile})=>choice(`question:${question.id}`,
        `#${question.id} · ${topic(question.region)} · ${STATE[this.appearance(tile)!.state]}`,()=>{
          this.close();this.selectQuestion(question.id);
        })),
      onBack:()=>this.hud?.openWorldMenu()});
  }

  mapTools() {
    const use=(action:()=>void)=>()=>{this.closeZone();action();};
    const cottage=key(this.world.origin);
    this.show({id:'map-tools',title:'Landscaping & map',choices:[
      choice('edit-paths',this.pathMode?'Finish editing paths':'Edit paths',use(()=>this.setPathMode(!this.pathMode))),
      choice('overview','Whole garden',use(()=>this.map.overview())),
      choice('locate','Find current tile',use(()=>this.map.focus(this.state.position))),
      choice('cottage','View the cottage',use(()=>{this.map.focus(cottage);this.tapTile(cottage);})),
      choice('zoom-in','Zoom in',use(()=>this.map.zoom(1.24))),
      choice('zoom-out','Zoom out',use(()=>this.map.zoom(1/1.24))),
    ],onBack:()=>this.hud?.openWorldMenu()});
  }

  private setPathMode(on:boolean) {
    this.pathMode=on;
    this.pathAnchor=undefined;
    this.map.editPaths(on);
    this.render(false);
    if (on) this.notice('Tap a land edge, or select its two hexes with A.');
  }

  private confirmPathTile(id:string) {
    const first=this.pathAnchor;
    if (!first) {
      this.pathAnchor=id;
      this.map.select(id);
      this.notice('Choose the adjacent hex.');
      return;
    }
    this.pathAnchor=undefined;
    const edge=this.world.edges.find(edge=>edgeKey(edge.a,edge.b)===edgeKey(first,id));
    if (edge) this.editPath(edge);
    else this.notice('Both hexes must share a land edge.');
  }

  private editPath(edge:GardenEdge) {
    if (!this.pathMode) return;
    const regions=[this.tiles.get(edge.a)?.region,this.tiles.get(edge.b)?.region].filter(region=>region!==undefined);
    if (edge.water || edge.stream || !regions.length || regions.some(region=>!this.state.unlocked.includes(region))) {
      this.notice('Choose a land edge in a completed region.');
      return;
    }
    const id=edgeKey(edge.a,edge.b);
    const placed=!this.pathKeys.delete(id);
    if (placed) this.pathKeys.add(id);
    this.state.paths=[...this.pathKeys];
    this.save();
    this.map.setPath(id,placed);
    this.notice(placed?'Path placed':'Path removed');
  }
  tools() { this.sfx('open',.16); this.settings(); }
  private settings(keep=false) {
    const devMode=this.devMode();
    this.show({id:'settings',title:'Settings',choices:[
      choice('config','Config',()=>this.config()),
      choice('import-layout','Import map',()=>this.chooseGardenLayout()),
      choice('dev-mode',`Dev mode · ${devMode?'On':'Off'}`,()=>{
        writeShared(`jbqGarden.devMode.${this.profile.id}`,!devMode);
        this.settings(true);
      },devMode?'accent':undefined),
      choice('debug','Debug',()=>this.debugMenu()),
      choice('back','Back to garden',()=>this.close()),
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
    this.show({id:'debug',title:'Debug',choices:[...entries.map(entry=>choice(entry.id,entry.label,()=>{
      writeShared(`jbqGarden.debugControl.${this.profile.id}`,entry.id);this.debugMenu(true);
    },entry.id===active?'accent':undefined)),choice('back','Back to Settings',()=>this.settings())]},keep);
  }
  private config(keep=false) {
    const choices=[
      choice('sound',this.sound.mute?'Sound off':'Sound on',()=>{
        this.sound.setMute(!this.sound.mute);
        writeShared('jbqGarden.soundOn',!this.sound.mute);
        this.config(true);
      }),
    ];
    if (familySync.enabled) choices.push(choice('family','Family sync',()=>{this.close();openFamilySyncPanel();}));
    choices.push(
      ...POINTS.map(points=>{
        const enabled=this.state.enabled.includes(points);
        return choice(`points:${points}`,`${CATEGORIES[points]} · ${points} pt · ${enabled?'On':'Off'}`,()=>{
          setEnabledCategories(this.state,enabled?this.state.enabled.filter(p=>p!==points):[...this.state.enabled,points],QUESTIONS);
          this.refreshStudyIds();
          this.save();this.render();this.config(true);
        },enabled?'accent':undefined);
      }),
      ...([['week','Weekly Focus'],['month','Monthly Focus'],['off','Off']] as const).map(([mode,label])=>
        choice(`focus-${mode}`,this.focusMode===mode?`${label} ✓`:label,()=>{
          this.focusMode=mode;
          writeShared(`jbqGarden.focus.${this.profile.id}`,mode);
          this.refreshStudyIds();
          this.render();this.config(true);
        },this.focusMode===mode?'accent':undefined)),
    );
    choices.push(choice('back','Back to Settings',()=>this.settings()));
    this.show({id:'config',title:'Config',body:'Disabled categories turn into maintenance-free plants.',choices},keep);
  }
  private devMode() { return readShared(`jbqGarden.devMode.${this.profile.id}`,false); }
  /** Controls rendered in the HUD's map chrome while the plant dock is closed. */
  mapDevChoices():GardenChoice[] {
    if (!this.devMode()) return [];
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
            choice('back','Back to settings',()=>this.settings()),
          ]});
          return;
        }
        this.show({id:'import-confirm',title:'Reshape this island?',
          body:`The land will be reshaped. Your plants and question progress will stay. ${prepared.dropped} question${prepared.dropped===1?'':'s'} from this garden will be removed.`,
          choices:[
            choice('confirm-import','Import layout',()=>{
              if (this.refreshProfile()) return;
              if (!writeGarden(this.profile.id,prepared.state,prepared.layout)) {
                this.show({id:'import-error',title:'Layout not imported',body:'This garden could not be saved on this device.',choices:[
                  choice('back','Back to settings',()=>this.settings()),
                ]});
                return;
              }
              this.leaving=true;
              this.scene.restart({profile:this.profile});
            },'good'),
            choice('cancel-import','Cancel',()=>this.settings()),
          ]});
      }).catch(()=>this.show({id:'import-error',title:'Layout not imported',body:'That file could not be opened. Choose a garden layout JSON file.',choices:[
        choice('try-again','Choose another file',()=>this.chooseGardenLayout()),
        choice('back','Back to settings',()=>this.settings()),
      ]}));
    },{once:true});
    input.click();
  }
  seeds(back=()=>this.close()) {
    const seeds=this.state.seeds;
    this.show({id:'seeds',title:'Seed collection',
      body:seeds.length?'Plant seeds at another question of the same point value.':'Water mature plants on separate days, then harvest when seeds are ready.',
      choices:[...seeds.map((packet,i)=>({id:`seed:${i}`,label:`${packet.count} × ${gardenSpeciesName(packet.kind.variety)} · ${CATEGORIES[packet.points]}`,swatch:packet.kind.color})),
        choice('back','Back',back)],onBack:back});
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
    return new Set(this.state.unlocked.map(region=>TOPICS.get(region) ?? LEGACY_REWARDS.get(region)));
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
    this.focusCursor=undefined;
    const mode=this.focusMode;
    this.studyIds.clear();
    if (mode==='off') return;
    for (const points of this.state.enabled) {
      const {from,to}=jbqRange(points,mode,this.studyDate);
      for (const q of this.book) if (q.points===points && q.id>=from && q.id<=to) this.studyIds.add(q.id);
    }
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
    const summary=catchUpGarden(this.state,today(),QUESTIONS);
    if (summary.advanced) {this.save();this.render();this.showDay(summary);}
    else if (studyChanged) this.render();
  }
  nextDay() {
    this.updateStudy();
    const days=catchUpGarden(this.state,today(),QUESTIONS);
    const extra=advanceGardenDay(this.state,this.state.realDate,QUESTIONS);
    this.save();this.render();
    this.showDay({...extra,advanced:days.advanced+extra.advanced,wilted:[...days.wilted,...extra.wilted]});
  }
  private showDay(summary:DaySummary) {
    if (summary.advanced) this.sfx('day',.22);
    this.pulseWater=false;
    this.waterCursor=undefined;
    const needs=this.wiltedQuestions().length;
    const done=()=>{
      this.pulseWater=needs>0;
      this.render(false);
      this.close();
    };
    this.show({id:'day',title:`Garden day ${summary.toDay+1}`,
      caption:summary.advanced>1?`${summary.advanced} DAYS PASSED`:summary.advanced?'A NEW DAY':'GARDEN STATUS',
      body:needs?`${needs} ${needs===1?'plant needs':'plants need'} water.`:'No plants need watering.',
      onBack:done,choices:[choice('continue','Back to the garden',done,'accent')]});
  }
}
