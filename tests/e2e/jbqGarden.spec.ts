import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import bundledLayout from '../../apps/garden/default-layout-cclcmqrw-2.json' with { type: 'json' };
import rawQuestions from '../../src/data/jbq.json' with { type: 'json' };
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { JBQ_GARDEN_TOPICS } from '../../src/data/jbqGardenTopics';
import { jbqRange, localDateString } from '../../src/challenge/jbqScope';
import { createGarden, type GardenState } from '../../apps/garden/rules';
import type { GardenQuestion } from '../../apps/garden/questions';
import type { GardenPlayScene } from '../../apps/garden/GardenPlayScene';
import { gardenWorldFromLayout, type PlannerLayout } from '../../apps/garden/world';
import { FakeFamilyServer } from '../../shared/sync/fake';
import { installGamepadMock, setPad } from './gamepadMock';
import { seedProfiles } from './profiles';

declare global {
  interface Window { __gardenGame?: Phaser.Game }
}

const testDate='2026-12-02';
const gardenUrl=`/garden.html?jbqDate=${testDate}`;
const gardenSaveKey='jbq.garden.players.v2';

function sceneActive(page:Page,key:string) {
  return page.waitForFunction(key=>window.__gardenGame?.scene.isActive(key)===true,key);
}
function snapshot(page:Page) {
  return page.evaluate(()=> (window.__gardenGame!.scene.getScene('GardenPlay') as GardenPlayScene).snapshot());
}
function gardenStatText(page:Page) {
  return page.evaluate(()=>{
    const hud=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const stats=layout.getByName('garden-statistics') as Phaser.GameObjects.Container;
    return stats.list.flatMap(object=>object.type==='Text'?[(object as Phaser.GameObjects.Text).text]:[]);
  });
}
function seedPips(page:Page) {
  return page.evaluate(()=>{
    const hud=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    return layout.list.filter(object=>object.name.startsWith('seed-pip:')).map(object=>object.getData('filled'));
  });
}
async function tap(page:Page,scene:string,widget:string,touch=false,fraction=.5,dragTo?:number) {
  const settle=async()=>{
    for(let attempt=0;attempt<5;attempt++) {
      try {
        await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        return;
      } catch(error) {
        if(!String(error).includes('Execution context was destroyed') || attempt===4)throw error;
        await page.waitForTimeout(40);
      }
    }
  };
  await settle();
  const point = await page.waitForFunction(({scene,widget,fraction,dragTo})=>{
    const game=window.__gardenGame;
    if (!game?.scene.isActive(scene)) return null;
    type Node = Phaser.GameObjects.GameObject & {
      list?:Node[];
      text?:string;
      visible?:boolean;
      getBounds?():Phaser.Geom.Rectangle;
    };
    const find=(nodes:Node[]):Node|undefined=>{
      for (const item of nodes) {
        const matches=item.name===widget || widget.startsWith('text:') && item.text===widget.slice(5);
        if (matches && item.active && item.visible!==false && item.getBounds) return item;
        if (item.list) { const result=find(item.list);if(result)return result; }
      }
      return undefined;
    };
    const control=find(game.scene.getScene(scene).children.list as Node[]);
    const bounds=control?.getBounds?.();
    if (!bounds?.width || !bounds.height) return null;
    const rect=game.canvas.getBoundingClientRect();
    const toX=(f:number)=>rect.left+(bounds.left+bounds.width*f)*rect.width/game.scale.width;
    return {x:toX(fraction),y:rect.top+bounds.centerY*rect.height/game.scale.height,endX:toX(dragTo ?? fraction)};
  },{scene,widget,fraction,dragTo});
  const coordinates=await point.jsonValue();
  if(!coordinates)throw new Error(`No bounds for ${scene} / ${widget}`);
  const {x,y,endX}=coordinates;
  if (touch) await page.touchscreen.tap(x,y);
  else if (dragTo!==undefined) {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(endX,y,{steps:5});
    await page.mouse.up();
  } else await page.mouse.click(x,y,{delay:30});
  await settle();
}
const hud=(page:Page,widget:string,touch=false)=>tap(page,'GardenHud',widget,touch);
async function hexPoint(page:Page,id:string) {
  return page.evaluate(id=>{
    const game=window.__gardenGame!;
    const scene=game.scene.getScene('GardenPlay');
    const sprite=scene.children.getByName(`hex:${id}`) as Phaser.GameObjects.Image;
    const camera=scene.cameras.main;
    const canvas=game.canvas.getBoundingClientRect();
    return {x:canvas.left+(sprite.x-camera.worldView.x)*camera.zoom*canvas.width/game.scale.width,
      y:canvas.top+(sprite.y-camera.worldView.y)*camera.zoom*canvas.height/game.scale.height};
  },id);
}
async function titleToProfiles(page:Page,touch=false) {
  await tap(page,'GardenTitle','play',touch);
  await sceneActive(page,'GardenProfiles');
}
async function openProfile(page:Page,id:string,touch=false) {
  await tap(page,'GardenProfiles',`profile:${id}`,touch);
  await passThroughSetup(page,touch);
  await sceneActive(page,'GardenHud');
  await welcomeToGarden(page,touch);
}
async function welcomeToGarden(page:Page,touch=false) {
  const panel=(await snapshot(page)).hud?.panel;
  if (panel==='garden-help') await hud(page,'help-dismiss',touch);
  if (panel==='day') await hud(page,'continue',touch);
  if ((await snapshot(page)).hud?.panel==='play-mode') await hud(page,'mode-quiz',touch);
}
// A profile with no save lands on GardenSetup, which offers a randomly generated island. These
// specs address tiles by fixed coordinates from the bundled layout, so pin the setup screen to
// that island; the generator itself is covered by apps/garden/islandGenerator.test.ts.
test.beforeEach(async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('jbqGarden.qaFixedIsland','1'));
});
// Profiles with no existing Phaser save land on GardenSetup first; all three question
// levels are on by default, so accepting immediately matches the pre-setup-screen behavior.
async function passThroughSetup(page:Page,touch=false) {
  await page.waitForFunction(()=>{
    const g=window.__gardenGame;
    return g?.scene.isActive('GardenSetup')===true || g?.scene.isActive('GardenHud')===true;
  });
  if (await page.evaluate(()=>window.__gardenGame!.scene.isActive('GardenSetup'))) {
    await tap(page,'GardenSetup','accept',touch);
  }
}
const questions=rawQuestions as GardenQuestion[];
const firstPlant=bundledLayout.cells.find(cell=>cell.questionId===549)!;
const home=bundledLayout.cells.find(cell=>cell.homeCenter)!;
const tileId=(tile:{q:number;r:number})=>`${tile.q},${tile.r}`;

async function saveGarden(page:Page,state:GardenState) {
  await page.addInitScript(({key,state})=>{
    if (sessionStorage.getItem('garden-fixture')) return;
    localStorage.setItem(key,JSON.stringify({p1:{updatedAt:1,state}}));
    sessionStorage.setItem('garden-fixture','1');
  },{key:gardenSaveKey,state});
}

function gardenFixture(position=tileId(home)) {
  return {...createGarden(31,localDateString(new Date()),[10,20,30],questions),
    edition:'phaser' as const,worldLayout:'regional' as const,position};
}

async function tapHex(page:Page,id:string,touch=false) {
  const point=await hexPoint(page,id);
  if (touch) await page.touchscreen.tap(point.x,point.y);
  else await page.mouse.click(point.x,point.y);
}

async function selectRegionTile(page:Page,id:string,touch=false) {
  await tapHex(page,id,touch);
  await expect.poll(()=>snapshot(page)).toMatchObject({hud:{panel:'zone'}});
  await tapHex(page,id,touch);
}

