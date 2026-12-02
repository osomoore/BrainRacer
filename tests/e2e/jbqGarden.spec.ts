import { expect, test } from '@playwright/test';
import rawQuestions from '../../src/data/jbq.json' with { type: 'json' };
import type { GardenQuestion } from '../../apps/garden/questions';
import { installGamepadMock, setPad } from './gamepadMock';
import { seedProfiles } from './profiles';
import { FakeFamilyServer } from '../../shared/sync/fake';
import { createGarden } from '../../apps/garden/rules';

test('launches the garden, studies a plant, and saves its growth across days', async ({page}) => {
  await seedProfiles(page,{names:['Robin','Sam']});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install();
  await page.goto('/');
  await page.locator('[data-game="garden"]').click();
  await expect(page).toHaveURL(/garden\.html$/);
  await page.getByRole('button',{name:'Robin',exact:true}).click();
  await expect(page.getByRole('heading',{name:'My garden'})).toBeVisible();
  const categories=page.getByRole('button',{name:'Trees · 30 pt'});
  await categories.click();
  await expect(categories).toHaveAttribute('aria-pressed','false');
  await categories.click();
  await expect(categories).toHaveAttribute('aria-pressed','true');

  await page.getByRole('button',{name:'Nearby plants'}).click();
  const candidate=page.getByRole('dialog').getByRole('button',{name:/Q\d+ .* Wild/}).first();
  const id=Number((await candidate.textContent())?.match(/^Q(\d+)/)?.[1]);
  const row=(rawQuestions as GardenQuestion[]).find(q=>q.id===id)!;
  await candidate.click();
  await page.getByRole('button',{name:'Cultivate',exact:true}).click();
  await page.getByRole('button',{name:/^Native /}).click();
  let dialog=page.getByRole('dialog');
  const answer=row.sections?.[0] ?? row.verse ?? row.a;
  await dialog.locator('.choices button').filter({hasNotText:answer}).first().click();
  await expect(dialog.getByRole('button',{name:answer,exact:true})).toHaveClass(/correct/);
  await dialog.getByRole('button',{name:'Back to the garden'}).click();
  await expect(page.locator('#tile-info')).toContainText('Try other plants');
  await page.clock.fastForward(30_100);
  await page.getByRole('button',{name:'Cultivate',exact:true}).click();
  await page.getByRole('button',{name:/^Native /}).click();
  await dialog.getByRole('button',{name:answer,exact:true}).click();
  await expect(page.locator('#planted')).toHaveText('1');
  await expect(page.locator('#tile-info')).toContainText('Seedling');
  await page.getByRole('button',{name:'Next day',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Garden day 2'})).toBeVisible();
  await dialog.getByRole('button',{name:'Back to the garden'}).click();
  await page.getByRole('button',{name:'Water',exact:true}).click();
  const second = row.sections?.[1] ?? answer;
  await dialog.getByRole('button',{name:second,exact:true}).click();
  await expect(page.locator('#tile-info')).toContainText('Young');
  await page.reload();
  await page.getByRole('button',{name:'Robin',exact:true}).click();
  dialog=page.getByRole('dialog');
  await expect(page.locator('#day')).toHaveText('Day 2');
  await expect(page.locator('#tile-info')).toContainText('Young');
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button',{name:'Switch profile',exact:true}).click();
  await page.getByRole('button',{name:'Sam',exact:true}).click();
  await expect(page.locator('#day')).toHaveText('Day 1');
  await expect(page.locator('#planted')).toHaveText('0');
});

test('tends a plant using only the controller and opens the garden tools', async ({page}) => {
  await installGamepadMock(page,1);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/garden.html?jbqDate=2026-12-02');
  const sample=()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const press=async(index:number)=>{
    await setPad(page,0,{buttons:{[index]:1}});
    await sample();
    await setPad(page,0,{buttons:{[index]:0}});
    await sample();
  };
  await expect(page.getByRole('button',{name:'New profile',exact:true})).toBeFocused();
  await press(0);
  await expect(page.getByRole('button',{name:'A',exact:true})).toBeFocused();
  await press(0);
  await press(9);
  await expect(page.getByRole('heading',{name:'My garden'})).toBeVisible();
  await expect(page.locator('#player-profile')).toHaveText('A');
  await press(2);
  const dialog=page.getByRole('dialog');
  const nearby=dialog.getByRole('button',{name:/^Q\d+/}).first();
  await expect(nearby).toBeFocused();
  const id=Number((await nearby.textContent())?.match(/^Q(\d+)/)?.[1]);
  const question=(rawQuestions as GardenQuestion[]).find(q=>q.id===id)!;
  await press(0);
  await expect(dialog.getByRole('button',{name:'Cultivate',exact:true})).toBeFocused();
  await press(0);
  await expect(dialog.getByRole('button',{name:/^Native /})).toBeFocused();
  await press(0);
  const answer=question.sections?.[0] ?? question.verse ?? question.a;
  const optionButtons=dialog.locator('.choices button');
  await expect(optionButtons.first()).toBeFocused();
  const choices=await optionButtons.allTextContents();
  expect(choices).toContain(answer);
  for (let i=0;i<choices.indexOf(answer);i++) {
    await press(13);
    await expect(optionButtons.nth(i+1)).toBeFocused();
  }
  await expect(dialog.getByRole('button',{name:answer,exact:true})).toBeFocused();
  await press(0);
  await expect(page.locator('#planted')).toHaveText('1');
  await press(9);
  await expect(dialog.getByRole('heading',{name:'Garden tools'})).toBeVisible();
  await press(13);
  await expect(dialog.getByRole('button',{name:'Next day',exact:true})).toBeFocused();
  await press(0);
  await expect(dialog.getByRole('heading',{name:'Garden day 2'})).toBeVisible();
  await press(1);
  await expect(dialog).not.toBeVisible();
});

test.describe('phone layout',()=>{
  test.use({viewport:{width:390,height:720},hasTouch:true,isMobile:true});
  test('opens plant actions and garden tools in a touch sheet',async({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/');
    await page.getByRole('button',{name:'JBQ Garden',exact:true}).tap();
    await page.getByRole('button',{name:'New profile',exact:true}).tap();
    await page.getByRole('textbox',{name:'Name',exact:true}).fill('Mira');
    await page.getByRole('button',{name:'Create profile',exact:true}).tap();
    await expect(page.locator('#player-profile')).toHaveText('Mira');
    await page.getByRole('button',{name:'Tools',exact:true}).tap();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('button',{name:'Study categories',exact:true}).tap();
    const trees=dialog.getByRole('button',{name:'Trees · 30 pt'});
    await trees.tap();
    await expect(trees).toHaveAttribute('aria-pressed','false');
    await trees.tap();
    await dialog.getByRole('button',{name:'Close',exact:true}).tap();
    await page.getByRole('button',{name:'Nearby plants'}).tap();
    await dialog.getByRole('button',{name:/^Q\d+/}).first().tap();
    await dialog.getByRole('button',{name:'Cultivate',exact:true}).tap();
    await dialog.getByRole('button',{name:/^Native /}).tap();
    await expect(dialog.locator('.choices button')).toHaveCount(4);
  });
});

test('assigns the old shared-browser garden to only the chosen profile', async ({page}) => {
  await seedProfiles(page,{names:['Robin','Sam']});
  const old=createGarden(19,new Date().toLocaleDateString('sv-SE'),[10,20,30]);
  old.day=6;
  await page.addInitScript(value=>{
    if (!sessionStorage.getItem('seeded-legacy-garden')) {
      localStorage.setItem('hub.jbqGarden.v1',JSON.stringify(value));
      sessionStorage.setItem('seeded-legacy-garden','true');
    }
  },old);
  await page.goto('/garden.html');
  await page.getByRole('button',{name:'Sam',exact:true}).click();
  await expect(page.locator('#day')).toHaveText('Day 7');
  await page.getByRole('button',{name:'Switch profile',exact:true}).click();
  await page.getByRole('button',{name:'Robin',exact:true}).click();
  await expect(page.locator('#day')).toHaveText('Day 1');
});

test('shares a new Garden profile and saved day between two family devices', async ({browser,baseURL}) => {
  const server = new FakeFamilyServer();
  const contexts = await Promise.all([browser.newContext({baseURL,serviceWorkers:'block'}),browser.newContext({baseURL,serviceWorkers:'block'})]);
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
    await source.goto('/garden.html?syncfake=1');
    await source.getByRole('button',{name:'Family sync',exact:true}).click();
    await source.getByRole('button',{name:'Make a family',exact:true}).click();
    await source.getByRole('button',{name:'Show code and QR',exact:true}).click();
    const code=await source.getByText(/^[A-Z]{3,8}(?:-[A-Z]{3,8}){3}$/).textContent();
    await source.getByRole('button',{name:'Close',exact:true}).click();
    await source.getByRole('button',{name:'New profile',exact:true}).click();
    await source.getByRole('textbox',{name:'Name',exact:true}).fill('Alex');
    await source.getByRole('button',{name:'Create profile',exact:true}).click();
    await source.getByRole('button',{name:'Next day',exact:true}).click();
    await source.getByRole('button',{name:'Back to the garden',exact:true}).click();
    await expect.poll(async()=>{
      const response=await server.fetch('http://family.test/v1/family',{headers:{Authorization:`Family ${code}`}});
      const records=(await response.json()).profiles;
      return records.some((record:{data?:{garden?:{day?:number}}})=>record.data?.garden?.day===1);
    },{timeout:15_000}).toBe(true);
    const destination=await contexts[1].newPage();
    await destination.goto(`/garden.html?syncfake=1&join=${encodeURIComponent(code!)}`);
    await destination.getByRole('button',{name:'Join a family',exact:true}).click();
    await expect(destination.getByText('Joined. Profiles and progress are syncing.')).toBeVisible();
    await destination.getByRole('button',{name:'Close',exact:true}).click();
    await destination.getByRole('button',{name:'Alex',exact:true}).click();
    await expect(destination.locator('#day')).toHaveText('Day 2');
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
});
