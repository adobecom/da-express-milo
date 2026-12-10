const { features } = require('./print-product-detail.spec.cjs');
const { expect } = require('../../utils/test.cjs');

class PrintProductDetail {
  constructor(page) {
    this.page = page;
    this.block = page.locator('.print-product-detail');
    this.title = this.block.getByRole('heading', { level: 1 });
    this.accordionButtons = this.block.locator('.ax-accordion-item-title-container');
    // Feature definitions (kept for compatibility)
    this.features = features;
  }

  /**
   * Navigate to URL and wait for page load
   */
  async gotoURL(url) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(this.block).toHaveAttribute('data-block-status', 'loaded');
    await expect(this.title).toHaveText('Test business cards');
    await expect(this.accordionButtons).toHaveCount(3);
    await expect(this.accordionButtons.first()).toBeVisible();
  }
}

module.exports = PrintProductDetail;