function hasSparkle(page:Page,id:number) {
  const cell=bundledLayout.cells.find(cell=>cell.questionId===id)!;
  return page.evaluate(tile=>!!window.__gardenGame!.scene.getScene('GardenPlay').children.getByName(`sparkle:${tile}:0`),tileId(cell));
}

function regionHeadingLayout(page:Page) {
  return page.evaluate(()=>{
    const game=window.__gardenGame!;
    const world=game.scene.getScene('GardenPlay').cameras.main;
    const hud=game.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const title=layout.getByName('dock-title') as Phaser.GameObjects.Text;
    const close=(layout.getByName('close') as Phaser.GameObjects.Rectangle).getBounds();
    const lines=title.getWrappedText();
    const lineHeight=title.style.getTextMetrics().fontSize+title.lineSpacing;
    const startY=title.getBounds().top;
    return {
      centered:Math.abs(title.x-(world.width+game.scale.width)/2)<1,
      wrapsBelowButton:lines.some((_,index)=>startY+index*lineHeight>=close.bottom),
      clearsButton:lines.every((line,index)=>{
        const aboveCloseBottom=startY+index*lineHeight<close.bottom;
        return !aboveCloseBottom || title.x+title.context.measureText(line).width/2<=close.left;
      }),
    };
  });
}

async function pickPlant(page:Page) {
  const id=tileId(firstPlant);
  await selectRegionTile(page,id);
  const question=questions.find(q=>q.id===firstPlant.questionId)!;
  await expect.poll(()=>snapshot(page)).toMatchObject({selected:id,hud:{panel:'tend',title:`#${question.id}`}});
  await hud(page,'cultivate');
  const state=await snapshot(page);
  expect(state.hud).toMatchObject({panel:'quiz',title:`Question #${question.id}`});
  return {id,question,answer:question.a,options:state.hud!.choices};
}

async function expectPlantArtworkFits(page:Page) {
  const fit=await page.evaluate(()=>{
    const game=window.__gardenGame!;
    const world=game.scene.getScene('GardenPlay').cameras.main;
    const hud=game.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const bounds=(id:string)=>{
      const item=layout.getByName(id) as Phaser.GameObjects.Image | undefined;
      return item?.getBounds();
    };
    const art=bounds('plant-illustration'), heading=bounds('dock-title'), close=bounds('close');
    const tool=bounds('water') ?? bounds('cultivate');
    const intersects=(a:Phaser.Geom.Rectangle,b:Phaser.Geom.Rectangle)=>
      a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
    return Boolean(art && heading && close && tool && art.left>=world.width-1 &&
      art.right<=game.scale.width && art.top>=heading.bottom && art.bottom<=tool.top &&
      !intersects(heading,close) && !intersects(art,tool));
  });
  expect(fit).toBe(true);
}

async function advanceDay(page:Page) {
  await hud(page,'advance-day');
  await hud(page,'confirm-advance-day');
  await hud(page,'continue');
}

test('uses repeated bucket taps to cultivate and water in question order',async({page})=>{
  const state=gardenFixture();
  state.plants[2].state='seedling';
  state.plants[3].state='mature';
  await seedProfiles(page,{names:['Robin']});
  await saveGarden(page,state);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await hud(page,'main-menu');
  expect((await snapshot(page)).hud?.choices).toContainEqual(expect.objectContaining({id:'menu-settings',label:'Garden Settings'}));
  await hud(page,'menu-settings');
  expect((await snapshot(page)).hud?.title).toBe('Garden Settings');
  await hud(page,'play-mode');
  await hud(page,'mode-study');
  await hud(page,'close');
  await hud(page,'close');

  for (const [id,selectedState] of [[1,'seedling'],[2,'young'],[3,'mature']] as const) {
    await hud(page,'nav-water');
    expect(await snapshot(page)).toMatchObject({questionId:id,hud:{panel:'tend'}});
    if (id===3) expect(await seedPips(page)).toEqual([false,false,false]);
    await hud(page,'nav-water');
    expect(await snapshot(page)).toMatchObject({questionId:id,hud:{panel:'study'}});
    await hud(page,'question-prompt');
    expect(await snapshot(page)).toMatchObject({questionId:id,hud:{panel:'study-answer'}});
    await page.mouse.click(1500,50);
    await expect.poll(()=>snapshot(page)).toMatchObject({questionId:id,selectedState,hud:{panel:'tend'}});
  }
  expect(await seedPips(page)).toEqual([true,false,false]);
  await hud(page,'nav-water');
  expect(await snapshot(page)).toMatchObject({questionId:4,hud:{panel:'tend'}});
});

test('advances the harp playlist and adjusts music and effects independently',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await saveGarden(page,gardenFixture());
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const tracks=()=>page.evaluate(()=>window.__gardenGame!.sound.getAllPlaying()
    .filter(sound=>sound.key.startsWith('garden-music-')).map(sound=>sound.key));
  await expect.poll(tracks).toEqual(['garden-music-morning']);
  await page.evaluate(()=>{
    const track=window.__gardenGame!.sound.get('garden-music-morning') as Phaser.Sound.WebAudioSound;
    track.setSeek(track.duration-.25);
  });
  await expect.poll(tracks).toEqual(['garden-music-beauty']);
  expect(await page.evaluate(()=>window.__gardenGame!.cache.audio.exists('garden-music-morning'))).toBe(false);
  await hud(page,'main-menu');
  await hud(page,'menu-configure');
  const musicVolume=(key:string)=>page.evaluate(key=>{
    const track=window.__gardenGame!.sound.get(key) as Phaser.Sound.WebAudioSound|undefined;
    return track?.volume;
  },key);
  const audioSettings=(music:number,effects:number)=>({hud:{choices:expect.arrayContaining([
    expect.objectContaining({id:'volume-music',value:music}),
    expect.objectContaining({id:'volume-effects',value:effects}),
  ])}});
  await tap(page,'GardenHud','volume-effects',false,0);
  expect(await snapshot(page)).toMatchObject(audioSettings(100,0));
  expect(await musicVolume('garden-music-beauty')).toBeCloseTo(.85);
  await tap(page,'GardenHud','volume-effects',false,0,.35);
  await tap(page,'GardenHud','volume-music',false,0);
  expect(await snapshot(page)).toMatchObject(audioSettings(0,35));
  await expect.poll(()=>musicVolume('garden-music-beauty')).toBe(0);

  await page.reload();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  expect(await tracks()).toEqual([]);
  await hud(page,'main-menu');
  await hud(page,'menu-configure');
  expect(await snapshot(page)).toMatchObject(audioSettings(0,35));
  await page.keyboard.press('ArrowRight');
  await expect.poll(()=>snapshot(page)).toMatchObject(audioSettings(5,35));
  await expect.poll(tracks).toEqual(['garden-music-morning']);
  expect(await musicVolume('garden-music-morning')).toBeCloseTo(.85*.05);
  await page.evaluate(()=>window.__gardenGame!.scene.stop('GardenPlay'));
  await expect.poll(tracks).toEqual([]);
});

