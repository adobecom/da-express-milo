const fs = require('fs/promises');
const { test, expect } = require('../../utils/test.cjs');
const { features } = require('./mini-editor.spec.cjs');
const MiniEditorBlock = require('./mini-editor.page.cjs');
const { runAccessibilityTest } = require('../../libs/accessibility.cjs');
const { runSeoChecks } = require('../../libs/seo-check.cjs');

test.describe('MiniEditorBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} ${feature.tags.join(' ')}`, async ({ page, baseURL, viewport }) => {
      const { data } = feature;
      const block = new MiniEditorBlock(page, feature.selector);
      const testUrl = `${baseURL}${feature.path}${process.env.MILO_LIBS || ''}`;
      const mobile = viewport.width <= 767;
      const carousel = viewport.width <= 1200;
      if (mobile) {
        test.info().annotations.push({
          type: 'a11y-gap',
          description: 'Escape from a focused mobile sheet option does not dismiss the sheet. Backdrop dismissal is covered; passing axe is not a claim of complete modal keyboard support.',
        });
      }
      await block.installServiceMocks(data);
      await page.goto(testUrl, { waitUntil: 'domcontentloaded' });

      await test.step('Verify authored content, seeded quote and named landmark', async () => {
        await expect(page.locator('main h1')).toHaveText(data.heading);
        await expect(page).toHaveTitle(data.heading);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
        await expect(block.block).toHaveAttribute('data-block-status', 'loaded');
        await expect(block.block).toHaveAccessibleName(`${data.blockHeading}${carousel ? ' Quotes Carousel' : ''}`);
        await expect(block.cta).toHaveText(data.cta.text);
        if (mobile) await expect(block.cta).toBeHidden();
        else await expect(block.cta).toHaveAccessibleName(data.cta.text);
        await expect(block.quote).toHaveText(data.quotes[0].quote);
        await expect(block.author).toHaveText(data.quotes[0].author);
        if (carousel) {
          await expect(block.block).toHaveClass(/me-carousel-mode/);
          await expect(block.center.locator('.me-arc-quote')).toHaveText(data.quotes[0].quote);
        } else {
          await expect(block.block).not.toHaveClass(/me-carousel-mode/);
          await expect(block.quote).toBeVisible();
        }
        await block.waitForQuoteActions(data.backgrounds.length - 1);
        await runAccessibilityTest({ page, testScope: block.block });
        await runSeoChecks({ page, feature });
      });

      await test.step('Change font and background through keyboard-accessible options', async () => {
        await block.font.click();
        await expect(block.font).toHaveAttribute('aria-expanded', 'true');
        const fonts = block.options('font', mobile);
        await expect(fonts).toHaveCount(2);
        await fonts.nth(1).focus();
        await page.keyboard.press('Enter');
        await expect(block.font).toHaveAccessibleName('Font style Bold');
        await expect(block.block).toHaveCSS('--me-quote-font', /"anton"/);
        if (!mobile) {
          await page.keyboard.press('Escape');
          await expect(block.font).toBeFocused();
        }
        await expect(block.font).toHaveAttribute('aria-expanded', 'false');
        await block.background.click();
        await expect(block.background).toHaveAttribute('aria-expanded', 'true');
        const swatches = block.options('background', mobile);
        await expect(swatches).toHaveCount(3);
        await swatches.nth(1).focus();
        await page.keyboard.press('Enter');
        await expect(block.background).toHaveAccessibleName(`Background color ${data.backgrounds[1]}`);
        const selectedBackground = await swatches.nth(1).getAttribute('data-bg');
        await expect(block.block).toHaveCSS('--me-card-bg', `url("${selectedBackground}")`);
        if (!mobile) await page.keyboard.press('Escape');
        await expect(block.background).toHaveAttribute('aria-expanded', 'false');
        await block.font.click();
        await expect(block.font).toHaveAttribute('aria-expanded', 'true');
        await runAccessibilityTest({ page, testScope: block.block });
        await block.closePanel(mobile);
        await expect(block.block).toHaveAttribute('data-me-panel', 'none');
      });

      await test.step('Navigate mobile quotes and copy the current quote with attribution', async () => {
        // Desktop projects exercise the responsive carousel too, without an extra device skip.
        if (!carousel) await page.setViewportSize({ width: 600, height: 900 });
        await expect(block.block).toHaveClass(/me-carousel-mode/);
        await block.next.click();
        await expect(block.center.locator('.me-arc-quote')).toHaveText(data.quotes[1].quote);
        await expect(block.center).toHaveAttribute('aria-selected', 'true');
        await block.center.locator('.me-quote-wrap').focus();
        await expect(block.center.locator('.me-quote-wrap')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('html')).toHaveAttribute('data-nala-clipboard', `${data.quotes[1].quote} \u2014 ${data.quotes[1].author}`);
        await block.previous.click();
        await expect(block.center.locator('.me-arc-quote')).toHaveText(data.quotes[0].quote);
      });

      await test.step('Download a real PNG and follow the authored CTA', async () => {
        await block.download.focus();
        const downloadPromise = page.waitForEvent('download');
        await page.keyboard.press('Enter');
        const download = await downloadPromise;
        expect(await download.failure()).toBeNull();
        expect(download.suggestedFilename()).toMatch(/\.png$/);
        const bytes = await fs.readFile(await download.path());
        expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
        // The authored header CTA is intentionally hidden below the tablet breakpoint.
        await page.setViewportSize({ width: 1280, height: 900 });
        await expect(block.cta).toBeVisible();
        await block.cta.click();
        await expect(page).toHaveURL(new URL(data.cta.href, testUrl).href);
      });
    });

    test(`Empty template results remove the unusable editor ${feature.tags.join(' ')}`, async ({ page, baseURL }) => {
      const block = new MiniEditorBlock(page, feature.selector);
      await block.installServiceMocks(feature.data, true);
      await page.goto(`${baseURL}${feature.path}${process.env.MILO_LIBS || ''}`, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveTitle(feature.data.heading);
      await expect(block.block).toHaveCount(0);
      await expect(page.locator('main h1')).toHaveCount(0);
      await expect(page.locator('#design-destination')).toBeVisible();
    });
  }
});
