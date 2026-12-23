const path = require('path');
const { expect } = require('@playwright/test');

class ColorImageContrastCheckerBlock {
  constructor(page, selector = 'div.color-image-contrast-checker', nth = 0) {
    this.page = page;
    this.block = page.locator(selector).nth(nth);
    this.headline = page.locator('.color-headline.extract.color-image-contrast');
    this.upload = this.block.locator('.icc-upload');
    this.panel = this.block.locator('.icc-panel');
    this.input = this.block.locator('input[type="file"]');
    this.canvas = this.block.locator('canvas');
    this.save = this.block.locator('[data-action="save"]');
    this.expand = this.block.locator('[data-action="expand"]');
    this.dialog = this.block.locator('dialog');
    this.comparison = this.block.locator('.icc-comparison');
  }

  async uploadImage() {
    await this.input.setInputFiles(path.resolve(__dirname, '../../assets/test-image.jpg'));
    await this.block.locator('[data-action="save"]:enabled').waitFor();
  }

  async chooseColorSpace(space) {
    await this.block.locator('.color-dropdown-trigger').click();
    await this.block.locator(`.color-dropdown-option[data-value="${space}"]`).click();
  }

  async checkSynchronizedScroll() {
    const panes = this.panel.locator('.icc-frame');
    const positions = () => panes.evaluateAll((frames) => frames.map((frame) => {
      const image = frame.firstElementChild.getBoundingClientRect();
      return { left: image.left, top: image.top };
    }));
    const before = await positions();
    await this.comparison.evaluate((scroller) => {
      scroller.scrollTo(scroller.scrollWidth, scroller.scrollHeight);
    });
    await expect.poll(() => this.comparison.evaluate(
      (scroller) => scroller.scrollTop + scroller.scrollLeft,
    )).toBeGreaterThan(0);
    const after = await positions();
    ['left', 'top'].forEach((axis) => {
      expect(before[0][axis] - after[0][axis])
        .toBeCloseTo(before[1][axis] - after[1][axis], 1);
    });
    await this.comparison.evaluate((scroller) => scroller.scrollTo(0, 0));
    await expect.poll(() => this.comparison.evaluate((scroller) => (
      scroller.scrollTop + scroller.scrollLeft
    ))).toBe(0);
  }

  async focusOrder() {
    return this.panel.evaluate((panel) => [...panel.querySelectorAll(
      'button,select,[tabindex="0"]',
    )].filter((control) => !control.disabled && control.tabIndex >= 0
      && control.getClientRects().length)
      .map((control) => control.dataset.action || control.tagName.toLowerCase()));
  }
}

module.exports = ColorImageContrastCheckerBlock;