test('saves a plant that wilted the day after planting and was restored by watering',async({page})=>{
  await seedProfiles(page,{names:['Robin','Sam']});
  await saveGarden(page,gardenFixture());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const plant=await pickPlant(page);
  await hud(page,plant.options.find(option=>option.label===plant.answer)!.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({planted:1,selectedState:'seedling',hud:{panel:'tend'}});
  expect((await snapshot(page)).hud?.status).toContain('Already Tended Today - Redo to Review');
  await hud(page,'plant-seed');
  await hud(page,'cancel-replant');
  await hud(page,'redo');
  const redo=(await snapshot(page)).hud!;
  await hud(page,redo.choices.find(option=>option.label===plant.answer)!.id);
  expect(await snapshot(page)).toMatchObject({day:1,selectedState:'seedling',hud:{panel:'tend'}});
  await advanceDay(page);
  expect(await snapshot(page)).toMatchObject({day:2,wilting:1,selectedState:'wilting'});
  await hud(page,'main-menu');
  expect(await gardenStatText(page)).toContain('Wilted plants: 1');
  await hud(page,'close');
  await tapHex(page,plant.id);
  await hud(page,'water');
  const quiz=(await snapshot(page)).hud!;
  await hud(page,quiz.choices.find(option=>option.label===plant.answer)!.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({day:2,wilting:0,selectedState:'seedling'});
  await page.reload();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  expect(await snapshot(page)).toMatchObject({profile:'Robin',day:2,wilting:0,selectedState:'seedling'});
  await hud(page,'main-menu');
  await hud(page,'exit-game');
  await expect(page).toHaveURL(/\/$/);
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p2');
  expect(await snapshot(page)).toMatchObject({profile:'Sam',day:1,planted:30,mature:5});
});

test('places the cottage and plaza art on the island and scales seedlings on the map',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.emulateMedia({reducedMotion:'reduce'});
  const questions=rawQuestions as GardenQuestion[];
  const state=createGarden(31,localDateString(new Date()),[10,20,30],questions);
  state.edition='phaser';
  state.worldLayout='regional';
  const home=bundledLayout.cells.find(cell=>cell.homeCenter)!;
  state.position=`${home.q},${home.r}`;
  const seedlings=[10,20,30].map(points=>{
    const cell=bundledLayout.cells.find(cell=>cell.type==='question' && cell.points===points)!;
    state.plants[cell.questionId!].state='seedling';
    return `${cell.q},${cell.r}`;
  });
  const plazas=bundledLayout.cells.filter(cell=>cell.type==='plaza').map(cell=>`${cell.q},${cell.r}`);
  await page.addInitScript(({key,state})=>{
    localStorage.setItem(key,JSON.stringify({p1:{updatedAt:1,state}}));
  },{key:gardenSaveKey,state});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const art=await page.evaluate(({home,plazas,seedlings})=>{
    const scene=window.__gardenGame!.scene.getScene('GardenPlay');
    const sprite=(id:string)=>scene.children.getByName(`object:${id}`) as Phaser.GameObjects.Image;
    return {
      home:sprite(home)?.texture.key,
      plazaArt:plazas.map(id=>sprite(id)?.texture.key),
      plazaFeet:plazas.map(id=>{
        const ground=scene.children.getByName(`hex:${id}`) as Phaser.GameObjects.Image;
        const feature=sprite(id);
        return [feature.x-ground.x,feature.y-ground.y,feature.displayOriginY];
      }),
      seedlingArt:seedlings.map(id=>[sprite(id)?.texture.key,sprite(id)?.scaleX,sprite(id)?.scaleY]),
    };
  },{home:state.position,plazas,seedlings});
  expect(art.home).toBe('garden-cottage');
  expect(art.plazaArt.every(key=>key?.startsWith('garden/map/'))).toBe(true);
  expect(new Set(art.plazaArt).size).toBe(6);
  expect(art.plazaFeet).toEqual(plazas.map(()=>[0,8,57]));
  expect(art.seedlingArt).toEqual([
    ['garden/map/seedling-flower',.5,.5],
    ['garden/map/seedling-bush',1,1],
    ['garden/map/seedling-tree',2,2],
  ]);
});

test('reveals only the correct answer, then returns to the region and enforces cooldown',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await saveGarden(page,gardenFixture());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const plant=await pickPlant(page);
  await page.mouse.click(5,5);
  expect((await snapshot(page)).hud?.panel).toBe('quiz');
  await hud(page,'close');
  expect((await snapshot(page)).hud?.panel).toBe('zone');
  await tapHex(page,plant.id);
  await tapHex(page,plant.id);
  const choices=(await snapshot(page)).hud!.choices;
  await hud(page,choices.find(option=>option.label!==plant.answer)!.id);
  expect((await snapshot(page)).hud).toMatchObject({panel:'answer',choices:[
    expect.objectContaining({label:plant.answer,tone:'good'}),
  ]});
  await page.mouse.click(5,5);
  expect((await snapshot(page)).hud?.panel).toBe('zone');
  await tapHex(page,plant.id);
  expect((await snapshot(page)).hud).toMatchObject({panel:'tend',status:['Try 3 other questions before retrying this one']});
  expect((await snapshot(page)).hud!.choices.map(option=>option.id)).not.toContain('cultivate');
  await tapHex(page,plant.id);
  expect((await snapshot(page)).hud?.panel).toBe('tend');
  await hud(page,'main-menu');
  await hud(page,'menu-settings');
  await hud(page,'play-mode');
  await hud(page,'mode-study');
  await hud(page,'close');
  await hud(page,'close');
  await tapHex(page,plant.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({selected:plant.id,hud:{panel:'tend'}});
  await hud(page,'cultivate');
  expect((await snapshot(page)).hud).toMatchObject({panel:'study',choices:[{id:'study-reveal'}]});
  await expectPlantArtworkFits(page);
  await hud(page,'study-reveal');
  expect(await snapshot(page)).toMatchObject({selectedState:'wild',hud:{
    panel:'study-answer',body:plant.question.verse ?? plant.question.a,
  }});
  await expectPlantArtworkFits(page);
  await hud(page,'study-continue');
  expect(await snapshot(page)).toMatchObject({selectedState:'seedling',hud:{panel:'tend'}});
  await hud(page,'redo');
  await hud(page,'study-reveal');
  expect(await page.evaluate(()=>{
    const scene=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    return !!layout.getByName('study-answer-divider') && !!layout.getByName('study-answer-text');
  })).toBe(true);
  await hud(page,'study-continue');
  expect(await snapshot(page)).toMatchObject({day:1,selectedState:'seedling',hud:{panel:'tend'}});
});

test('prioritizes wilted plants, retains retries, and resumes focus with Space or the watering can',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.emulateMedia({reducedMotion:'reduce'});
  const old=gardenFixture();
  for (const id of [1,2]) {
    old.plants[id].state='wilting';
    old.plants[id].wiltedFrom='young';
  }
  await saveGarden(page,old);
  await page.addInitScript(()=>localStorage.setItem('hub.jbqGarden.focus.p1',JSON.stringify('week')));
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const pressed=()=>page.evaluate(()=>{
    const scene=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    return ['nav-wilted','nav-focus'].map(id=>layout.getByName(id).getData('pressed'));
  });
  expect(await pressed()).toEqual([false,false]);
  await hud(page,'nav-focus');
  await hud(page,'continue');
  await hud(page,'nav-wilted');
  expect(await pressed()).toEqual([true,true]);
  await page.keyboard.press('Space');
  await expect.poll(()=>snapshot(page)).toMatchObject({questionId:1,hud:{panel:'tend'}});
  const images=()=>page.evaluate(tile=>{
    const game=window.__gardenGame!;
    const scene=game.scene.getScene('GardenHud');
    const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const illustration=layout.getByName('plant-illustration') as Phaser.GameObjects.Image;
    const map=game.scene.getScene('GardenPlay').children.getByName(`object:${tile}`) as Phaser.GameObjects.Image;
    return {illustration:illustration.texture.key,map:map.texture.key};
  },tileId(bundledLayout.cells.find(cell=>cell.questionId===1)!));
  const wilted=await images();
  expect(wilted.illustration).toContain('/plant/young/map/');
  expect(wilted.map).toMatch(/\/wilted$/);
  await hud(page,'nav-water');
  const first=(await snapshot(page)).hud!;
  expect(first.panel).toBe('quiz');
  const answer=questions.find(q=>q.id===1)!.a;
  await hud(page,first.choices.find(option=>option.label!==answer)!.id);
  await hud(page,'close');
  await page.keyboard.press('Space');
  await expect.poll(()=>snapshot(page)).toMatchObject({questionId:1,hud:{panel:'quiz'}});
  await hud(page,(await snapshot(page)).hud!.choices.find(option=>option.label===answer)!.id);
  expect(await snapshot(page)).toMatchObject({wilting:1,selectedState:'young'});
  const watered=await images();
  expect(watered.illustration).not.toBe(wilted.illustration);
  expect(watered.map).toBe(wilted.map.replace(/\/wilted$/,''));
  await hud(page,'nav-water');
  expect(await snapshot(page)).toMatchObject({questionId:2,hud:{panel:'tend'}});
  await hud(page,'nav-water');
  const secondAnswer=questions.find(q=>q.id===2)!.a;
  await hud(page,(await snapshot(page)).hud!.choices.find(option=>option.label===secondAnswer)!.id);
  expect(await snapshot(page)).toMatchObject({wilting:0});
  expect(await pressed()).toEqual([false,true]);
  await page.keyboard.press('Space');
  await expect.poll(()=>snapshot(page)).toMatchObject({questionId:145,hud:{panel:'tend'}});
  await hud(page,'nav-focus');
  expect(await pressed()).toEqual([false,false]);
  await hud(page,'nav-wilted');
  expect((await snapshot(page)).hud).toMatchObject({panel:'watering-empty',title:'No plants need watering'});
});

