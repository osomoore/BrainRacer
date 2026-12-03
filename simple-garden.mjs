import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  try {
    // Navigate to garden
    await page.goto('http://localhost:5180/garden.html', { waitUntil: 'networkidle' });
    console.log('1. Loaded garden.html');
    await page.waitForTimeout(3000);

    // Click in the center where the Play button should be (using coordinates)
    await page.mouse.click(728, 434);
    console.log('2. Clicked Play button');
    await page.waitForTimeout(2000);

    // Now we're on the profile selector. Click "New profile" button
    // Look for a button with text "New profile"
    const newProfileLocator = page.locator('text="New profile"');
    const newProfileCount = await newProfileLocator.count();
    console.log('3. Found', newProfileCount, 'New profile buttons');

    if (newProfileCount > 0) {
      await newProfileLocator.click();
      console.log('4. Clicked New profile');
      await page.waitForTimeout(1500);

      // Type profile name
      await page.keyboard.type('Test');
      console.log('5. Typed profile name');
      await page.waitForTimeout(500);

      // Click Create profile button
      const createLocator = page.locator('text="Create profile"');
      const createCount = await createLocator.count();
      console.log('6. Found', createCount, 'Create profile buttons');

      if (createCount > 0) {
        await createLocator.click();
        console.log('7. Clicked Create profile');
        await page.waitForTimeout(4000);
      }
    }

    // Take a screenshot
    await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_live3.png' });
    console.log('8. Screenshot saved');

  } catch (error) {
    console.error('Error:', error.message);
    // Try to take a screenshot anyway
    try {
      await page.screenshot({ path: 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_error.png' });
      console.log('Error screenshot saved');
    } catch (e) {
      console.error('Could not take error screenshot:', e.message);
    }
  }

  await browser.close();
})();
