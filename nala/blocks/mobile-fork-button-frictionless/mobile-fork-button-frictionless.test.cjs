const { test, expect, devices } = require('../../utils/test.cjs');
const { features, content } = require('./mobile-fork-button-frictionless.spec.cjs');
const MobileForkButtonFrictionlessBlock = require('./mobile-fork-button-frictionless.page.cjs');
const { runAccessibilityTest } = require('../../libs/accessibility.cjs');
const { runSeoChecks } = require('../../libs/seo-check.cjs');

const miloLibs = process.env.MILO_LIBS || '';

async function exerciseFeature({ page, baseURL, feature, mobile, android }) {
  const testUrl = `${baseURL}${feature.path}${miloLibs}`;
  const block = new MobileForkButtonFrictionlessBlock(page, feature.selector);
  const frictionless = android || feature.data.safariEnabled;
  let mode = 'desktop';
  if (mobile) mode = frictionless ? 'frictionless' : 'legacy';
  const { semantic } = content[mode];

  if (mobile) {
    // Chat invitations can appear asynchronously over the sticky fork CTAs.
    await page.addLocatorHandler(page.locator('.adbmsgAEPInvitationPopUp'), async (popup) => {
      await popup.locator('.adbmsgAEPPopUpCloseBtn').click();
    });
  }

  await test.step('Navigate to the metadata-driven fixture', async () => {
    await page.goto(testUrl, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(testUrl);
    await expect(block.pageHeading).toHaveText(content.pageHeading);
    await expect(page).toHaveTitle(content.pageHeading);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    if (feature.data.safariEnabled) await expect(block.safariMetadata).toHaveAttribute('content', 'on');
    else await expect(block.safariMetadata).toHaveCount(0);
  });

  await test.step('Verify platform selection and frictionless metadata fallback', async () => {
    await expect(block.wrapper).toHaveCount(1);
    await expect(block.wrapper).toHaveAttribute('data-audience', mobile ? 'mobile' : 'desktop');
    await expect(block.block).toHaveAttribute('data-block-status', 'loaded');
    await expect(block.block).toBeVisible();
    await expect(block.rows).toHaveCount(mobile ? 2 : 0);
    await expect(block.links).toHaveCount(semantic.interactives.length);
    if (mobile) {
      await expect(block.wrapper).toHaveClass(/mobile-fork-button-frictionless/);
      await expect(block.header).toHaveText(content.header);
      await expect(block.links.nth(0)).toHaveClass(/accent/);
      await expect(block.links.nth(1)).toHaveClass(/outline/);
    } else {
      await expect(block.wrapper).not.toHaveClass(/mobile-fork-button-frictionless/);
    }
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
  });

  await test.step('Check accessibility and fixture SEO', async () => {
    await runAccessibilityTest({ page, testScope: block.block });
    await runSeoChecks({ page, feature });
  });

  await test.step('Keep the CTA usable while scrolling', async () => {
    await block.scrollTo(200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(block.block).toBeInViewport();
    await expect(block.wrapper).not.toHaveAttribute('inert', '');
    await expect(block.wrapper).not.toHaveAttribute('aria-hidden', 'true');
  });

  await test.step('Exercise CTA navigation and upload click delegation', async () => {
    await block.observeUploadTarget();
    for (const interactive of semantic.interactives) {
      await block.scrollTo(0);
      const link = block.block.locator(interactive.selector).nth(interactive.nth || 0);
      if (interactive.delegatesUpload) {
        const before = page.url();
        await link.click();
        await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '1');
        await expect(page).toHaveURL(before);
        await link.focus();
        await expect(link).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '2');
        await expect(page).toHaveURL(before);
      } else {
        await link.click();
        await expect(page).toHaveURL(new URL(interactive.href, testUrl).href);
        await expect(page.locator(interactive.href)).toBeInViewport();
      }
    }
    if (mode !== 'frictionless') await expect(block.uploadTarget).toHaveAttribute('data-nala-clicks', '0');
  });
}

test.describe('MobileForkButtonFrictionlessBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} ${feature.tags.join(' ')}`, async ({
      page, baseURL, isMobile, userAgent,
    }) => {
      await exerciseFeature({ page, baseURL, feature, mobile: isMobile, android: /Android/i.test(userAgent) });
    });
  }

  // Default CI runs desktop projects; keep both mobile metadata branches covered there too.
  for (const device of ['Pixel 5', 'iPhone 12']) {
    test.describe(`${device} metadata selection`, () => {
      test.use({ userAgent: devices[device].userAgent, viewport: devices[device].viewport });
      for (const feature of features) {
        test(`${device} ${feature.name} @mobile-fork-button-frictionless @express`, async ({ page, baseURL }) => {
          await exerciseFeature({ page, baseURL, feature, mobile: true, android: device === 'Pixel 5' });
        });
      }
    });
  }
});