test('counts unanswered focus questions and keeps the camera steady when the sidebar closes',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await saveGarden(page,gardenFixture());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await hud(page,'main-menu');
  await hud(page,'menu-settings');
  await hud(page,'questions-study');
  await hud(page,'focus-points:10');
  expect((await snapshot(page)).hud!.choices.filter(option=>/^focus-(week|month|all)$/.test(option.id) && option.toggled)
    .map(option=>option.id)).toEqual(['focus-week']);
  await hud(page,'close');
  await hud(page,'close');
  await hud(page,'close');
  const {from,to}=jbqRange(10,'week',testDate);
  const total=bundledLayout.cells.filter(cell=>cell.questionId!==undefined && cell.questionId>=from && cell.questionId<=to).length;
  await hud(page,'main-menu');
  expect(await gardenStatText(page)).toContain(`Daily review left: ${total}/${total}`);
  await hud(page,'close');
  await hud(page,'nav-focus');
  expect((await snapshot(page)).hud).toMatchObject({panel:'focus-intro',title:'Weekly Focus'});
  await hud(page,'continue');
  await hud(page,'nav-water');
  const first=await snapshot(page);
  expect(first).toMatchObject({questionId:145,hud:{panel:'tend'}});
  expect(await hasSparkle(page,145)).toBe(true);
  await hud(page,'nav-water');
  const quiz=(await snapshot(page)).hud!;
  expect(quiz.panel).toBe('quiz');
  const answer=(rawQuestions as GardenQuestion[]).find(q=>q.id===145)!.a;
  await hud(page,quiz.choices.find(option=>option.label===answer)!.id);
  expect(await hasSparkle(page,145)).toBe(false);
  expect(await hasSparkle(page,146)).toBe(true);
  await hud(page,'nav-water');
  expect(await snapshot(page)).toMatchObject({questionId:146,hud:{panel:'tend'}});
  const camera=()=>page.evaluate(()=>{
    const view=window.__gardenGame!.scene.getScene('GardenPlay').cameras.main;
    const {x,y}=view.getWorldPoint(200,200);
    return {x,y,zoom:view.zoom};
  });
  const before=await camera();
  await hud(page,'close');
  const after=await camera();
  expect(after.zoom).toBe(before.zoom);
  expect(Math.hypot(after.x-before.x,after.y-before.y)).toBeLessThan(1);
  await hud(page,'main-menu');
  expect(await gardenStatText(page)).toContain(`Daily review left: ${total-1}/${total}`);
});

test('keeps Study Focus separate from category locks and remembers the study window',async({page})=>{
  const tile=tileId(bundledLayout.cells.find(cell=>cell.questionId===1)!);
  const state=gardenFixture(tile);
  state.plants[1].state='mature';
  await saveGarden(page,state);
  await seedProfiles(page,{names:['Robin']});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const openQuestions=async()=>{
    await hud(page,'main-menu');
    await hud(page,'menu-settings');
    await hud(page,'questions-study');
  };
  await openQuestions();
  const offColors=await page.evaluate(()=>{
    const hud=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    return [10,20,30].map(points=>(layout.getByName(`focus-points:${points}`) as Phaser.GameObjects.Rectangle).fillColor);
  });
  expect(offColors).toEqual([0x254535,0x254535,0x254535]);
  await page.keyboard.press('ArrowRight');
  await expect.poll(async()=>(await snapshot(page)).hud?.focused).toBe('points:10');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async()=>(await snapshot(page)).hud?.focused).toBe('points:20');
  await hud(page,'focus-all');
  expect(await hasSparkle(page,1)).toBe(false);
  expect(await hasSparkle(page,289)).toBe(false);
  await hud(page,'focus-points:10');
  await hud(page,'focus-points:20');
  await hud(page,'focus-points:30');
  expect(await hasSparkle(page,1)).toBe(true);
  expect(await hasSparkle(page,289)).toBe(true);
  await hud(page,'focus-points:10');
  await hud(page,'focus-points:30');
  expect(await hasSparkle(page,1)).toBe(false);
  expect(await hasSparkle(page,289)).toBe(true);
  expect(await hasSparkle(page,481)).toBe(false);
  expect(await snapshot(page)).toMatchObject({enabled:[10,20,30],mature:1,hud:{panel:'questions-study'}});
  await hud(page,'points:20');
  expect((await snapshot(page)).hud).toMatchObject({panel:'allowance-confirm',body:expect.stringContaining('region’s average growth')});
  await hud(page,'cancel-allowance');
  await hud(page,'close');
  await hud(page,'close');
  await hud(page,'close');
  await selectRegionTile(page,tile);
  expect(await snapshot(page)).toMatchObject({questionId:1,selectedState:'mature',hud:{choices:expect.arrayContaining([{id:'water',label:'Water'}])}});
  await hud(page,'nav-focus');
  await hud(page,'continue');
  await hud(page,'nav-water');
  expect(await snapshot(page)).toMatchObject({questionId:289,hud:{panel:'tend'}});
  await page.reload();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await openQuestions();
  expect((await snapshot(page)).hud?.choices).toEqual(expect.arrayContaining([
    expect.objectContaining({id:'focus-all',label:'All',toggled:true}),
    expect.objectContaining({id:'focus-week',toggled:false}),
    expect.objectContaining({id:'focus-month',toggled:false}),
    expect.objectContaining({id:'focus-points:10',label:'Off',toggled:false}),
    expect.objectContaining({id:'focus-points:20',label:'On',toggled:true}),
  ]));
  await hud(page,'points:20');
  await hud(page,'confirm-allowance');
  expect(await hasSparkle(page,289)).toBe(false);
  expect(await snapshot(page)).toMatchObject({enabled:[10,30],mature:1,hud:{panel:'questions-study'}});
  expect((await snapshot(page)).hud?.choices).toContainEqual(expect.objectContaining({id:'points:20',label:'Yes',toggled:true}));
  await hud(page,'points:20');
  expect((await snapshot(page)).hud?.body).toContain('start again as seedlings');
  await hud(page,'confirm-allowance');
  expect(await hasSparkle(page,289)).toBe(true);
  await hud(page,'focus-none');
  expect(await hasSparkle(page,289)).toBe(false);
  await page.reload();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await openQuestions();
  expect((await snapshot(page)).hud?.choices).toEqual(expect.arrayContaining([
    expect.objectContaining({id:'focus-none',label:'None',toggled:true}),
    expect.objectContaining({id:'focus-points:20',label:'On',toggled:true}),
  ]));
  expect(await hasSparkle(page,289)).toBe(false);
  await hud(page,'focus-all');
  expect(await hasSparkle(page,289)).toBe(true);
});

