class MobileForkButtonFrictionlessBlock {
  constructor(page, selector = 'main .floating-button-wrapper') {
    this.page = page;
    this.wrapper = page.locator(selector);
    this.block = this.wrapper.locator('.floating-button');
    this.rows = this.block.locator('.mobile-gating-row');
    this.links = this.block.getByRole('link');
    this.header = this.block.locator('.mobile-gating-header');
    this.pageHeading = page.locator('main h1');
    this.safariMetadata = page.locator('meta[name="frictionless-safari"]');
    this.uploadTarget = page.locator('#mobile-fqa-upload');
  }

  async observeUploadTarget() {
    // Observe the integration boundary without replacing the fork's click handler.
    await this.uploadTarget.evaluate((target) => {
      target.dataset.nalaClicks = '0';
      target.addEventListener('click', () => {
        target.dataset.nalaClicks = String(Number(target.dataset.nalaClicks) + 1);
      });
    });
  }

  async scrollTo(top) {
    await this.page.evaluate((position) => window.scrollTo({ top: position, behavior: 'instant' }), top);
  }
}

module.exports = MobileForkButtonFrictionlessBlock;
