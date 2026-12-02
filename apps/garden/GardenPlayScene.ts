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
import { JBQ_GARDEN_TOPICS } from '../../src/data/jbqGardenTopics';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { DECORATIONS } from './art';
import { GardenHudScene, type GardenChoice, type GardenPanel } from './GardenHudScene';
import { PhaserGardenMap } from './phaserMap';
import { gardenQuiz, type GardenQuestion } from './questions';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden, effectivePlantFor,
  recordQuestionVisited, setEnabledCategories, type DaySummary, type GardenAction, type GardenState, type PlantKind,
} from './rules';
import { GARDEN_PLAYERS_KEY, readGarden, readGardenEditTime, writeGarden } from './storage';
import { currentWeekNewQuestions, findGardenRoute, generateGardenWorld, hexDistance,
  type GardenEdge, type GardenTile, type GardenWorld, type Hex } from './world';

const POINTS = [10, 20, 30] as const;
const CATEGORIES = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' };
const STATE = { wild: 'Wild', seedling: 'Seedling', young: 'Young', wilting: 'Wilting', mature: 'Mature' };
const COLOR = ['Rose', 'Gold', 'Lilac', 'Cream', 'Peach', 'Pink', 'Lime', 'Blue'];
const QUESTIONS = rawQuestions as GardenQuestion[];
const BY_ID = new Map(QUESTIONS.map(question => [question.id, question]));
const TOPICS = new Map(Object.keys(JBQ_GARDEN_TOPICS).map((id,i)=>[id,DECORATIONS[i % DECORATIONS.length]]));
const SOUNDS = { open: 'sfx/select', plant: 'sfx/rustle', water: 'sfx/splash', correct: 'sfx/sparkle', day: 'sting/unlock' } as const;
const key = ({q,r}: Hex) => `${q},${r}`;
const edgeKey = (a: string,b: string) => a < b ? `${a}|${b}` : `${b}|${a}`;
const topic = (id: string) => JBQ_GARDEN_TOPICS[id] ?? id;
const today = () => localDateString(new Date());
const colorName = (index:number) => COLOR[index % COLOR.length] ?? 'Mixed';
const choice = (id:string,label:string,action:()=>void,tone?:GardenChoice['tone']):GardenChoice => ({id,label,action,tone});