for (const category of ['general','focus','wilted'] as const) {
  test(`cycles ${category} questions by region before moving to the next region`,async({page})=>{
    const tile=tileId(bundledLayout.cells.find(cell=>cell.questionId===4)!);
    const state=gardenFixture(tile);
    state.enabled=[10];
    const candidates=[5,9,10];
    for (const question of questions.filter(question=>question.points===10 && !candidates.includes(question.id))) {
      state.progress[question.id].retryAttempts=[];
    }
    if (category==='wilted') {
      for (const id of candidates) {
        state.plants[id].state='wilting';
        state.plants[id].wiltedFrom='seedling';
      }
    }
    await seedProfiles(page,{names:['Robin']});
    await saveGarden(page,state);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(gardenUrl);
    await titleToProfiles(page);
    await openProfile(page,'p1');
    const openQuestions=async()=>{
      await hud(page,'main-menu');
      await hud(page,'menu-settings');
      await hud(page,'questions-study');
    };
    await openQuestions();
    expect((await snapshot(page)).hud?.choices).toContainEqual(expect.objectContaining({id:'question-cycling',label:'Sequential Cycling'}));
    await hud(page,'question-cycling');
    expect((await snapshot(page)).hud?.choices).toContainEqual(expect.objectContaining({id:'question-cycling',label:'Regional Cycling'}));
    if (category==='focus') {
      await hud(page,'focus-all');
      await hud(page,'focus-points:10');
    }
    if (category==='general') {
      await page.reload();
      await titleToProfiles(page);
      await openProfile(page,'p1');
      await openQuestions();
      expect((await snapshot(page)).hud?.choices).toContainEqual(expect.objectContaining({id:'question-cycling',label:'Regional Cycling'}));
    }
    await hud(page,'close');
    await hud(page,'close');
    await hud(page,'close');
    if (category==='focus') {
      await hud(page,'nav-focus');
      await hud(page,'continue');
    } else if (category==='wilted') await hud(page,'nav-wilted');
    for (const id of [9,10]) {
      await page.keyboard.press('Space');
      await expect.poll(()=>snapshot(page)).toMatchObject({questionId:id,hud:{panel:'tend'}});
      await hud(page,'nav-water');
      const quiz=(await snapshot(page)).hud!;
      expect(quiz.panel).toBe('quiz');
      const answer=questions.find(q=>q.id===id)!.a;
      await hud(page,quiz.choices.find(option=>option.label===answer)!.id);
    }
    await page.keyboard.press('Space');
    await expect.poll(()=>snapshot(page)).toMatchObject({questionId:5,hud:{panel:'tend'}});
  });
}

test('plays a garden with a controller through the native menus',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await installGamepadMock(page,1);
  await saveGarden(page,gardenFixture(tileId(firstPlant)));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  const sample=()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const press=async(index:number)=>{
    await setPad(page,0,{buttons:{[index]:1}});await sample();
    await setPad(page,0,{buttons:{[index]:0}});await sample();
  };
  await sceneActive(page,'GardenTitle');
  await sample();
  await press(0);
  await sceneActive(page,'GardenProfiles');
  await press(0);
  await sceneActive(page,'GardenHud');
  await press(0);
  await expect.poll(()=>snapshot(page)).toMatchObject({hud:{panel:'play-mode'}});
  await press(0);
  await press(2);
  await press(0);
  await press(0);
  await press(0);
  const plant=await snapshot(page);
  expect(plant.hud?.panel).toBe('tend');
  expect(plant.questionId).toBe(481);
  const question=questions.find(q=>q.id===plant.questionId)!;
  if (plant.hud?.focused!=='cultivate') await press(15);
  expect((await snapshot(page)).hud?.focused).toBe('cultivate');
  await press(0);
  expect((await snapshot(page)).hud).toMatchObject({panel:'study',choices:[{id:'study-reveal'}]});
  await press(0);
  expect((await snapshot(page)).hud).toMatchObject({
    panel:'study-answer',title:`Quotation Question #${question.id}`,body:`${question.ref}\n${question.verse}`,
    choices:[{id:'study-continue'}],
  });
  await press(0);
  await expect.poll(()=>snapshot(page)).toMatchObject({planted:1});
  await press(9);
  expect((await snapshot(page)).hud?.panel).toBe('world-menu');
  await press(1);
});

test('keeps the region pan moving while the sidebar narrows the viewport',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const region=tileId(firstPlant);
  const motion=page.evaluate(async()=>{
    const scene=window.__gardenGame!.scene.getScene('GardenPlay');
    const camera=scene.cameras.main;
    const pan=camera.panEffect;
    const initialWidth=camera.width;
    let overlapFrames=0,maxError=0;
    const sample=()=>{
      if (!pan.isRunning || pan.progress===0 || camera.width>=initialWidth) return;
      const t=pan.ease(pan.progress);
      const expectedX=pan.source.x+(pan.current.x-pan.source.x)*t;
      const expectedY=pan.source.y+(pan.current.y-pan.source.y)*t;
      maxError=Math.max(maxError,Math.hypot(camera.scrollX-expectedX,camera.scrollY-expectedY));
      overlapFrames++;
    };
    scene.events.on('postupdate',sample);
    await new Promise<void>(resolve=>camera.once('camerapancomplete',resolve));
    scene.events.off('postupdate',sample);
    return {overlapFrames,maxError};
  });
  await tapHex(page,region);
  const result=await motion;
  expect(result.overlapFrames).toBeGreaterThan(0);
  expect(result.maxError).toBeLessThan(1);
});

test('keeps pan and zoom when closing the region sidebar',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await tapHex(page,tileId(firstPlant));
  await expect.poll(()=>snapshot(page)).toMatchObject({hud:{panel:'zone'}});
  expect(await regionHeadingLayout(page)).toMatchObject({centered:true,clearsButton:true});
  await page.mouse.move(280,300);
  await page.mouse.wheel(0,-180);
  await page.mouse.down();
  await page.mouse.move(390,320,{steps:5});
  await page.mouse.up();
  const camera=()=>page.evaluate(()=>{
    const view=window.__gardenGame!.scene.getScene('GardenPlay').cameras.main;
    const {x,y}=view.getWorldPoint(200,200);
    return {x,y,zoom:view.zoom};
  });
  const before=await camera();
  await hud(page,'close');
  expect((await snapshot(page)).hud?.panel).toBeUndefined();
  const after=await camera();
  expect(after.zoom).toBe(before.zoom);
  expect(Math.hypot(after.x-before.x,after.y-before.y)).toBeLessThan(1);
});

test('opens feature details and explains locked feature choices',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  const plaza=bundledLayout.cells.find(cell=>cell.type==='plaza' && cell.region===firstPlant.region)!;
  await tapHex(page,tileId(plaza));
  const feature=(await snapshot(page)).hud;
  expect(feature).toMatchObject({panel:'feature',subtitle:'Locked',body:expect.stringMatching(/complete.*region/i)});
  expect(feature?.title).toBeTruthy();
  expect(feature?.body).toBeTruthy();
  await hud(page,'change-feature');
  const locked=(await snapshot(page)).hud?.choices.find(choice=>choice.muted);
  expect(locked).toBeDefined();
  await hud(page,locked!.id);
  await expect.poll(async()=> (await snapshot(page)).hud?.body).toMatch(/complete.*region/i);
  await hud(page,'close');
  await hud(page,'close');
  expect((await snapshot(page)).hud?.panel).toBe('feature');
  await tapHex(page,tileId(plaza));
  expect((await snapshot(page)).hud?.choices.some(choice=>choice.muted)).toBe(true);
});

