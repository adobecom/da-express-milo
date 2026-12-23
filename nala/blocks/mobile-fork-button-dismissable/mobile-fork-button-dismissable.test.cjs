const { test, expect } = require('../../utils/test.cjs');
const { features, resolutionKey } = require('./mobile-fork-button-dismissable.spec.cjs');
const MobileForkButtonDismissableBlock = require('./mobile-fork-button-dismissable.page.cjs');
const { runAccessibilityTest } = require('../../libs/accessibility.cjs');
const { runSeoChecks } = require('../../libs/seo-check.cjs');

const miloLibs = process.env.MILO_LIBS || '';

function showsFork(feature, isMobile, userAgent) {
  return isMobile && (/Android/i.test(userAgent)
    || (feature.data.eligibility !== 'on' && /iPhone|iPad|iPod/i.test(userAgent)));
}

async function verifyContent(block, semantic, testUrl) {
  await expect(block.wrapper).toHaveCount(1);
  await expect(block.block).toHaveAttribute('data-block-status', 'loaded');
  await expect(block.block).toBeVisible();
  await expect(block.wrapper).not.toHaveAttribute('inert', '');
  await expect(block.links).toHaveCount(semantic.interactives.length);
  for (const text of semantic.texts) {
    await expect(block.block.locator(text.selector).nth(text.nth || 0)).toHaveText(text.text);
  }
  for (const media of semantic.media) {
    await expect(block.block.locator(media.selector).nth(media.nth || 0)).toBeVisible();
  }
  for (const interactive of semantic.interactives) {
    const link = block.block.locator(interactive.selector).nth(interactive.nth || 0);
    await expect(link).toBeVisible();
    await expect(link).toHaveAccessibleName(interactive.text);
    const href = await link.getAttribute('href');
    expect(new URL(href, testUrl).href).toBe(new URL(interactive.href, testUrl).href);
  }
}

test.describe('MobileForkButtonDismissableBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} content and platform fallback ${feature.tags}`, async ({
      page, baseURL, isMobile, userAgent,
    }) => {
      const { data } = feature;
      const testUrl = `${baseURL}${feature.path}${miloLibs}`;
      const block = new MobileForkButtonDismissableBlock(page, feature.selector);
      const expectsFork = showsFork(feature, isMobile, userAgent);
      const semantic = expectsFork ? data.semantic : data.fallback.semantic;
      console.info(`[Test Page]: ${testUrl}`);

      await test.step('step-1: Navigate to the metadata-driven fixture', async () => {
        await block.observeResolutions();
        await page.goto(testUrl);
        await expect(page).toHaveURL(testUrl);
        await expect(block.pageHeading).toHaveText(data.pageHeading);
        await expect(block.eligibility).toHaveAttribute('content', data.eligibility);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        await expect(page.locator('meta[name="desktop-floating-cta"]')).toHaveAttribute('content', 'mobile-fork-button-dismissable');
      });

      await test.step('step-2: Verify fork content or normal floating CTA fallback', async () => {
        await verifyContent(block, semantic, testUrl);
        await expect(block.rows).toHaveCount(expectsFork ? 2 : 0);
        if (expectsFork) {
          await expect(block.wrapper).toHaveClass(/mweb-mobile-fork/);
          await expect(block.close).toBeVisible();
          await expect.poll(() => block.bodyOverflow()).toBe('hidden');
          await expect.poll(() => block.wrapper.evaluate((wrapper) => getComputedStyle(wrapper, '::after').position)).toBe('fixed');
          test.info().annotations.push({
            type: 'a11y-gap',
            description: 'The existing .mweb-close is an unnamed anchor without href, role or tabindex; pointer dismissal is covered, but keyboard/assistive-technology dismissal requires a production fix.',
          });
        } else {
          await expect(block.wrapper).not.toHaveClass(/mobile-fork-button/);
          await expect(block.close).toHaveCount(0);
          await expect.poll(() => block.bodyOverflow()).toBe('');
        }
        expect(await block.readResolution(resolutionKey)).toBeNull();
      });

      await test.step('step-3: Accessibility validation', async () => {
        await runAccessibilityTest({ page, testScope: block.block, skipA11yTest: false });
        const firstLink = block.links.first();
        await firstLink.focus();
        await expect(firstLink).toBeFocused();
        if (expectsFork) {
          // Safari's default keyboard mode uses Option-Tab to traverse links.
          await page.keyboard.press(/iPhone|iPad|iPod/i.test(userAgent) ? 'Alt+Tab' : 'Tab');
          await expect(block.links.nth(1)).toBeFocused();
        }
      });

      await test.step('step-4: SEO validation', async () => {
        await runSeoChecks({ page, feature });
      });

      await test.step('step-5: Navigate to the authored local destination', async () => {
        const [interactive] = semantic.interactives;
        await block.links.first().click();
        await expect(page).toHaveURL(new URL(interactive.href, testUrl).href);
        expect(await block.readResolution(resolutionKey)).toBeNull();
        expect(await page.evaluate(() => window.nalaForkResolutions)).toEqual([]);
      });
    });

    for (const action of ['close', 'continue']) {
      test(`[Test Id - ${feature.tcid}-${action}] ${feature.name} ${action} and one-time reload persistence ${feature.tags}`, async ({
        page, baseURL, isMobile, userAgent,
      }) => {
        test.skip(!showsFork(feature, isMobile, userAgent), 'This platform intentionally receives the normal floating CTA.');
        const { data } = feature;
        const testUrl = `${baseURL}${feature.path}${miloLibs}`;
        const block = new MobileForkButtonDismissableBlock(page, feature.selector);

        await test.step('step-1: Navigate and verify the scroll-blocking fork', async () => {
          await block.observeResolutions();
          await page.goto(testUrl);
          await verifyContent(block, data.semantic, testUrl);
          await expect(block.close).toBeVisible();
          await expect.poll(() => block.bodyOverflow()).toBe('hidden');
        });

        await test.step(`step-2: Resolve via ${action} and verify the replacement sticky CTA`, async () => {
          if (action === 'close') {
            await block.close.click();
          } else {
            await block.links.nth(1).focus();
            await page.keyboard.press('Enter');
          }
          await expect(page).toHaveURL(testUrl);
          await expect(block.close).toHaveCount(0);
          await expect(block.rows).toHaveCount(0);
          await expect(block.wrapper).not.toHaveClass(/mweb-mobile-fork/);
          await expect.poll(() => block.bodyOverflow()).toBe('');
          await verifyContent(block, data.sticky.semantic, testUrl);
          await expect.poll(() => page.evaluate(() => window.nalaForkResolutions)).toEqual([{ action }]);
          expect(await block.readResolution(resolutionKey)).toBe(feature.path);
          await runAccessibilityTest({ page, testScope: block.block, skipA11yTest: false });
          await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }));
          await expect(block.block).toBeInViewport();
          const [interactive] = data.sticky.semantic.interactives;
          await block.links.first().click();
          await expect(page).toHaveURL(new URL(interactive.href, testUrl).href);
          await expect(page.locator(interactive.href)).toBeInViewport();
          await block.scrollToTop();
        });

        await test.step('step-3: Consume the saved resolution exactly once on reload', async () => {
          await page.reload();
          await verifyContent(block, data.fallback.semantic, testUrl);
          await expect(block.close).toHaveCount(0);
          await expect(block.rows).toHaveCount(0);
          await expect.poll(() => block.bodyOverflow()).toBe('');
          expect(await block.readResolution(resolutionKey)).toBeNull();
          await page.reload();
          await verifyContent(block, data.semantic, testUrl);
          await expect(block.close).toBeVisible();
          await expect(block.rows).toHaveCount(2);
          await expect.poll(() => block.bodyOverflow()).toBe('hidden');
        });
      });
    }
  }
});
