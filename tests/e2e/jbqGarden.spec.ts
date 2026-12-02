import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import rawQuestions from '../../src/data/jbq.json' with { type: 'json' };
import { localDateString } from '../../src/challenge/jbqScope';
import { createGarden } from '../../apps/garden/rules';
import type { GardenQuestion } from '../../apps/garden/questions';
import type { GardenPlayScene } from '../../apps/garden/GardenPlayScene';
import { FakeFamilyServer } from '../../shared/sync/fake';
import { installGamepadMock, setPad } from './gamepadMock';
import { seedProfiles } from './profiles';

declare global {
  interface Window { __gardenGame?: Phaser.Game }
}

const testDate='2026-12-02';
const gardenUrl=`/garden.html?jbqDate=${testDate}`;

function sceneActive(page:Page,key:string) {
  return page.waitForFunction(key=>window.__gardenGame?.scene.isActive(key)===true,key);
}
function snapshot(page:Page) {
  return page.evaluate(()=> (window.__gardenGame!.scene.getScene('GardenPlay') as GardenPlayScene).snapshot());
}
async function tap(page:Page,scene:string,widget:string,touch=false) {
  const point = await page.waitForFunction(({scene,widget})=>{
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
    return {x:rect.left+bounds.centerX*rect.width/game.scale.width,y:rect.top+bounds.centerY*rect.height/game.scale.height};
  },{scene,widget});
  const coordinates=await point.jsonValue();
  if(!coordinates)throw new Error(`No bounds for ${scene} / ${widget}`);
  const {x,y}=coordinates;
  if (touch) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
}
const hud=(page:Page,widget:string,touch=false)=>tap(page,'GardenHud',widget,touch);
async function titleToProfiles(page:Page,touch=false) {
  await tap(page,'GardenTitle','play',touch);
  await sceneActive(page,'GardenProfiles');
}
async function openProfile(page:Page,id:string,touch=false) {
  await tap(page,'GardenProfiles',`profile:${id}`,touch);
  await sceneActive(page,'GardenHud');
}
async function pickPlant(page:Page) {
  await hud(page,'nearby');
  const nearby=(await snapshot(page)).hud!.choices.find(option=>option.id.startsWith('question:') && option.label.endsWith('Wild'))!;
  await hud(page,nearby.id);
  await hud(page,'cultivate');
  await hud(page,'native');
  const state=await snapshot(page);
  const question=(rawQuestions as GardenQuestion[]).find(q=>q.id===state.questionId)!;
  const answer=question.sections?.[0] ?? question.verse ?? question.a;
  return {question,answer,options:state.hud!.choices};
}

test('opens a shared profile, tends a plant in Phaser, and saves its growth',async({page})=>{
  await seedProfiles(page,{names:['Robin','Sam']});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:'JBQ Garden',exact:true}).click();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  await hud(page,'tools');
  await hud(page,'categories');
  await hud(page,'points:30');
  expect((await snapshot(page)).enabled).not.toContain(30);
  await hud(page,'points:30');
  await hud(page,'close');
  const plant=await pickPlant(page);
  await hud(page,plant.options.find(option=>option.label!==plant.answer)!.id);
  expect((await snapshot(page)).hud).toMatchObject({panel:'answer',choices:expect.arrayContaining([
    expect.objectContaining({label:plant.answer,tone:'good'}),
  ])});
  await hud(page,'continue');
  await page.evaluate(()=>{
    const real=Date.now.bind(Date);
    Date.now=()=>real()+30_100;
  });
  const retry=await pickPlant(page);
  expect(retry.question.id).toBe(plant.question.id);
  await hud(page,retry.options.find(option=>option.label===plant.answer)!.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({planted:1,selectedState:'seedling'});
  await hud(page,'tools');
  await hud(page,'next-day');
  await hud(page,'continue');
  await hud(page,'tend');
  await hud(page,'water');
  const quiz=(await snapshot(page)).hud!;
  await hud(page,quiz.choices.find(option=>option.label===(plant.question.sections?.[1] ?? plant.answer))!.id);
  await expect.poll(()=>snapshot(page)).toMatchObject({day:2,selectedState:'young'});
  await page.reload();
  await titleToProfiles(page);
  await openProfile(page,'p1');
  expect(await snapshot(page)).toMatchObject({profile:'Robin',day:2,selectedState:'young'});
  await hud(page,'tools');
  await hud(page,'profiles');
  await hud(page,'switch-profile');
  await openProfile(page,'p2');
  expect(await snapshot(page)).toMatchObject({profile:'Sam',day:1,planted:0});
});

