const { expect, test } = require('../../utils/test.cjs');
const { features } = require('./print-product-detail.spec.cjs');
const PrintProductDetail = require('./print-product-detail.page.cjs');
const { installFixture } = require('./fixture.cjs');

let pdp;

const miloLibs = process.env.MILO_LIBS || '';

test.describe('Express Print Product Detail Block test suite', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    pdp = new PrintProductDetail(page);
    await installFixture(page, baseURL);
  });

  test(`[Test Id - ${features[0].tcid}] ${features[0].name}, ${features[0].tags}`, async ({ page, baseURL }) => {
    const testUrl = `${baseURL}${features[0].path}${miloLibs}`;

    await test.step('Navigate to the rendered PDP fixture', async () => {
      await pdp.gotoURL(testUrl);
      await expect(page).toHaveURL(testUrl);
    });

    await test.step('Verify product content has replaced the loading skeleton', async () => {
      await expect(pdp.block.locator('.pdpx-global-container')).not.toHaveAttribute('aria-busy', 'true');
      await expect(pdp.block.locator('#pdpx-price-label')).toHaveText('$20.00');
      const image = pdp.block.getByRole('img', { name: 'Business card front', exact: true }).first();
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
      await expect(pdp.accordionButtons).toHaveText(['Size', 'Paper', 'Printing']);
    });
  });

  test(`[Test Id - ${features[1].tcid}] ${features[1].name}, ${features[1].tags}`, async ({ baseURL }) => {
    await pdp.gotoURL(`${baseURL}${features[1].path}${miloLibs}`);

    await test.step('Change a product option and verify the rendered update', async () => {
      const paper = pdp.block.getByRole('combobox', { name: 'Paper' });
      await paper.click();
      await pdp.block.getByRole('option', { name: 'Premium', exact: true }).click();
      await expect(paper).toHaveText('Premium');
      await expect(pdp.block.locator('#pdpx-price-label')).toHaveText('$25.00');
      await pdp.accordionButtons.nth(1).click();
      const panel = pdp.block.getByRole('region', { name: 'Paper', exact: true });
      await expect(panel).toBeVisible();
      await expect(panel).toContainText('Premium paper');
    });
  });

  test(`[Test Id - ${features[2].tcid}] ${features[2].name}, ${features[2].tags}`, async ({ baseURL }) => {
    await pdp.gotoURL(`${baseURL}${features[2].path}${miloLibs}`);

    await test.step('Verify semantic controls and keyboard operation', async () => {
      await expect(pdp.block.getByRole('combobox', { name: 'Paper' })).toBeVisible();
      const button = pdp.accordionButtons.first();
      await button.focus();
      await expect(button).toBeFocused();
      await button.press('Enter');
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      const panel = pdp.block.getByRole('region', { name: 'Size', exact: true });
      await expect(panel).toBeVisible();
      await button.press('Space');
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(pdp.block.getByRole('region', { name: 'Size', exact: true, includeHidden: true }))
        .toHaveAttribute('aria-hidden', 'true');
      await expect(pdp.block.getByRole('link', { name: 'Customize and print it' })).toHaveAttribute('href', /nala-business-card/);
    });
  });
});
