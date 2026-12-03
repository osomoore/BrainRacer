import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // Navigate to garden - this will also set up localStorage
    await page.goto('http://localhost:5180/garden.html', { waitUntil: 'networkidle' });
    console.log('1. Loaded garden.html');
    await page.waitForTimeout(1000);

    // Create a profile and garden via JavaScript injection
    await page.evaluate(async () => {
      // Create profile
      const profileId = 'test-profile-' + Date.now();
      const profiles = JSON.parse(localStorage.getItem('jbq.shared.profiles.v1') || '{}');
      profiles[profileId] = {
        id: profileId,
        name: 'Live Demo',
        kind: 'player'
      };
      localStorage.setItem('jbq.shared.profiles.v1', JSON.stringify(profiles));
      console.log('Created profile:', profileId);

      // Create garden data with mature plants
      const gardens = JSON.parse(localStorage.getItem('jbq.garden.players.v1') || '{}');

      // Create a basic garden structure
      const seed = Math.floor(Math.random() * 0xffffffff);
      const realDate = new Date().toISOString().split('T')[0];

      // Sample garden state with some mature plants
      gardens[profileId] = {
        updatedAt: Date.now(),
        state: {
          v: 2,
          seed: seed,
          day: 20,
          realDate: realDate,
          enabled: [10, 20, 30],
          position: '0,0',
          kinds: [
            ['native-1', 0xdb6977],
            ['native-2', 0xebae53],
            ['native-3', 0xb78bd7],
            ['native-4', 0xf7df8d],
            ['native-5', 0xed9572]
          ],
          plants: [
            [1, 4, 0, 1, 15, 2, 1, -1],  // id=1, state=mature(4), kind=0, plantedDay=1, lastCareDay=15, matureCareCount=2, youngCareCount=1
            [2, 4, 1, 1, 15, 2, 1, -1],
            [3, 4, 2, 1, 15, 2, 1, -1],
            [4, 4, 3, 1, 15, 2, 1, -1],
            [5, 4, 4, 1, 15, 2, 1, -1],
            [6, 3, 0, 5, 10, 0, 1, -1],  // id=6, state=young(3)
            [7, 3, 1, 5, 10, 0, 1, -1],
            [8, 2, 2, 10, 10, 0, 0, -1], // id=8, state=seedling(2)
            [9, 2, 3, 10, 10, 0, 0, -1],
            [10, 1, 4, 15, 15, 0, 0, -1] // id=10, state=wild(1)
          ],
          seeds: [
            [10, 0, 1],
            [20, 1, 1],
            [30, 2, 1]
          ],
          unlocked: [],
          decorations: {},
          paths: [],
          progress: []
        }
      };

      localStorage.setItem('jbq.garden.players.v1', JSON.stringify(gardens));

      // Set this as the last profile
      localStorage.setItem('jbqGarden.lastProfile', profileId);

      console.log('Created garden with plants for profile:', profileId);
      return profileId;
    });

    console.log('2. Created profile and garden via localStorage');
    await page.waitForTimeout(1000);

    // Reload the page to load the new profile
    await page.reload({ waitUntil: 'networkidle' });
    console.log('3. Reloaded page');
    await page.waitForTimeout(2000);

    // Press A to click Play
    await page.click('body');
    await page.keyboard.press('KeyA');
    console.log('4. Pressed A to open profiles');
    await page.waitForTimeout(2000);

    // The profile should be automatically selected now, press A again to load it
    await page.keyboard.press('KeyA');
    console.log('5. Pressed A to load profile');
    await page.waitForTimeout(4000);

    // Take a screenshot
    await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_live4.png' });
    console.log('6. Screenshot saved');

  } catch (error) {
    console.error('Error:', error.message);
    console.error(error);
    // Try to take a screenshot anyway
    try {
      await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_error3.png' });
      console.log('Error screenshot saved');
    } catch (e) {
      console.error('Could not take error screenshot:', e.message);
    }
  }

  await browser.close();
})();
