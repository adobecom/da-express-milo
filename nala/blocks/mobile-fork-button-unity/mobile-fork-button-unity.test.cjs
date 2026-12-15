const { test, devices } = require('../../utils/test.cjs');
const { features, content } = require('./mobile-fork-button-unity.spec.cjs');
const MobileForkButtonUnityBlock = require('./mobile-fork-button-unity.page.cjs');
const { exerciseFork } = require('../../libs/mobile-fork.cjs');

test.describe('MobileForkButtonUnityBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} ${feature.tags.join(' ')}`, async ({ page, baseURL, userAgent, viewport }) => {
      let platform = 'desktop';
      if (/Android/.test(userAgent)) platform = 'android';
      else if (/iPhone|iPad/.test(userAgent) || viewport.width <= 1199) platform = 'ios';
      await exerciseFork({
        page,
        baseURL,
        feature,
        content,
        platform,
        variant: 'mobile-fork-button-unity',
        block: new MobileForkButtonUnityBlock(page, feature.selector),
      });
    });
  }

  for (const [device, platform] of [['Pixel 5', 'android'], ['iPhone 12', 'ios'], ['Desktop Chrome', 'ios']]) {
    test.describe(device === 'Desktop Chrome' ? 'Tablet viewport override' : device, () => {
      const tablet = device === 'Desktop Chrome';
      test.use({
        userAgent: devices[device].userAgent,
        viewport: tablet ? { width: 1024, height: 900 } : devices[device].viewport,
      });
      for (const feature of features) {
        test(`${device} ${feature.name} @mobile-fork-button-unity @express`, async ({ page, baseURL }) => {
          await exerciseFork({
            page,
            baseURL,
            feature,
            content,
            platform,
            tablet,
            variant: 'mobile-fork-button-unity',
            block: new MobileForkButtonUnityBlock(page, feature.selector),
          });
        });
      }
    });
  }
});