export class GardenPlayScene extends Phaser.Scene {
  private profile!: PlayerProfile;
  private state!: GardenState;
  private world!: GardenWorld;
  private tiles = new Map<string,GardenTile>();
  private edges = new Map<string,GardenEdge[]>();
  private pathKeys = new Set<string>();
  private studyIds = new Set<number>();
  private studyDate = '';
  private studyCursor = 0;
  private map!: PhaserGardenMap;
  private hud?: GardenHudScene;
  private start = '';
  private selected = '';
  private moving = false;
  private paths = false;
  private pathAnchor = '';
  private editTime?: number;
  private entering?: DaySummary;
  private leaving = false;
  private cooldown?: Phaser.Time.TimerEvent;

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
    this.cooldown=undefined;
    const saved=readGarden(profile.id);
    const existing=saved?.edition==='phaser' ? saved : undefined;
    this.editTime=readGardenEditTime(profile.id);
    const seed=existing?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
    this.state=existing ?? {...createGarden(seed,today(),POINTS,QUESTIONS),edition:'phaser'};
    this.studyDate=jbqToday();
    this.world=generateGardenWorld({seed,questions:QUESTIONS,schedule:JBQ_SCHEDULE,date:new Date(`${this.studyDate}T12:00:00`)});
    this.tiles=new Map(this.world.tiles.map(tile=>[key(tile),tile]));
    this.studyIds=new Set(this.world.newQuestionIds);
    this.start=key(this.world.origin);
    if (!existing || !this.tiles.has(this.state.position)) this.state.position=this.start;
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
    if (!existing) {
      for (const tile of this.world.tiles) {
        if (tile.kind!=='entry') continue;
        for (const edge of (this.edges.get(key(tile)) ?? []).filter(edge=>!edge.water && !edge.stream).slice(0,2)) {
          this.pathKeys.add(edgeKey(edge.a,edge.b));
        }
      }
      this.state.paths=[...this.pathKeys];
    }
    this.map=new PhaserGardenMap(this,this.world,{
      seed,start:this.state.position,
      plant:tile=>this.appearance(tile),
      decoration:tile=>this.state.decorations[key(tile)],
      isPlaza:tile=>this.plaza(tile),
      isCurrent:tile=>!!tile.question && this.studyIds.has(tile.question.id),
      hasPath:edge=>this.pathKeys.has(edgeKey(edge.a,edge.b)),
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

  readyHud(hud:GardenHudScene) {
    this.hud=hud;
    this.render();
    if (this.entering?.advanced) { this.save(); this.showDay(this.entering); }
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
      hud:this.hud?.snapshot() };
  }

  private handle(action: DeviceAction) {
    if (!this.hud || this.leaving || isAdminPanelOpen()) return;
    if (this.hud.modal) { this.hud.handle(action); return; }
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
    const seedReady=plant.state==='mature' && plant.matureCareCount>=GARDEN.matureWateringsForSeed-1;
    return {state:plant.state,wiltedFrom:plant.wiltedFrom,seedReady,...kind};
  }
  private native(tile:GardenTile) {return {variety:tile.plant?.variety ?? 'wildflower',color:tile.plant?.color ?? 0};}
  private plaza(tile:GardenTile) {
    return tile.kind==='decoration' && !!tile.region && this.state.unlocked.includes(tile.region);
  }
  private canWalk(tile:GardenTile) {
    return tile.kind==='decoration' ? this.plaza(tile) : !tile.question || this.appearance(tile)?.state!=='wild';
  }
  private canExpand(tile:GardenTile) {
    if (!tile.question) return this.canWalk(tile);
    const plant=this.appearance(tile);
    return !!plant && plant.state!=='wild' && plant.state!=='wilting';
  }
  private neighbors(from:string) {
    return (this.edges.get(from) ?? []).filter(edge=>!edge.water || edge.bridge).map(edge=>edge.a===from?edge.b:edge.a);
  }
  private routeTo(tile:GardenTile) {
    const from=this.tiles.get(this.state.position)!;
    const route=(goal:GardenTile)=>findGardenRoute(this.world,from,goal,cell=>this.canWalk(cell),
      (a,b)=>this.pathKeys.has(edgeKey(key(a),key(b))) ? .77 : 1);
    if (this.canWalk(tile)) return route(tile);
    if (!tile.question) return null;
    return this.neighbors(key(tile)).map(id=>this.tiles.get(id)!).filter(cell=>this.canExpand(cell))
      .map(route).filter((path):path is Hex[]=>!!path).sort((a,b)=>a.length-b.length)[0] ?? null;
  }
  private canTend(target:string) {
    return target===this.state.position || this.neighbors(target).includes(this.state.position) && this.canExpand(this.tiles.get(this.state.position)!);
  }
  private move(route:Hex[], done:()=>void=()=>{}) {
    this.moving=true;
    this.render(false);
    this.map.move(route.map(key),()=>{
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
    const then=()=>{if(show && !this.hud?.modal)this.tend();};
    if (!route) { this.notice('Follow planted hexes. Restore wilting plants to open new ground.'); this.render(false); return; }
    if (route.length>1) {this.move(route,then);return;}
    this.render(false);
    then();
  }

  private actions() {
    const tile=this.tiles.get(this.selected)!;
    const question=tile.question && BY_ID.get(tile.question.id);
    if (this.moving || this.paths) return [];
    if (!question) return this.plaza(tile)?[choice('decorate','Decorate',()=>this.decorate(tile))]:[];
    if (!this.canTend(this.selected)) return [];
    const eligible=actionEligibility(this.state,question,Date.now());
    if (!eligible.eligible) return [];
    const action=eligible.action!;
    if (action==='cultivate') return [choice('cultivate','Cultivate',()=>this.chooseSeed(tile,question,action))];
    return [
      choice(action,action==='restore'?'Restore':'Water',()=>this.ask(tile,question,action)),
      choice('replant','Replant',()=>this.chooseSeed(tile,question,'replant')),
    ];
  }
  private render(refreshMap=true) {
    const tile=this.tiles.get(this.selected)!;
    const question=tile.question;
    const plant=this.appearance(tile);
    const area=tile.region?topic(tile.region):'Garden cottage';
    let detail=plant && question ? `${STATE[plant.state]}  ·  ${question.points} points` : undefined;
    this.cooldown?.remove();
    if (question && !this.moving && this.canTend(key(tile))) {
      const status=actionEligibility(this.state,question,Date.now());
      if (status.reason==='cooldown') {
        detail='Try another plant, then come back.';
        const expiry=this.state.progress[question.id]?.cooldownUntilMs ?? 0;
        this.cooldown=this.time.delayedCall(Math.max(80,expiry-Date.now()+30),()=>this.render(false));
      } else if (status.reason==='already-acted-today') detail='Tended today';
      else if (status.reason==='disabled') detail='Maintenance-free plant';
    } else if (this.moving) detail='Walking…';
    const actions=this.actions();
    this.hud?.setInfo({name:this.profile.name,day:this.state.day+1,area,detail,pathMode:this.paths,
      action:actions.length?choice('tend',actions.length===1?actions[0].label:'Tend',()=>this.tend()):undefined});
    if (refreshMap) this.map.refresh();
  }
  private tend() {
    const actions=this.actions();
    if (!actions.length) return;
    const tile=this.tiles.get(this.selected)!;
    const plant=this.appearance(tile);
    this.sfx('open',.18);
    this.show({id:'tend',title:tile.region?topic(tile.region):'Landscaping',
      body:plant && tile.question ? `${STATE[plant.state]}  ·  ${plant.variety}  ·  ${tile.question.points} points` : undefined,
      choices:actions});
  }
  private chooseSeed(tile: GardenTile,question:GardenQuestion,action:GardenAction) {
    this.show({id:'planting',title:action==='replant'?'Choose a replacement':'Choose what to plant',
      choices:[
        choice('native',`Native ${this.native(tile).variety} · random color`,()=>this.ask(tile,question,action)),
        ...this.state.seeds.filter(packet=>packet.points===question.points).map((packet,i)=>
          choice(`seed:${i}`,`${packet.kind.variety} · ${colorName(packet.kind.color)} · ×${packet.count}`,()=>this.ask(tile,question,action,packet.kind))),
      ]});
  }
  private ask(tile: GardenTile,question:GardenQuestion,action:GardenAction,seedChoice?:PlantKind) {
    if (!this.canTend(key(tile)) || !actionEligibility(this.state,question,Date.now()).eligible) {this.close();this.render(false);return;}
    recordQuestionVisited(this.state,question.id,Date.now());
    this.save();
    const rng=new Rng(crypto.getRandomValues(new Uint32Array(1))[0]);
    const quiz=gardenQuiz(question,this.state.progress[question.id]?.quoteIndex ?? 0,QUESTIONS,rng);
    const caption=quiz.total>1?`${question.points} POINTS · ${question.ref ?? 'Quotation'} · ${quiz.index+1}/${quiz.total}`:`${question.points} POINTS`;
    const pick=(value:string)=>{
      const correct=value===quiz.answer;
      const native={...this.native(tile),color:rng.int(0,7)};
      const result=applyAnswer(this.state,question,correct,Date.now(),QUESTIONS,{action:action==='replant'?'replant':undefined,native,seed:seedChoice});
      this.save();
      if (!correct) {
        this.show({id:'answer',title:'Try another plant first',caption:'THE CORRECT ANSWER',
          body:'Come back after visiting other plants.',
          choices:[{id:'correct-answer',label:quiz.answer,tone:'good'},choice('continue','Back to the garden',()=>this.close())]});
        this.render(false);
        return;
      }
      this.close();
      if (!result.action) {this.render(false);return;}
      const target=key(tile);
      const message=result.seedAwarded?'Seed collected.':{
        cultivate:'Seedling planted',replant:'Seedling replanted',water:'Plant watered',restore:'Plant restored',
      }[result.action];
      this.sfx(result.action==='water'||result.action==='restore'?'water':'plant');
      this.sfx('correct',.19);
      this.map.act(target,result.action==='restore'?'water':result.action);
      this.notice(result.unlocked.length?`${message} · Landscaping unlocked in ${result.unlocked.map(topic).join(', ')}`:message);
      if (action==='cultivate' && this.state.position!==target) this.move([this.tiles.get(this.state.position)!,tile]);
      else this.render();
    };
    this.show({id:'quiz',caption,title:question.q,quote:quiz.prefix,
      body:quiz.prefix?'Choose the next section.':undefined,
      choices:quiz.choices.map((option,i)=>choice(`answer:${i}`,option,()=>pick(option)))});
  }

  nearby() {
    if (this.moving) return;
    const choices=[this.state.position,...this.neighbors(this.state.position)].flatMap(id=>{
      const tile=this.tiles.get(id)!;
      const question=tile.question;
      const plant=this.appearance(tile);
      if (!question || !plant) return [];
      return [choice(`question:${question.id}`,`${topic(question.region)} · ${question.points} pt · ${STATE[plant.state]}`,()=>{
        this.close();this.map.focus(id);this.selectTile(id);
      })];
    });
    this.show({id:'nearby',title:'Nearby plants',body:choices.length?undefined:'Explore the next planted hex to find a new patch.',choices});
  }
  weekly() {
    if (this.moving) return;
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
      body:`${planted} planted   ·   ${mature} mature\n${wilting} need water   ·   ${this.state.unlocked.length} regions unlocked`,
      choices:[choice('seeds','Seed collection',()=>this.seeds()),choice('continue','Back to the garden',()=>this.close())]});
  }
  tools() {
    this.sfx('open',.16);
    this.show({id:'tools',title:'Garden tools',choices:[
      choice('resume','Resume garden',()=>this.close()),
      choice('next-day','Next day',()=>this.nextDay()),
      choice('categories','Study categories',()=>this.categories()),
      choice('journal','Garden journal',()=>this.journal()),
      choice('landscaping','Landscaping & map',()=>this.landscaping()),
      choice('profiles','Profiles & settings',()=>this.settings()),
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
          if (!this.canWalk(this.tiles.get(this.state.position)!)) {
            this.selected=this.state.position=this.start;this.map.resetPlayer(this.start);this.map.focus(this.start);this.map.select(this.start);
          }
          this.save();this.render();this.categories(true);
        },enabled?'accent':undefined);
      }),choice('back','Garden tools',()=>this.tools())]},keep);
  }
  private seeds(page=0) {
    const seeds=this.state.seeds;
    const pageSize=5;
    const first=page*pageSize;
    this.show({id:'seeds',title:'Seed collection',caption:seeds.length>pageSize?`${page+1} / ${Math.ceil(seeds.length/pageSize)}`:undefined,
      body:seeds.length?'Plant seeds at another question of the same point value.':'Water a mature plant on two separate days to collect seeds.',
      choices:[...seeds.slice(first,first+pageSize).map((packet,i)=>({id:`seed:${first+i}`,label:`${packet.count} × ${packet.kind.variety} · ${colorName(packet.kind.color)} · ${CATEGORIES[packet.points]}`})),
        ...(page>0?[choice('previous','Previous seeds',()=>this.seeds(page-1))]:[]),
        ...(first+pageSize<seeds.length?[choice('next','More seeds',()=>this.seeds(page+1))]:[]),
        choice('back','Back to the journal',()=>this.journal())]});
  }
  private setPaths(on:boolean) {
    this.paths=on;this.pathAnchor='';this.map.editPaths(on);this.render(false);
    if (on) this.notice('Tap a land edge, or select its two hexes with A.');
  }
  private editEdge(edge:GardenEdge) {
    if (!this.paths || this.moving) return;
    const regions=[edge.a,edge.b].map(id=>this.tiles.get(id)?.region).filter((region):region is string=>!!region);
    if (edge.water || edge.stream || !regions.length || regions.some(region=>!this.state.unlocked.includes(region))) {
      this.notice('Choose a land edge in a completed region.');
      return;
    }
    const id=edgeKey(edge.a,edge.b);
    const removed=this.pathKeys.delete(id);
    if (!removed) this.pathKeys.add(id);
    this.state.paths=[...this.pathKeys];
    this.save();this.render();
    this.notice(removed?'Path removed':'Path placed');
  }
  private decorate(tile:GardenTile) {
    const unlocked=new Set(this.state.unlocked.map(region=>TOPICS.get(region)));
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
