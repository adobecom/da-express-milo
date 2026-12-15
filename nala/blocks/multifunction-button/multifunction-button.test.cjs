const { test, expect, devices } = require('../../utils/test.cjs');
const { features } = require('./multifunction-button.spec.cjs');
const MultifunctionButtonBlock = require('./multifunction-button.page.cjs');
const { runAccessibilityTest } = require('../../libs/accessibility.cjs');
const { runSeoChecks } = require('../../libs/seo-check.cjs');

async function exerciseDrawer({ page, baseURL, feature }) {
  const testUrl = `${baseURL}${feature.path}${process.env.MILO_LIBS || ''}`;
  const block = new MultifunctionButtonBlock(page, feature.selector);
  const { data } = feature;
  test.info().annotations.push({
    type: 'a11y-gap',
    description: 'Initially clipped drawer links can receive focus. Toggle/notch anchors lack href, role, tabindex and accessible names. Pointer dismissal is covered, not accessible keyboard dismissal.',
  });
  await page.addLocatorHandler(page.locator('.adbmsgAEPInvitationPopUp'), async (popup) => {
    await popup.locator('.adbmsgAEPPopUpCloseBtn').click();
  });
  await page.goto(testUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main h1')).toHaveText(data.heading);
  await expect(page).toHaveTitle(data.heading);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(block.block).toHaveCount(1);
  await expect(block.cta).toBeInViewport();
  await expect(block.cta).toHaveAccessibleName(data.mainCta.text);
  await expect.poll(async () => new URL(await block.cta.getAttribute('href'), testUrl).href)
    .toBe(new URL(data.mainCta.href, testUrl).href);
  await expect(block.block).not.toHaveClass(/toolbox-opened/);

  await test.step('Open with the keyboard and verify tools above and below the divider', async () => {
    await block.cta.focus();
    await page.keyboard.press('Enter');
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await expect(page).toHaveURL(testUrl);
    await expect(block.toolbox).toBeVisible();
    await expect(block.toolbox.locator('.toolbox-top .tool')).toHaveCount(2);
    await expect(block.toolbox.locator('.toolbox-bottom .tool')).toHaveCount(1);
    await expect(block.toolbox.locator('.tool img.icon-cc-express')).toHaveCount(3);
    for (const [index, tool] of data.semantic.interactives.entries()) {
      await expect(block.tools.nth(index)).toBeVisible();
      await expect(block.tools.nth(index)).toHaveAccessibleName(tool.text);
      await expect(block.tools.nth(index)).toHaveAttribute('href', tool.href);
    }
    // Axe cannot identify the unnamed, non-focusable toggle/notch anchors.
    // Initial collapsed-drawer focus isolation and accessible dismissal need production fixes.
    await runAccessibilityTest({ page, testScope: block.block });
    await runSeoChecks({ page, feature });
  });

  await test.step('Close and reopen with pointer targets and exercise the touch threshold', async () => {
    await block.toggle.click();
    await expect(block.toolbox).toBeHidden();
    await block.cta.click();
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await block.notch.click();
    await expect(block.toolbox).toBeHidden();
    await block.cta.click();
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await block.backdrop.click({ position: { x: 10, y: page.viewportSize().height } });
    await expect(block.toolbox).toBeHidden();
    await block.cta.click();
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await block.dragNotch(50);
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await block.dragNotch(150);
    await expect(block.toolbox).toBeHidden();
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  });

  await test.step('Navigate each tool and the already-open main CTA', async () => {
    for (const [index, tool] of data.semantic.interactives.entries()) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await block.cta.click();
      await expect(block.block).toHaveClass(/toolbox-opened/);
      await block.tools.nth(index).click();
      await expect(page).toHaveURL(new URL(tool.href, testUrl).href);
      await expect(page.locator(tool.href)).toBeInViewport();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await block.toggle.click();
      await expect(block.toolbox).toBeHidden();
    }
    await block.cta.click();
    await expect(block.block).toHaveClass(/toolbox-opened/);
    await block.cta.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new URL(data.mainCta.href, testUrl).href);
  });
}

test.describe('MultifunctionButtonBlock Test Suite', () => {
  for (const feature of features) {
    test(`[Test Id - ${feature.tcid}] ${feature.name} ${feature.tags.join(' ')}`, async ({ page, baseURL }) => {
      await exerciseDrawer({ page, baseURL, feature });
    });
  }
  test.describe('Mobile metadata in desktop CI', () => {
    test.use({ userAgent: devices['Pixel 5'].userAgent, viewport: devices['Pixel 5'].viewport });
    for (const feature of features) {
      test(`Pixel 5 ${feature.name} @multifunction-button @express`, async ({ page, baseURL }) => {
        await exerciseDrawer({ page, baseURL, feature });
      });
    }
  });
});
