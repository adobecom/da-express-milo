const { test, expect } = require('../utils/test.cjs');
const { runAccessibilityTest } = require('./accessibility.cjs');
const { runSeoChecks } = require('./seo-check.cjs');

class MobileForkBlock {
  constructor(page, selector, uploadId) {
    this.page = page;
    this.wrapper = page.locator(selector);
    this.block = this.wrapper.locator('.floating-button');
    this.header = this.block.locator('.mobile-gating-header');
    this.rows = this.block.locator('.mobile-gating-row');
    this.links = this.block.getByRole('link');
    this.uploadTarget = page.locator(`#${uploadId}`);
  }

  async scrollTo(top) {
    await this.page.evaluate((position) => window.scrollTo({ top: position, behavior: 'instant' }), top);
  }

  async observeUpload() {
    await this.uploadTarget.evaluate((target) => {
      target.dataset.nalaClicks = '0';
      target.addEventListener('click', () => {
        target.dataset.nalaClicks = String(Number(target.dataset.nalaClicks) + 1);
      });
    });
  }
}

async function exerciseFork({ page, baseURL, feature, content, block, variant, platform, tablet = false }) {
  const testUrl = `${baseURL}${feature.path}${process.env.MILO_LIBS || ''}`;
  const expected = content[platform];
  const mobile = platform !== 'desktop';
  await page.addLocatorHandler(page.locator('.adbmsgAEPInvitationPopUp'), async (popup) => {
    await popup.locator('.adbmsgAEPPopUpCloseBtn').click();
  });

  await test.step('Navigate to the dedicated metadata-driven fixture', async () => {
    await page.goto(testUrl, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(testUrl);
    await expect(page.locator('main h1')).toHaveText(content.pageHeading);
    await expect(page).toHaveTitle(content.pageHeading);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    await expect(page.locator('meta[name="desktop-floating-cta"]')).toHaveAttribute('content', variant);
  });

  await test.step('Verify platform metadata, per-field fallback and layout', async () => {
    await expect(block.wrapper).toHaveCount(1);
    await expect(block.wrapper).toHaveAttribute('data-audience', mobile ? 'mobile' : 'desktop');
    await expect(block.block).toHaveAttribute('data-block-status', 'loaded');
    await expect(block.block).toBeInViewport();
    await expect(block.rows).toHaveCount(mobile ? 2 : 0);
    if (mobile) {
      await expect(block.wrapper).toHaveClass(new RegExp(variant));
      await expect(block.header).toHaveText(expected.header);
      await expect(block.links.nth(0)).toHaveClass(/accent/);
      await expect(block.links.nth(1)).toHaveClass(/outline/);
      if (variant === 'mobile-fork-button-unity') {
        await expect(block.rows.locator('.icon, .mobile-gating-text, .mobile-gating-icon-empty')).toHaveCount(0);
      }
    } else {
      await expect(block.wrapper).not.toHaveClass(new RegExp(variant));
    }
    if (tablet) await expect(block.wrapper).toHaveClass(/mobile-fork-button-tablet/);
    for (const text of expected.semantic.texts) {
      await expect(block.block.locator(text.selector).nth(text.nth || 0)).toHaveText(text.text);
    }
    for (const media of expected.semantic.media) {
      await expect(block.block.locator(media.selector)).toBeVisible();
    }
    await expect(block.links).toHaveCount(expected.semantic.interactives.length);
    for (const [index, interactive] of expected.semantic.interactives.entries()) {
      await expect(block.links.nth(index)).toHaveAccessibleName(interactive.text);
      await expect.poll(async () => new URL(await block.links.nth(index).getAttribute('href'), testUrl).href)
        .toBe(new URL(interactive.href, testUrl).href);
    }
  });

  await test.step('Check sticky visibility, accessibility and fixture SEO', async () => {
    await block.scrollTo(200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(block.block).toBeInViewport();
    await expect(block.wrapper).not.toHaveAttribute('inert', '');
    await expect(block.wrapper).not.toHaveAttribute('aria-hidden', 'true');
    await runAccessibilityTest({ page, testScope: block.block });
    await runSeoChecks({ page, feature });
  });

  await test.step('Activate the authored destinations and upload integration boundary', async () => {
    await block.observeUpload();
    for (const [index, interactive] of expected.semantic.interactives.entries()) {
      await block.scrollTo(0);
      await expect(block.wrapper).not.toHaveAttribute('inert', '');
      const link = block.links.nth(index);
      if (interactive.delegatesUpload) {
        await link.click();
        await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '1');
        await expect(page).toHaveURL(testUrl);
        await link.focus();
        await expect(link).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '2');
        await expect(page).toHaveURL(testUrl);
      } else {
        await link.focus();
        await expect(link).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(new URL(interactive.href, testUrl).href);
        await expect(page.locator(interactive.href)).toBeInViewport();
        // Finish the fragment visit before resetting scroll for another destination.
        await page.goBack();
        await expect(page).toHaveURL(testUrl);
      }
    }
    if (!expected.semantic.interactives.some((entry) => entry.delegatesUpload)) {
      await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '0');
    }
  });
}

module.exports = { MobileForkBlock, exerciseFork };