test.describe('landscape touch',()=>{
  test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  test('requires the multiplication gate to remove a garden while keeping the profile',async({page})=>{
    await seedProfiles(page,{names:['Robin','Sam']});
    await saveGarden(page,gardenFixture());
    await page.goto(gardenUrl);
    await titleToProfiles(page,true);
    await tap(page,'GardenProfiles','garden-profile-admin',true);
    const factors=await page.evaluate(()=>{
      const scene=window.__gardenGame!.scene.getScene('GardenProfiles');
      const question=scene.children.getByName('garden-delete-question') as Phaser.GameObjects.Text;
      return question.text.match(/\d+/g)!;
    });
    expect(factors).toHaveLength(2);
    for (const factor of factors) expect(factor).toMatch(/^[12346789]{3}$/);
    const product=String(Number(factors[0])*Number(factors[1]));
    await tap(page,'GardenProfiles','garden-delete-key-0',true);
    await tap(page,'GardenProfiles','garden-delete-submit',true);
    for (const digit of product) await tap(page,'GardenProfiles',`garden-delete-key-${digit}`,true);
    await tap(page,'GardenProfiles','garden-delete-submit',true);
    await tap(page,'GardenProfiles','profile:p1',true);
    await tap(page,'GardenProfiles','garden-delete-confirm-remove',true);
    await tap(page,'GardenProfiles','profile:p1',true);
    await sceneActive(page,'GardenSetup');
  });

  test('reveals the longest full verse in Quiz mode on a phone',async({page})=>{
    const question=questions.find(row=>row.id===481)!;
    const tile=bundledLayout.cells.find(cell=>cell.questionId===question.id)!;
    await seedProfiles(page,{names:['Robin']});
    await saveGarden(page,gardenFixture(tileId(tile)));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(gardenUrl);
    await titleToProfiles(page,true);
    await openProfile(page,'p1',true);
    await hud(page,'main-menu',true);
    await hud(page,'menu-settings',true);
    await hud(page,'questions-study',true);
    const grid=await page.evaluate(()=>{
      const scene=window.__gardenGame!.scene.getScene('GardenHud');
      const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
      const get=(id:string)=>layout.getByName(id) as Phaser.GameObjects.Rectangle;
      return {
        columns:get('focus-points:10').x<get('points:10').x && get('focus-points:10').y===get('points:10').y,
        rangeBelow:get('focus-week').y>get('points:30').y && get('focus-week').y===get('focus-none').y,
        cyclingBelow:get('question-cycling').y>get('focus-none').y,
      };
    });
    expect(grid).toEqual({columns:true,rangeBelow:true,cyclingBelow:true});
    await hud(page,'focus-month',true);
    expect((await snapshot(page)).hud?.choices.filter(choice=>choice.toggled).map(choice=>choice.id)).toEqual(['focus-month']);
    await hud(page,'close',true);
    await hud(page,'close',true);
    await hud(page,'close',true);
    await selectRegionTile(page,tileId(tile),true);
    expect((await snapshot(page)).hud).toMatchObject({panel:'tend',title:`Quotation #${question.id}`});
    const heading=await page.evaluate(()=>{
      const game=window.__gardenGame!;
      const scene=game.scene.getScene('GardenHud');
      const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
      const title=layout.getByName('dock-title') as Phaser.GameObjects.Text;
      const topic=layout.getByName('dock-topic') as Phaser.GameObjects.Text;
      const close=layout.getByName('close') as Phaser.GameObjects.Rectangle;
      const world=game.scene.getScene('GardenPlay').cameras.main;
      return {topic:topic.text, centered:Math.abs(title.x-(world.width+game.scale.width)/2)<1,
        fits:title.getBounds().right<close.getBounds().left && topic.getBounds().top>=title.getBounds().bottom};
    });
    expect(heading).toEqual({topic:JBQ_GARDEN_TOPICS[question.region],centered:true,fits:true});
    await hud(page,'cultivate',true);
    expect((await snapshot(page)).hud).toMatchObject({
      panel:'study',title:`Quotation Question #${question.id}`,choices:[{id:'study-reveal'}],
    });
    await hud(page,'question-prompt',true);
    const answer=await page.evaluate(()=>{
      const game=window.__gardenGame!;
      const scene=game.scene.getScene('GardenHud');
      const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
      const text=layout.getByName('study-answer-text') as Phaser.GameObjects.Text;
      const prompt=layout.getByName('question-prompt') as Phaser.GameObjects.Text;
      const caption=layout.getByName('question-caption') as Phaser.GameObjects.Text;
      const bounds=text.getBounds();
      const world=game.scene.getScene('GardenPlay').cameras.main;
      return {text:text.text,prompt:prompt.text,caption:caption.text,
        fits:bounds.top>=prompt.getBounds().bottom && bounds.bottom<=game.scale.height && bounds.left>=0 && bounds.right<=world.width};
    });
    expect(answer).toEqual({text:`${question.ref}\n${question.verse}`,prompt:question.q,
      caption:`Quotation Question #${question.id} - ${question.points} Points`,fits:true});
    await hud(page,'study-continue',true);
    expect(await snapshot(page)).toMatchObject({selectedState:'seedling',hud:{panel:'tend'}});
  });

  test('creates a profile and answers from four visible choices in landscape',async({page},info)=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(gardenUrl);
    await titleToProfiles(page,true);
    await tap(page,'GardenProfiles','new-profile',true);
    await tap(page,'GardenProfiles','text:M',true);
    await tap(page,'GardenProfiles','create-profile',true);
    await passThroughSetup(page,true);
    await sceneActive(page,'GardenHud');
    await welcomeToGarden(page,true);
    expect(await snapshot(page)).toMatchObject({profile:'M',day:1,planted:30,mature:5});
    await tapHex(page,tileId(firstPlant),true);
    await expect.poll(()=>snapshot(page)).toMatchObject({hud:{panel:'zone'}});
    expect(await regionHeadingLayout(page)).toEqual({centered:true,clearsButton:true,wrapsBelowButton:true});
    await page.screenshot({path:info.outputPath('mobile-zone.png')});
    await hud(page,'nav-select',true);
    await hud(page,'nav-cancel',true);
    expect(await snapshot(page)).toMatchObject({selected:tileId(firstPlant),hud:{panel:'zone'}});
    await hud(page,'nav-select',true);
    await hud(page,'nav-points-20',true);
    await hud(page,'nav-decade-290',true);
    await hud(page,'nav-back',true);
    await hud(page,'nav-decade-300',true);
    const wildId=await page.evaluate(()=>{
      const saves=JSON.parse(localStorage.getItem('jbq.garden.players.v2')!);
      const planted=new Set((Object.values(saves)[0] as {state:{plants:number[][]}}).state.plants.map(row=>row[0]));
      return Array.from({length:10},(_,index)=>300+index).find(id=>!planted.has(id));
    });
    expect(wildId).toBeDefined();
    await hud(page,`nav-question-${wildId}`,true);
    expect(await snapshot(page)).toMatchObject({questionId:wildId,hud:{panel:'tend'}});
    const chrome=await page.evaluate(()=>{
      const scene=window.__gardenGame!.scene.getScene('GardenHud');
      const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
      const bounds=(id:string)=>(layout.getByName(id) as Phaser.GameObjects.Rectangle).getBounds();
      const number=layout.getByName('nav-select-label') as Phaser.GameObjects.Text;
      return {aligned:bounds('main-menu').left===bounds('nav-water').left, size:bounds('nav-select').width,
        canSize:bounds('nav-water').width,
        bottomAligned:['nav-select','nav-wilted','nav-focus'].every(id=>bounds(id).bottom===bounds('nav-water').bottom),
        plantSize:bounds('cultivate').height, lines:number.getWrappedText().length, label:number.text};
    });
    expect(chrome).toEqual({aligned:true,size:40,canSize:80,bottomAligned:true,plantSize:48,lines:1,label:`#${wildId}`});
    await hud(page,'nav-water',true);
    const state=await snapshot(page);
    expect(state.hud?.panel).toBe('quiz');
    expect(state.hud?.choices).toHaveLength(4);
    const visible=await page.evaluate(()=>{
      const game=window.__gardenGame!;
      const scene=game.scene.getScene('GardenHud');
      const containers=scene.children.getAll().filter(object=>object.type==='Container') as Phaser.GameObjects.Container[];
      return containers.flatMap(group=>group.list).filter(object=>object.name.startsWith('answer:')).every(object=>{
        const box=(object as Phaser.GameObjects.Rectangle).getBounds();
        return box.left>=0 && box.right<game.scale.width*.85 && box.top>=0 && box.bottom<=game.scale.height;
      }) && containers.flatMap(group=>group.list).filter(object=>object.name.startsWith('answer:')).length===4;
    });
    expect(visible).toBe(true);
    await page.screenshot({path:info.outputPath('mobile-question.png')});
    const row=(rawQuestions as GardenQuestion[]).find(question=>question.id===state.questionId)!;
    await hud(page,state.hud!.choices.find(option=>option.label===row.a)!.id,true);
    await expect.poll(()=>snapshot(page)).toMatchObject({planted:31,hud:{panel:'tend'}});
    const arrived=await snapshot(page);
    expect(arrived.position).toBe(arrived.selected);
  });

  test('fits mature artwork and puts the selected plant dev controls in the world',async({page},info)=>{
    await seedProfiles(page,{names:['Robin']});
    const state=gardenFixture(tileId(firstPlant));
    state.plants[firstPlant.questionId!].state='mature';
    await saveGarden(page,state);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(gardenUrl);
    await titleToProfiles(page,true);
    await openProfile(page,'p1',true);
    await hud(page,'main-menu',true);
    await hud(page,'menu-configure',true);
    await hud(page,'menu-advanced',true);
    await hud(page,'maturity-buttons',true);
    await hud(page,'close',true);
    expect((await snapshot(page)).hud?.title).toBe('Configure');
    await hud(page,'close',true);
    await hud(page,'close',true);
    await selectRegionTile(page,tileId(firstPlant),true);
    await expectPlantArtworkFits(page);
    const devInWorld=await page.evaluate(()=>{
      const game=window.__gardenGame!;
      const dockX=game.scene.getScene('GardenPlay').cameras.main.width;
      const layout=game.scene.getScene('GardenHud').children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
      return ['dev-plant-advance','dev-plant-decrease'].every(id=>{
        const object=layout.getByName(id) as Phaser.GameObjects.Rectangle | undefined;
        return object && object.getBounds().right<=dockX;
      });
    });
    expect(devInWorld).toBe(true);
    await page.screenshot({path:info.outputPath('mobile-mature.png')});
  });
});

