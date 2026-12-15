const { test, devices } = require('../../utils/test.cjs');
const { features, content } = require('./mobile-fork-button-os-split.spec.cjs');
const MobileForkButtonOsSplitBlock = require('./mobile-fork-button-os-split.page.cjs');
const { exerciseFork } = require('../../libs/mobile-fork.cjs');

test.describe('MobileForkButtonOsSplitBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} ${feature.tags.join(' ')}`, async ({ page, baseURL, userAgent }) => {
      let platform = 'desktop';
      if (/Android/.test(userAgent)) platform = 'android';
      else if (/iPhone|iPad/.test(userAgent)) platform = 'ios';
      await exerciseFork({
        page,
        baseURL,
        feature,
        content,
        platform,
        variant: 'mobile-fork-button-os-split',
        block: new MobileForkButtonOsSplitBlock(page, feature.selector),
      });
    });
  }

  // Desktop-only CI must still exercise both OS-specific metadata branches.
  for (const [device, platform] of [['Pixel 5', 'android'], ['iPhone 12', 'ios']]) {
    test.describe(device, () => {
      test.use({ userAgent: devices[device].userAgent, viewport: devices[device].viewport });
      for (const feature of features) {
        test(`${device} ${feature.name} @mobile-fork-button-os-split @express`, async ({ page, baseURL }) => {
          await exerciseFork({
            page,
            baseURL,
            feature,
            content,
            platform,
            variant: 'mobile-fork-button-os-split',
            block: new MobileForkButtonOsSplitBlock(page, feature.selector),
          });
        });
      }
    });
  }
});
