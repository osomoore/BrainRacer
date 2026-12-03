import Phaser from 'phaser';
import type { DeviceAction, DeviceInput } from '../../shared/input/deviceInput';
import { getProfile, resolveActiveProfileId, type PlayerProfile } from '../../shared/profiles';
import { readShared, writeShared } from '../../shared/storage';
import { isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { jbqToday, localDateString } from '../../src/challenge/jbqScope';
import { GARDEN } from '../../src/config/gardenConfig';
import { Rng } from '../../src/core/rng';
import rawQuestions from '../../src/data/jbq.json';
import { JBQ_GARDEN_TOPICS, LEGACY_JBQ_GARDEN_TOPICS, LEGACY_JBQ_GARDEN_TOPIC_RANGES } from '../../src/data/jbqGardenTopics';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { DECORATIONS } from './art';
import { GardenHudScene, type GardenChoice, type GardenPanel } from './GardenHudScene';
import { paletteForRegion } from './palette';
import { PhaserGardenMap } from './phaserMap';
import { gardenQuiz, type GardenQuestion } from './questions';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden, effectivePlantFor,
  setEnabledCategories, unlockCompletedRegions, type DaySummary, type GardenAction, type GardenState, type PlantKind,
} from './rules';
import { GARDEN_PLAYERS_KEY, readGarden, readGardenEditTime, writeGarden } from './storage';
import { currentWeekNewQuestions, findGardenRoute, generateGardenWorld, hexDistance,
  type GardenEdge, type GardenRouteStep, type GardenTile, type GardenWorld, type Hex } from './world';

const POINTS = [10, 20, 30] as const;
const CATEGORIES = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' };
const STATE = { wild: 'Wild', seedling: 'Seedling', young: 'Young', wilting: 'Wilting', mature: 'Mature' };
// Legacy saves stored an index into the original Garden bloom palette.
const LEGACY_COLORS = [0xdb6977, 0xebae53, 0xb78bd7, 0xf7df8d, 0xed9572, 0xe9b0cb, 0xc3d96a, 0xa1cbd4];
const QUESTIONS = rawQuestions as GardenQuestion[];
const BY_ID = new Map(QUESTIONS.map(question => [question.id, question]));
const TOPICS = new Map(Object.keys(JBQ_GARDEN_TOPICS).map((id,i)=>[id,DECORATIONS[i % DECORATIONS.length]]));
const LEGACY_REWARDS = new Map(Object.keys(LEGACY_JBQ_GARDEN_TOPICS).map((id,i)=>[`legacy:${id}`,DECORATIONS[i % DECORATIONS.length]]));
const SOUNDS = { open: 'sfx/select', plant: 'sfx/rustle', water: 'sfx/splash', correct: 'sfx/sparkle', day: 'sting/unlock' } as const;
const key = ({q,r}: Hex) => `${q},${r}`;
const edgeKey = (a: string,b: string) => a < b ? `${a}|${b}` : `${b}|${a}`;
const topic = (id: string) => JBQ_GARDEN_TOPICS[id] ?? id;
const today = () => localDateString(new Date());
const choice = (id:string,label:string,action:()=>void,tone?:GardenChoice['tone']):GardenChoice => ({id,label,action,tone});

export class GardenPlayScene extends Phaser.Scene {
  private profile!: PlayerProfile;
  private state!: GardenState;
  private world!: GardenWorld;
  private tiles = new Map<string,GardenTile>();
  private edges = new Map<string,GardenEdge[]>();
  private pathKeys = new Set<string>();
  private closedPathKeys = new Set<string>();
  private studyIds = new Set<number>();
  private studyDate = '';
  private studyCursor = 0;
  private map!: PhaserGardenMap;
  private hud?: GardenHudScene;
  private selected = '';
  private moving = false;
  private paths = false;
  private pathAnchor = '';
  private editTime?: number;
  private entering?: DaySummary;
  private leaving = false;
  private migratedLayout = false;

  constructor(private readonly devices: DeviceInput) { super('GardenPlay'); }

  preload() {
    for (const [id,file] of Object.entries(SOUNDS)) this.load.audio(`garden-${id}`,`audio/workshop/${file}.ogg`);
  }