test('starts the Phaser edition fresh for an existing profile',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  const old=createGarden(19,localDateString(new Date()),[10,20,30]);
  old.day=6;
  await page.addInitScript(state=>{
    if (!sessionStorage.getItem('garden-old-test')) {
      localStorage.setItem('jbq.garden.players.v1',JSON.stringify({p1:{updatedAt:1,state}}));
      sessionStorage.setItem('garden-old-test','1');
    }
  },old);
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  expect(await snapshot(page)).toMatchObject({profile:'Robin',day:1,planted:30,mature:5});
});

test('introduces a planted island, shows its statistics, and asks for a mode each calendar day',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await tap(page,'GardenProfiles','profile:p1');
  await tap(page,'GardenSetup','points:10');
  await tap(page,'GardenSetup','points:30');
  await tap(page,'GardenSetup','accept');
  await sceneActive(page,'GardenHud');
  expect(await snapshot(page)).toMatchObject({planted:30,mature:5,enabled:[20],hud:{panel:'garden-help'}});

  const starters=await page.evaluate(key=>{
    const {plants}=JSON.parse(localStorage.getItem(key)!).p1.state as {plants:number[][]};
    return plants.map(([id,stage])=>({id,stage}));
  },gardenSaveKey);
  const stagesByRegion=new Map<string,number[]>();
  for (const {id,stage} of starters) {
    const question=questions.find(q=>q.id===id)!;
    expect(question.points).toBe(20);
    const stages=stagesByRegion.get(question.region) ?? [];
    stages.push(stage);
    stagesByRegion.set(question.region,stages);
  }
  expect(stagesByRegion.size).toBe(5);
  for (const stages of stagesByRegion.values()) expect(stages.sort()).toEqual([1,1,1,2,2,4]);
  const readTerrains=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).p1.state.plannerLayout.terrain as Record<string,string>,gardenSaveKey);
  const terrains=await readTerrains();
  expect(new Set(Object.values(terrains)).size).toBeGreaterThan(1);

  for (let i=0;i<5;i++) await hud(page,'help-next');
  expect((await snapshot(page)).hud?.title).toBe('Collect and plant seeds');
  await hud(page,'help-dismiss');
  await hud(page,'mode-study');
  expect(await snapshot(page)).toMatchObject({mode:'study'});
  await hud(page,'main-menu');
  await hud(page,'text:Garden statistics');
  const menuChoices=(await snapshot(page)).hud?.choices.map(choice=>choice.id);
  for (const removed of ['menu-regions','menu-advanced','switch-profile','menu-close']) {
    expect(menuChoices).not.toContain(removed);
  }
  await hud(page,'menu-configure');
  expect((await snapshot(page)).hud).toMatchObject({title:'Configure',choices:expect.arrayContaining([{id:'volume-music',label:'Music',value:100},{id:'volume-effects',label:'Sound effects',value:100}])});
  await hud(page,'close');
  await hud(page,'menu-seeds');
  expect((await snapshot(page)).hud?.body).toContain('don’t have any seeds yet');
  await hud(page,'back');
  await hud(page,'menu-help');
  expect((await snapshot(page)).hud?.panel).toBe('garden-help');
  await hud(page,'help-dismiss');
  await hud(page,'close');
  await advanceDay(page);
  expect(await snapshot(page)).toMatchObject({day:2,mode:'study',hud:{panel:undefined}});

  async function reopen() {
    await page.reload();
    await titleToProfiles(page);
    await tap(page,'GardenProfiles','profile:p1');
    await hud(page,'continue');
  }
  await reopen();
  expect(await snapshot(page)).toMatchObject({day:2,mode:'study',hud:{panel:undefined}});
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'));
  await reopen();
  const beforeRebuild=await snapshot(page);
  expect(beforeRebuild).toMatchObject({day:3,wilting:12,hud:{panel:'play-mode'}});
  await hud(page,'mode-quiz');

  await hud(page,'main-menu');
  await hud(page,'menu-settings');
  await hud(page,'rebuild-island');
  await tap(page,'GardenSetup','accept');
  await tap(page,'GardenSetup','confirm-yes');
  expect(await snapshot(page)).toMatchObject({planted:30,mature:beforeRebuild.mature,wilting:12,enabled:[20],hud:{panel:'play-mode'}});
  expect(await readTerrains()).toEqual(terrains);
  await hud(page,'mode-study');
});

