class MobileForkButtonDismissableBlock {
  constructor(page, selector = 'main .floating-button-wrapper') {
    this.page = page;
    this.wrapper = page.locator(selector);
    this.block = this.wrapper.locator('.floating-button');
    this.rows = this.block.locator('.mobile-gating-row');
    this.links = this.block.getByRole('link');
    this.close = this.wrapper.locator('.mweb-close');
    this.pageHeading = page.locator('main h1');
    this.eligibility = page.locator('meta[name="fork-eligibility-check"]');
  }

  async observeResolutions() {
    await this.page.addInitScript(() => {
      window.nalaForkResolutions = [];
      document.addEventListener('mobileforkresolved', (event) => {
        window.nalaForkResolutions.push(event.detail);
      });
    });
  }

  async readResolution(key) {
    return this.page.evaluate((storageKey) => sessionStorage.getItem(storageKey), key);
  }

  async bodyOverflow() {
    return this.page.locator('body').evaluate((body) => body.style.overflow);
  }

  async scrollToTop() {
    await this.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }
}

module.exports = MobileForkButtonDismissableBlock;
