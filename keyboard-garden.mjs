import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  try {
    // Navigate to garden
    await page.goto('http://localhost:5180/garden.html', { waitUntil: 'networkidle' });
    console.log('1. Loaded garden.html');
    await page.waitForTimeout(2000);

    // Click on the page to give it focus
    await page.click('body');

    // Press 'A' key (or Space/Enter) to activate Play button
    await page.keyboard.press('KeyA');
    console.log('2. Pressed A to activate Play');
    await page.waitForTimeout(2000);

    // Press 'A' again to create a new profile
    await page.keyboard.press('KeyA');
    console.log('3. Pressed A to select New profile');
    await page.waitForTimeout(1500);

    // Type profile name
    await page.keyboard.type('Test');
    console.log('4. Typed profile name: Test');
    await page.waitForTimeout(500);

    // Press 'A' to confirm and create profile
    await page.keyboard.press('KeyA');
    console.log('5. Pressed A to create profile');
    await page.waitForTimeout(4000);

    // Take a screenshot
    await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_live4.png' });
    console.log('6. Screenshot saved');

  } catch (error) {
    console.error('Error:', error.message);
    // Try to take a screenshot anyway
    try {
      await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_error2.png' });
      console.log('Error screenshot saved');
    } catch (e) {
      console.error('Could not take error screenshot:', e.message);
    }
  }

  await browser.close();
})();