test('migrates a legacy Phaser save to the regional map and preserves garden progress',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  const questions=rawQuestions as GardenQuestion[];
  const old=createGarden(31,localDateString(new Date()),[10,20,30],questions);
  old.edition='phaser';
  old.position='15,15';
  const question=questions[0];
  const plant=old.plants[question.id];
  plant.state='young';
  plant.plantedDay=2;
  plant.lastCareDay=3;
  old.progress[question.id].quoteIndex=2;
  old.seeds.push({points:question.points,kind:{...plant.kind},count:4});
  const world=gardenWorldFromLayout(bundledLayout as PlannerLayout,{seed:old.seed,questions,schedule:JBQ_SCHEDULE,date:new Date(`${testDate}T12:00:00`)});
  await saveGarden(page,old);
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  expect(await snapshot(page)).toMatchObject({profile:'Robin',day:1,planted:1,position:`${world.origin.q},${world.origin.r}`,
    seeds:[expect.objectContaining({points:question.points,count:4})]});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('jbq.garden.players.v2') ?? '{}').p1.state);
  expect(saved.worldLayout).toBe('regional');
});

test('automatically adds a seed on the third mature watering and clears the tracker and notice',async({page},info)=>{
  await seedProfiles(page,{names:['Robin']});
  const questions=rawQuestions as GardenQuestion[];
  const old=createGarden(31,localDateString(new Date()),[10,20,30],questions);
  old.edition='phaser';
  old.worldLayout='regional';
  const world=gardenWorldFromLayout(bundledLayout as PlannerLayout,{seed:old.seed,questions,schedule:JBQ_SCHEDULE,date:new Date(`${testDate}T12:00:00`)});
  const questionHex=world.tiles.find(tile=>tile.question?.id===firstPlant.questionId)!;
  old.position=`${questionHex.q},${questionHex.r}`;
  old.day=3;
  const plant=old.plants[questionHex.question!.id];
  plant.state='mature';
  plant.matureCareCount=2;
  plant.lastCareDay=old.day-1;
  old.progress[questionHex.question!.id].lastActionDay=old.day-1;
  await saveGarden(page,old);
  await page.goto(gardenUrl);
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await page.emulateMedia({reducedMotion:'reduce'});
  await selectRegionTile(page,tileId(questionHex));
  const question=questions.find(row=>row.id===questionHex.question?.id)!;
  await expectPlantArtworkFits(page);
  await page.screenshot({path:info.outputPath('desktop-mature.png')});
  const illustrationGeometry=()=>page.evaluate(()=>{
    const scene=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const image=layout.getByName('plant-illustration') as Phaser.GameObjects.Image;
    const source=image.frame.source;
    return {
      scale:image.scaleX,
      anchorX:image.x-(image.frame.cutX+image.width/2-source.width/2)*image.scaleX,
      anchorY:image.y-(image.frame.cutY+image.height/2-source.height/2)*image.scaleY,
    };
  });
  expect(await seedPips(page)).toEqual([true,true,false]);
  expect(await page.evaluate(()=>{
    const hud=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=hud.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    const box=(name:string)=>(layout.getByName(name) as Phaser.GameObjects.Rectangle).getBounds();
    return box('plant-seed').right<box('seed-pip:0').left && box('seed-pip:2').right<box('water').left;
  })).toBe(true);
  const before=await illustrationGeometry();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await hud(page,'water');
  let quiz=(await snapshot(page)).hud!;
  await hud(page,quiz.choices.find(option=>option.label===question.a)!.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({hud:{panel:'tend'},seeds:[expect.objectContaining({points:question.points,count:1})]});
  expect(await seedPips(page)).toEqual([true,true,true]);
  const notice=()=>page.evaluate(()=>{
    const hud=window.__gardenGame!.scene.getScene('GardenHud');
    const banner=hud.children.getByName('garden-notice') as Phaser.GameObjects.Container|undefined;
    return banner?.active ? (banner.list[1] as Phaser.GameObjects.Text).text : undefined;
  });
  expect(await notice()).toContain('Seed added to your pouch');
  expect(await illustrationGeometry()).toEqual(before);
  await page.waitForFunction(()=>{
    const scene=window.__gardenGame!.scene.getScene('GardenHud');
    const layout=scene.children.getAll().find(object=>object.type==='Container') as Phaser.GameObjects.Container;
    return !layout.getByName('watering-drop');
  });
  expect(await illustrationGeometry()).toEqual(before);
  expect((await snapshot(page)).hud!.choices.map(option=>option.id)).not.toContain('harvest');
  await expect.poll(()=>seedPips(page)).toEqual([false,false,false]);
  await expect.poll(notice).toBeUndefined();
  await hud(page,'plant-seed');
  await hud(page,'continue-replant');
  await hud(page,'seed:0');
  quiz=(await snapshot(page)).hud!;
  await hud(page,quiz.choices.find(option=>option.label===question.a)!.id);
  expect(await snapshot(page)).toMatchObject({selectedState:'seedling',hud:{panel:'tend'},seeds:[]});
});

test('shares a new Phaser garden between linked devices', async ({browser,baseURL}) => {
  const server=new FakeFamilyServer();
  const contexts=await Promise.all([browser.newContext({baseURL,serviceWorkers:'block'}),browser.newContext({baseURL,serviceWorkers:'block'})]);
  try {
    for (const context of contexts) {
      await context.addInitScript(()=>{
        (window as Window & {__familySyncFakeUrl?:string}).__familySyncFakeUrl=location.origin+'/__garden-family';
      });
      await context.route('**/__garden-family/**',async route=>{
        const request=route.request();
        const response=await server.fetch(request.url().replace('/__garden-family',''),{
          method:request.method(),headers:await request.allHeaders(),body:request.postData() ?? undefined,
        });
        await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
      });
    }
    const source=await contexts[0].newPage();
    await seedProfiles(source,{names:['Alex']});
    await source.goto('/garden.html?syncfake=1');
    await titleToProfiles(source);
    await tap(source,'GardenProfiles','family-sync');
    await source.getByRole('button',{name:'Make a family',exact:true}).click();
    await source.getByRole('button',{name:'Show code and QR',exact:true}).click();
    const code=await source.getByText(/^[A-Z]{3,8}(?:-[A-Z]{3,8}){3}$/).textContent();
    await source.getByRole('button',{name:'Close',exact:true}).click();
    const id=await source.evaluate(()=>JSON.parse(localStorage.getItem('hub.profiles') ?? '[]')[0].id as string);
    await openProfile(source,id);
    await advanceDay(source);
    await expect.poll(async()=>{
      const response=await server.fetch('http://family.test/v1/family',{headers:{Authorization:`Family ${code}`}});
      const records=(await response.json()).profiles;
      return records.some((record:{data?:{garden?:{day?:number;edition?:string}}})=>
        record.data?.garden?.day===1 && record.data.garden.edition==='phaser');
    },{timeout:15_000}).toBe(true);
    const destination=await contexts[1].newPage();
    await destination.goto(`/garden.html?syncfake=1&join=${encodeURIComponent(code!)}`);
    await destination.getByRole('button',{name:'Join a family',exact:true}).click();
    await expect(destination.getByText('Joined. Profiles and progress are syncing.')).toBeVisible();
    await destination.getByRole('button',{name:'Close',exact:true}).click();
    if (await destination.evaluate(()=>window.__gardenGame?.scene.isActive('GardenTitle'))) await titleToProfiles(destination);
    await openProfile(destination,id);
    expect(await snapshot(destination)).toMatchObject({profile:'Alex',day:2});
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
});