  create({profile}: {profile: PlayerProfile}) {
    this.profile=profile;
    this.leaving=false;
    this.hud=undefined;
    this.moving=false;
    this.paths=false;
    this.pathAnchor='';
    this.studyCursor=0;
    this.edges.clear();
    const saved=readGarden(profile.id);
    const existing=saved?.edition==='phaser' ? saved : undefined;
    this.editTime=readGardenEditTime(profile.id);
    const seed=existing?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
    this.state=existing ?? {...createGarden(seed,today(),POINTS,QUESTIONS),edition:'phaser'};
    for (const plant of Object.values(this.state.plants)) {
      if (plant.state!=='wild') plant.kind.color=LEGACY_COLORS[plant.kind.color] ?? plant.kind.color;
    }
    for (const seed of this.state.seeds) seed.kind.color=LEGACY_COLORS[seed.kind.color] ?? seed.kind.color;
    this.studyDate=jbqToday();
    this.world=generateGardenWorld({seed,questions:QUESTIONS,schedule:JBQ_SCHEDULE,date:new Date(`${this.studyDate}T12:00:00`)});
    this.tiles=new Map(this.world.tiles.map(tile=>[key(tile),tile]));
    this.studyIds=new Set(this.world.newQuestionIds);
    this.migratedLayout=!!existing && existing.worldLayout!=='regional';
    if (this.migratedLayout) this.migrateLayout();
    this.state.worldLayout='regional';
    if (!existing || !this.tiles.has(this.state.position)) this.state.position=key(this.world.origin);
    this.selected=this.state.position;
    this.entering=catchUpGarden(this.state,today(),QUESTIONS);
    for (const edge of this.world.edges) {
      for (const k of [edge.a,edge.b]) {
        const list=this.edges.get(k) ?? [];
        list.push(edge);
        this.edges.set(k,list);
      }
    }
    this.pathKeys=new Set(this.state.paths);
    this.closedPathKeys=new Set(this.state.closedPaths);
    this.map=new PhaserGardenMap(this,this.world,{
      seed,start:this.state.position,
      plant:tile=>this.appearance(tile),
      decoration:tile=>this.state.decorations[key(tile)],
      isPlaza:tile=>this.plaza(tile),
      isCurrent:tile=>!!tile.question && this.studyIds.has(tile.question.id),
      hasPath:edge=>this.hasPath(edge),
      onSelect:id=>this.selectTile(id),
      onEdge:edge=>this.editEdge(edge),
      blocked:()=>!!this.hud?.modal || this.moving || isAdminPanelOpen(),
    });
    this.sound.setMute(!readShared('jbqGarden.soundOn',true));
    this.scene.launch('GardenHud',{play:this});
    const resize=()=>this.map.resize(this.scale.width,this.scale.height);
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
    if (this.entering?.advanced) this.showDay(this.entering);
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

  private handle(action: DeviceAction) {
    if (!this.hud || this.leaving || isAdminPanelOpen()) return;
    if (this.hud.modal || this.hud.tending && action !== 'menu' && action !== 'leftFace' && action !== 'topFace') {
      this.hud.handle(action);
      return;
    }
    switch (action) {
      case 'menu': this.tools(); break;
      case 'back': if (this.paths) this.setPaths(false); else this.tools(); break;
      case 'leftFace': this.nearby(); break;
      case 'topFace': this.weekly(); break;
      case 'confirm': {
        if (this.moving) break;
        const target=this.map.aimed();
        if (!this.paths) { this.selectTile(target); break; }
        if (!this.pathAnchor) {
          this.pathAnchor=target;
          this.map.select(target);
          this.notice('Choose the adjacent hex.');
          break;
        }
        const anchor=this.pathAnchor;
        this.pathAnchor='';
        const edge=(this.edges.get(anchor) ?? []).find(edge=>edgeKey(edge.a,edge.b)===edgeKey(anchor,target));
        if (edge) this.editEdge(edge);
        else this.notice('Both hexes must share a land edge.');
        break;
      }
      default: if (!this.moving) this.map.aim(action);
    }
  }

  private chooseScene(profile?:PlayerProfile) {
    if (this.leaving) return;
    this.leaving=true;
    this.scene.stop('GardenHud');
    if (profile) this.scene.restart({profile});
    else this.scene.start('GardenProfiles');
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
  private appearance(tile:GardenTile) {
    if (!tile.question) return undefined;
    const plant=effectivePlantFor(this.state,tile.question);
    if (!plant) return undefined;
    const kind=this.state.enabled.includes(tile.question.points)?plant.kind:this.native(tile);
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
  private canWalk(tile:GardenTile) {
    return tile.kind!=='decoration' || this.plaza(tile);
  }
  private neighbors(from:string) {
    return (this.edges.get(from) ?? []).filter(edge=>!edge.water || edge.bridge).map(edge=>edge.a===from?edge.b:edge.a);
  }
  private routeTo(tile:GardenTile) {
    const from=this.tiles.get(this.state.position)!;
    return findGardenRoute(this.world,from,tile,cell=>this.canWalk(cell),edge=>this.hasPath(edge));
  }
  private move(route:GardenRouteStep[], done:()=>void=()=>{}) {
    this.moving=true;
    this.render(false);
    this.map.move(route,()=>{
      if (this.leaving) return;
      this.state.position=key(route[route.length-1]);
      this.moving=false;
      this.save();
      this.render();
      done();
    });
  }
  private selectTile(id:string, show=true) {
    const tile=this.tiles.get(id);
    if (!tile || this.moving || this.leaving || this.hud?.modal) return;
    this.selected=id;
    this.map.select(id);
    const route=this.routeTo(tile);
    if (!route) {
      this.close();
      this.notice(this.canWalk(tile)?'Use a bridge to cross the river.':'Complete this region to decorate its plaza.');
      this.render(false);
      return;
    }
    const then=()=>{if(show && !this.hud?.modal)this.tend();};
    if (route.length>1) {
      this.close();
      this.move(route,then);
      if (this.moving && show && tile.question) this.tend();
      return;
    }
    this.render(false);
    then();
  }

  private render(refreshMap=true) {
    const tile=this.tiles.get(this.selected)!;
    const area=tile.region?topic(tile.region):'Garden cottage';
    this.hud?.setInfo({name:this.profile.name,day:this.state.day+1,area,pathMode:this.paths,
      action:!this.moving && !this.paths && this.state.position===this.selected && (tile.question || this.plaza(tile))
        ? choice('tend',tile.question?'Tend':'Decorate',()=>this.tend()) : undefined});
    if (refreshMap) this.map.refresh();
  }

  private tend(effect?: GardenAction) {
    const tile=this.tiles.get(this.selected)!;
    const question=tile.question && BY_ID.get(tile.question.id);
    if (this.paths) return;
    if (!question) {
      if (this.plaza(tile)) this.decorate(tile);
      return;
    }
    const plant=this.appearance(tile);
    if (!plant) return;
    const status=actionEligibility(this.state,question);
    const actions: GardenChoice[] = [];
    if (!this.moving && this.state.position===this.selected) {
      if (status.actions.includes('cultivate')) actions.push(choice('cultivate','Cultivate',()=>this.ask(tile,question,'cultivate')));
      if (plant.state==='wild' && status.actions.includes('replant')) actions.push(choice('plant-seed','Plant Seed',()=>this.chooseSeed(tile,question)));
      if (status.actions.includes('water')) actions.push(choice('water','Water',()=>this.ask(tile,question,'water')));
      if (status.actions.includes('harvest')) actions.push(choice('harvest','Harvest',()=>this.ask(tile,question,'harvest')));
    }
    const attemptsLeft=GARDEN.cooldownOtherQuestions-(this.state.progress[question.id]?.retryAttempts?.length ?? 0);
    const detail=this.moving?'Walking…':status.reason==='cooldown'?`Answer ${attemptsLeft} more ${attemptsLeft===1?'question':'questions'} at other plants first.`:
      status.reason==='disabled'?'Maintenance-free plant':status.reason==='already-acted-today'?'Tended today':undefined;
    this.show({id:'tend',title:topic(question.region),caption:`${STATE[plant.state]} · ${question.points} points`,
      body:detail ?? (plant.seedReady?'Seeds ready':undefined),choices:actions,
      illustration:this.map.plantIllustration(tile),effect});
  }

  private chooseSeed(tile: GardenTile,question:GardenQuestion) {
    this.show({id:'planting',title:this.appearance(tile)?.state==='wild'?'Plant a seed':'Replant this hex',
      choices:[
        choice('native',`Native ${this.native(tile).variety}`,()=>this.ask(tile,question,'replant')),
        ...this.state.seeds.filter(packet=>packet.points===question.points).map((packet,i)=>
          ({...choice(`seed:${i}`,`${packet.kind.variety} ×${packet.count}`,()=>this.ask(tile,question,'replant',packet.kind)),swatch:packet.kind.color})),
        choice('back','Back to plant',()=>this.tend()),
      ],onBack:()=>this.tend()});
  }

  private ask(tile: GardenTile,question:GardenQuestion,action:GardenAction,seedChoice?:PlantKind) {
    if (this.moving || this.state.position!==key(tile) || !actionEligibility(this.state,question).actions.includes(action)) {
      this.tend();
      return;
    }
    const rng=new Rng(crypto.getRandomValues(new Uint32Array(1))[0]);
    const quiz=gardenQuiz(question,this.state.progress[question.id]?.quoteIndex ?? 0,QUESTIONS,rng);
    const caption=quiz.total>1?`${question.points} POINTS · ${question.ref ?? 'Quotation'} · ${quiz.index+1}/${quiz.total}`:`${question.points} POINTS`;
    const pick=(value:string)=>{
      const correct=value===quiz.answer;
      const result=applyAnswer(this.state,question,correct,QUESTIONS,{action,native:this.native(tile),seed:seedChoice});
      this.save();
      if (!correct) {
        this.show({id:'answer',title:'Try another plant first',caption:'THE CORRECT ANSWER',
          body:`Come back after answering questions at ${GARDEN.cooldownOtherQuestions} other plants.`,
          onBack:()=>this.tend(),
          choices:[{id:'correct-answer',label:quiz.answer,tone:'good'},choice('continue','Back to the garden',()=>this.tend())]});
        return;
      }
      this.render();
      this.tend(result.action);
      if (!result.action) return;
      this.sfx(result.action==='water'?'water':'plant');
      this.sfx('correct',.19);
      this.map.act(key(tile),result.action);
      if (result.unlocked.length) this.notice(`Landscaping unlocked in ${result.unlocked.map(topic).join(', ')}`);
    };
    this.show({id:'quiz',caption,title:question.q,quote:quiz.prefix,
      body:quiz.prefix?'Choose the next section.':undefined,
      choices:quiz.choices.map((option,i)=>choice(`answer:${i}`,option,()=>pick(option))),onBack:()=>this.tend()});
  }

  nearby() {
    if (this.moving) return;
    const here=this.tiles.get(this.state.position)!;
    const nearby=[this.state.position,...this.neighbors(this.state.position)].filter(id=>this.tiles.get(id)?.question);
    if (nearby.length<3) {
      const next=this.world.tiles.filter(tile=>tile.question && tile.territory===here.territory
        && !nearby.includes(key(tile)) && hexDistance(tile,here)<=3)
        .sort((a,b)=>hexDistance(a,here)-hexDistance(b,here));
      nearby.push(...next.slice(0,3-nearby.length).map(key));
    }
    const choices=nearby.flatMap(id=>{
      const tile=this.tiles.get(id)!;
      const question=tile.question;
      const plant=this.appearance(tile);
      if (!question || !plant) return [];
      return [choice(`question:${question.id}`,`${topic(question.region)} · ${question.points} pt · ${STATE[plant.state]}`,()=>{
        this.close();this.map.focus(id);this.selectTile(id);
      })];
    });
    this.show({id:'nearby',title:'Nearby plants',body:choices.length?undefined:'Explore the map to find a plant.',choices});
  }
  weekly() {
    if (this.moving) return;
    this.close();
    const all=this.world.tiles.filter(tile=>tile.question && this.studyIds.has(tile.question.id));
    const enabled=all.filter(tile=>this.state.enabled.includes(tile.question!.points));
    const current=this.tiles.get(this.state.position)!;
    const tiles=(enabled.length?enabled:all).sort((a,b)=>hexDistance(a,current)-hexDistance(b,current));
    if (!tiles.length) {this.notice('Choose any plant to review.');return;}
    const target=tiles[this.studyCursor++%tiles.length];
    this.map.focus(key(target));
    this.selectTile(key(target),false);
    this.notice(`Study hexes · ${topic(target.question!.region)}`);
  }
  journal() {
    const plants=this.plants();
    const planted=plants.filter(p=>p.state!=='wild').length;
    const mature=plants.filter(p=>p.state==='mature').length;
    const wilting=plants.filter(p=>p.state==='wilting').length;
    this.show({id:'journal',title:'Garden journal',caption:`${this.profile.name} · DAY ${this.state.day+1}`,
      body:`${planted} planted   ·   ${mature} mature\n${wilting} need water   ·   ${this.state.unlocked.filter(region=>TOPICS.has(region)).length} regions unlocked`,
      choices:[choice('seeds','Seed collection',()=>this.seeds()),choice('continue','Back to the garden',()=>this.close())]});
  }
  tools() {
    const tile=this.tiles.get(this.selected);
    const question=tile?.question && BY_ID.get(tile.question.id);
    const replant=tile && question && this.selected===this.state.position && !this.moving
      && this.appearance(tile)?.state!=='wild' && actionEligibility(this.state,question).actions.includes('replant')
      ? [choice('replant','Replant this hex',()=>this.chooseSeed(tile,question))] : [];
    this.sfx('open',.16);
    this.show({id:'tools',title:'Garden tools',choices:[
      choice('resume','Resume garden',()=>this.close()),
      choice('next-day','Next day',()=>this.nextDay()),
      choice('categories','Study categories',()=>this.categories()),
      choice('journal','Garden journal',()=>this.journal()),
      choice('landscaping','Landscaping & map',()=>this.landscaping()),
      choice('profiles','Profiles & settings',()=>this.settings()),
      ...replant,
    ]});
  }
  private settings() {
    const choices=[
      choice('switch-profile','Switch profile',()=>this.chooseScene()),
      choice('sound',this.sound.mute?'Sound off':'Sound on',()=>{
        this.sound.setMute(!this.sound.mute);
        writeShared('jbqGarden.soundOn',!this.sound.mute);
        this.settings();
      }),
    ];
    if (familySync.enabled) choices.push(choice('family','Family sync',()=>{this.close();openFamilySyncPanel();}));
    choices.push(choice('games','All games',()=>location.assign('./')),choice('back','Garden tools',()=>this.tools()));
    this.show({id:'settings',title:'Profiles & settings',choices});
  }
  private landscaping() {
    const camera=(act:()=>void)=>()=>{this.close();act();};
    this.show({id:'landscaping',title:'Landscaping & map',choices:[
      choice('edit-paths',this.paths?'Finish editing paths':'Edit paths',camera(()=>this.setPaths(!this.paths))),
      choice('overview','Whole garden',camera(()=>this.map.overview())),
      choice('locate','Find gardener',camera(()=>this.lookAt(this.state.position))),
      choice('cottage','View the cottage',camera(()=>this.lookAt('0,0'))),
      choice('zoom-in','Zoom in',camera(()=>this.map.zoom(1.24))),
      choice('zoom-out','Zoom out',camera(()=>this.map.zoom(1/1.24))),
      choice('back','Garden tools',()=>this.tools()),
    ]});
  }
  private lookAt(id:string) {
    this.selected=id;
    this.map.focus(id);
    this.map.select(id);
    this.render(false);
  }
  private categories(keep=false) {
    this.show({id:'categories',title:'Study categories',body:'Disabled categories turn into maintenance-free plants.',
      choices:[...POINTS.map(points=>{
        const enabled=this.state.enabled.includes(points);
        return choice(`points:${points}`,`${CATEGORIES[points]} · ${points} pt · ${enabled?'On':'Off'}`,()=>{
          setEnabledCategories(this.state,enabled?this.state.enabled.filter(p=>p!==points):[...this.state.enabled,points],QUESTIONS);
          this.save();this.render();this.categories(true);
        },enabled?'accent':undefined);
      }),choice('back','Garden tools',()=>this.tools())]},keep);
  }
  private seeds(page=0) {
    const seeds=this.state.seeds;
    const pageSize=5;
    const first=page*pageSize;
    this.show({id:'seeds',title:'Seed collection',caption:seeds.length>pageSize?`${page+1} / ${Math.ceil(seeds.length/pageSize)}`:undefined,
      body:seeds.length?'Plant seeds at another question of the same point value.':'Water mature plants on separate days, then harvest when seeds are ready.',
      choices:[...seeds.slice(first,first+pageSize).map((packet,i)=>({id:`seed:${first+i}`,label:`${packet.count} × ${packet.kind.variety} · ${CATEGORIES[packet.points]}`,swatch:packet.kind.color})),
        ...(page>0?[choice('previous','Previous seeds',()=>this.seeds(page-1))]:[]),
        ...(first+pageSize<seeds.length?[choice('next','More seeds',()=>this.seeds(page+1))]:[]),
        choice('back','Back to the journal',()=>this.journal())]});
  }
  private setPaths(on:boolean) {
    this.paths=on;this.pathAnchor='';this.map.editPaths(on);this.render(false);
    if (on) this.notice('Tap a land edge, or select its two hexes with A.');
  }
  private hasPath(edge:GardenEdge) {
    const id=edgeKey(edge.a,edge.b);
    return this.pathKeys.has(id) || !!edge.walkway && !this.closedPathKeys.has(id);
  }
  private editEdge(edge:GardenEdge) {
    if (!this.paths || this.moving) return;
    const regions=[edge.a,edge.b].map(id=>this.tiles.get(id)?.region).filter((region):region is string=>!!region);
    if (edge.water || edge.stream || !regions.length || regions.some(region=>!this.state.unlocked.includes(region))) {
      this.notice('Choose a land edge in a completed region.');
      return;
    }
    const id=edgeKey(edge.a,edge.b);
    const removed=this.hasPath(edge);
    if (removed) {
      this.pathKeys.delete(id);
      if (edge.walkway) this.closedPathKeys.add(id);
    } else {
      this.closedPathKeys.delete(id);
      if (!edge.walkway) this.pathKeys.add(id);
    }
    this.state.paths=[...this.pathKeys];
    this.state.closedPaths=[...this.closedPathKeys];
    this.save();this.render();
    this.notice(removed?'Path removed':'Path placed');
  }
  private decorate(tile:GardenTile) {
    const unlocked=new Set(this.state.unlocked.map(region=>TOPICS.get(region) ?? LEGACY_REWARDS.get(region)));
    const set=(value?:string)=>{
      if (value) this.state.decorations[key(tile)]=value;
      else delete this.state.decorations[key(tile)];
      this.save();this.close();this.render();this.sfx('plant');
    };
    this.show({id:'decorate',title:'Decorate this space',choices:[
      ...DECORATIONS.filter(item=>unlocked.has(item)).map(item=>choice(item,item,()=>set(item))),
      ...(this.state.decorations[key(tile)]?[choice('remove','Remove decoration',()=>set())]:[]),
    ]});
  }
  private updateStudy() {
    const date=jbqToday();
    if (date===this.studyDate) return;
    this.studyDate=date;
    this.studyCursor=0;
    this.studyIds=new Set(currentWeekNewQuestions(QUESTIONS,JBQ_SCHEDULE,new Date(`${date}T12:00:00`)).map(question=>question.id));
  }
  private checkDate() {
    if (!this.hud || this.hud.modal || this.moving || this.leaving) return;
    this.updateStudy();
    const summary=catchUpGarden(this.state,today(),QUESTIONS);
    if (summary.advanced) {this.save();this.render();this.showDay(summary);}
  }
  private nextDay() {
    if (this.moving) return;
    this.updateStudy();
    const days=catchUpGarden(this.state,today(),QUESTIONS);
    const extra=advanceGardenDay(this.state,this.state.realDate,QUESTIONS);
    this.save();this.render();
    this.showDay({...extra,advanced:days.advanced+extra.advanced,wilted:[...days.wilted,...extra.wilted]});
  }
  private showDay(summary:DaySummary) {
    this.sfx('day',.22);
    const needs=summary.wilted.length;
    this.show({id:'day',title:`Garden day ${summary.toDay+1}`,caption:summary.advanced>1?`${summary.advanced} DAYS PASSED`:'A NEW DAY',
      body:needs?`${needs} ${needs===1?'plant needs':'plants need'} water.`:'No plants wilted overnight.',
      choices:[choice('continue','Back to the garden',()=>this.close(), 'accent')]});
  }
}