test('plays a garden with a controller through the native menus',async({page})=>{
  await seedProfiles(page,{names:['Robin']});
  await installGamepadMock(page,1);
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
  await press(2);
  let view=await snapshot(page);
  expect(view.hud?.panel).toBe('nearby');
  const id=Number(view.hud?.focused?.split(':')[1]);
  const question=(rawQuestions as GardenQuestion[]).find(q=>q.id===id)!;
  await press(0);
  await expect.poll(async()=>(await snapshot(page)).hud?.panel).toBe('tend');
  await press(0);
  await press(0);
  view=await snapshot(page);
  const answer=question.sections?.[0] ?? question.verse ?? question.a;
  expect(view.hud?.panel).toBe('quiz');
  const index=view.hud!.choices.findIndex(option=>option.label===answer);
  expect(index).toBeGreaterThanOrEqual(0);
  for(let i=0;i<index;i++)await press(13);
  await press(0);
  await expect.poll(()=>snapshot(page)).toMatchObject({planted:1});
  await press(9);
  expect((await snapshot(page)).hud?.panel).toBe('tools');
  await press(13);
  await press(0);
  await expect.poll(()=>snapshot(page)).toMatchObject({day:2,hud:{panel:'day'}});
  await press(1);
  expect((await snapshot(page)).hud?.panel).toBeUndefined();
});

test.describe('landscape touch',()=>{
  test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  test('creates a profile and answers from four visible choices in landscape',async({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/');
    await page.getByRole('button',{name:'JBQ Garden',exact:true}).tap();
    await titleToProfiles(page,true);
    await tap(page,'GardenProfiles','new-profile',true);
    await tap(page,'GardenProfiles','text:M',true);
    await tap(page,'GardenProfiles','create-profile',true);
    await sceneActive(page,'GardenHud');
    expect(await snapshot(page)).toMatchObject({profile:'M',day:1});
    await hud(page,'weekly',true);
    const destination=(await snapshot(page)).selected;
    const hex=await page.evaluate(id=>{
      const game=window.__gardenGame!;
      const scene=game.scene.getScene('GardenPlay');
      const sprite=scene.children.getByName(`hex:${id}`) as Phaser.GameObjects.Image;
      const camera=scene.cameras.main;
      const canvas=game.canvas.getBoundingClientRect();
      return {x:canvas.left+(sprite.x-camera.worldView.x)*camera.zoom*canvas.width/game.scale.width,
        y:canvas.top+(sprite.y-camera.worldView.y)*camera.zoom*canvas.height/game.scale.height};
    },destination);
    await page.touchscreen.tap(hex.x,hex.y);
    await hud(page,'cultivate',true);
    await hud(page,'native',true);
    const state=await snapshot(page);
    expect(state.hud?.choices).toHaveLength(4);
    const visible=await page.evaluate(()=>{
      const game=window.__gardenGame!;
      const scene=game.scene.getScene('GardenHud');
      const containers=scene.children.getAll().filter(object=>object.type==='Container') as Phaser.GameObjects.Container[];
      return containers.flatMap(group=>group.list).filter(object=>object.name.startsWith('answer:')).every(object=>{
        const box=(object as Phaser.GameObjects.Rectangle).getBounds();
        return box.left>game.scale.width*.43 && box.right<game.scale.width && box.top>=0 && box.bottom<=game.scale.height;
      }) && containers.flatMap(group=>group.list).filter(object=>object.name.startsWith('answer:')).length===4;
    });
    expect(visible).toBe(true);
    const row=(rawQuestions as GardenQuestion[]).find(question=>question.id===state.questionId)!;
    const answer=row.sections?.[0] ?? row.verse ?? row.a;
    await hud(page,state.hud!.choices.find(option=>option.label===answer)!.id,true);
    await expect.poll(()=>snapshot(page)).toMatchObject({planted:1});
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
  expect(await snapshot(page)).toMatchObject({profile:'Robin',day:1,planted:0});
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
    await hud(source,'tools');
    await hud(source,'next-day');
    await hud(source,'continue');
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
