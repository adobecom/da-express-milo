const { test, expect } = require('../../utils/test.cjs');
const { features } = require('./color-explore.spec.cjs');
const ColorExploreBlock = require('./color-explore.page.cjs');
const { runAccessibilityTest } = require('../../libs/accessibility.cjs');
const { runSeoChecks } = require('../../libs/seo-check.cjs');

test.describe('ColorExploreBlock Test Suite', () => {
  // Desktop-only coverage: the desktop filter layout (.filters-desktop) renders
  // at >= 600px; below that the mobile controls take over.
  test.use({ viewport: { width: 1280, height: 800 } });

  // Test Id : 0 : @color-explore-palettes-color-explore--strips
  test(`[Test Id - ${features[0].tcid}] ${features[0].name} ${features[0].tags}`, async ({ page, baseURL }) => {
    const { data } = features[0];
    const testUrl = `${baseURL}${features[0].path}`;
    const block = new ColorExploreBlock(page, features[0].selector);
    console.info(`[Test Page]: ${testUrl}`);

    await test.step('step-1: Navigate to page', async () => {
      await page.goto(testUrl);
      await page.waitForLoadState('domcontentloaded');
      await expect(page).toHaveURL(testUrl);
    });

    await test.step('step-2: Verify block content', async () => {
      await block.waitReady();
      await expect(block.block).toBeVisible();
      const sem = data.semantic;

      for (const t of sem.texts) {
        const locator = block.block.locator(t.selector).nth(t.nth || 0);
        await expect(locator).toContainText(t.text);
      }

      for (const m of sem.media) {
        const locator = block.block.locator(m.selector).nth(m.nth || 0);
        const isHiddenSelector = m.selector.includes('.isHidden');
        const isPicture = m.tag === 'picture';
        const target = isPicture ? locator.locator('img') : locator;
        if (isHiddenSelector) {
          await expect(target).toBeHidden();
        } else {
          await expect(target).toBeVisible();
        }
      }

      for (const iEl of sem.interactives) {
        const locator = block.block.locator(iEl.selector).nth(iEl.nth || 0);
        await expect(locator).toBeVisible({ timeout: 8000 });
        if (iEl.type === 'link' && iEl.href) {
          const href = await locator.getAttribute('href');
          if (/^(tel:|mailto:|sms:|ftp:|[+]?[\d])/i.test(iEl.href)) {
            await expect(href).toBe(iEl.href);
          } else {
            const expectedPath = new URL(iEl.href, 'https://dummy.base').pathname;
            const actualPath = new URL(href, 'https://dummy.base').pathname;
            await expect(actualPath).toBe(expectedPath);
          }
        }
        if (iEl.text) await expect(locator).toContainText(iEl.text);
      }

      // Verify dynamic Kuler palette cards structurally rather than by live titles.
      const expectedCards = data.expectedCardCount || 24;
      await expect(block.cards).toHaveCount(expectedCards, { timeout: 15000 });
      await expect(block.cards.first()).toBeVisible();
      await expect(block.cardVisuals).toHaveCount(expectedCards);
      await expect(block.cardNames).toHaveCount(expectedCards);
      await expect(block.cardNames.first()).not.toBeEmpty();
      await expect(block.cardActionBtns).toHaveCount(expectedCards * 2);
    });

    await test.step('step-3: Open desktop filter dropdowns and verify items', async () => {
      const dropdowns = data.desktopFilters || [];
      await expect(block.desktopFilters).toBeVisible();

      for (const filter of dropdowns) {
        const nth = filter.dropdownNth;
        const items = block.menuItems(nth);

        // Items are hidden until the picker is opened.
        await expect(block.picker(nth)).toBeVisible();
        await expect(items.first()).toBeHidden();

        await block.openPicker(nth);

        await expect(items).toHaveCount(filter.items.length);
        for (let i = 0; i < filter.items.length; i += 1) {
          const item = items.nth(i);
          await expect(item).toBeVisible({ timeout: 8000 });
          await expect(item).toContainText(filter.items[i].text);
        }

        // Close before opening the next picker.
        await page.keyboard.press('Escape');
        await expect(items.first()).toBeHidden();
      }
    });

    await test.step('step-4: Accessibility validation', async () => {
      await runAccessibilityTest({ page, testScope: block.block, skipA11yTest: true });
    });

    await test.step('step-5: SEO validation', async () => {
      await runSeoChecks({ page, feature: features[0], skipSeoTest: false });
    });
  });
});
