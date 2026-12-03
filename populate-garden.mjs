import { chromium } from '@playwright/test';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  try {
    // Load the garden page
    await page.goto('http://localhost:5180/garden.html', { waitUntil: 'networkidle' });
    console.log('1. Loaded garden.html');

    await page.waitForTimeout(2000);

    // Use Phaser game object to navigate directly
    await page.evaluate(async () => {
      return new Promise((resolve) => {
        // Wait for the game to exist
        const checkGame = setInterval(() => {
          if (window.__gardenGame) {
            clearInterval(checkGame);
            console.log('Found game object');

            // Create a profile through the browser's storage and UI
            const profiles = JSON.parse(localStorage.getItem('jbq.shared.profiles.v1') || '{}');
            let testProfileId = null;

            // Check if a test profile already exists
            for (const id in profiles) {
              if (profiles[id].name === 'LiveGarden') {
                testProfileId = id;
                break;
              }
            }

            // If not, create one
            if (!testProfileId) {
              testProfileId = `profile_${Date.now()}`;
              profiles[testProfileId] = { id: testProfileId, name: 'LiveGarden', kind: 'player' };
              localStorage.setItem('jbq.shared.profiles.v1', JSON.stringify(profiles));
              console.log('Created profile:', testProfileId);
            } else {
              console.log('Found existing profile:', testProfileId);
            }

            // Create or update the garden for this profile with mature plants
            const gardensData = JSON.parse(localStorage.getItem('jbq.garden.players.v1') || '{}');

            // Get the question data to know how many plants exist
            const jbqData = JSON.parse(localStorage.getItem('jbq.jbq.v1') || '[]');
            console.log('Questions available:', Array.isArray(jbqData) ? jbqData.length : 'unknown');

            // If we don't have a garden for this profile, we'll need to populate it via the game
            // For now, just navigate to the profile scene and let the game initialize it
            if (!gardensData[testProfileId]) {
              console.log('No garden data yet, will be created by game');
            } else {
              console.log('Garden data exists, updating plants...');
              const garden = gardensData[testProfileId];
              const state = garden.state;

              if (state && state.plants) {
                const plantIds = Object.keys(state.plants);
                let updated = 0;
                for (let i = 0; i < Math.min(15, plantIds.length); i++) {
                  const plantId = plantIds[i];
                  const plant = state.plants[plantId];
                  if (plant && plant.state === 'wild') {
                    plant.state = 'mature';
                    plant.seedReady = true;
                    plant.matureCareCount = 2;
                    plant.youngCareCount = 1;
                    updated++;
                  }
                }
                gardensData[testProfileId].state = state;
                localStorage.setItem('jbq.garden.players.v1', JSON.stringify(gardensData));
                console.log('Updated', updated, 'plants to mature');
              }
            }

            // Navigate to profiles scene
            const game = window.__gardenGame;
            game.scene.start('GardenProfiles');
            console.log('Started GardenProfiles scene');

            // Wait a bit then navigate to play scene with the profile
            setTimeout(() => {
              try {
                const scene = game.scene.getScene('GardenProfiles');
                if (scene && scene.isActive()) {
                  // Find and click the profile
                  // We'll select the first profile which should be our LiveGarden
                  scene.cursor = 0;
                  scene.choose(0);
                  console.log('Selected profile');
                }
              } catch (e) {
                console.log('Could not auto-select profile');
              }
              resolve(true);
            }, 1000);
          }
        }, 100);

        // Timeout after 10 seconds
        setTimeout(() => {
          clearInterval(checkGame);
          resolve(false);
        }, 10000);
      });
    });

    console.log('2. Set up profile and navigated to play scene');

    // Wait for the play scene to load
    await page.waitForTimeout(4000);
    console.log('3. Play scene loaded');

    // Take screenshot
    const screenshotPath = 'C:\\Users\\osomo\\AppData\\Local\\Temp\\claude\\C--Users-osomo-orca-workspaces-BrainRacer-Brain-Racer-Games\\6b10c926-132a-4926-a7af-119af09702f2\\scratchpad\\garden_live2.png';
    await page.screenshot({ path: screenshotPath });
    console.log('4. Screenshot saved to:', screenshotPath);

  } catch (error) {
    console.error('Error:', error.message);
  }

  await browser.close();
})();
