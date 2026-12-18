class MultifunctionButtonBlock {
  constructor(page, selector = 'main .floating-button-wrapper.multifunction') {
    this.page = page;
    this.block = page.locator(selector);
    this.cta = this.block.locator('.floating-button a.button');
    this.toolbox = this.block.locator('.toolbox');
    this.tools = this.toolbox.locator('.tool a');
    this.toggle = this.block.locator('.toggle-button');
    this.notch = this.block.locator('.notch');
    this.backdrop = this.block.locator('.toolbox-background');
  }

  async dragNotch(distance) {
    // Synthetic touch events cover the handler boundary, not a physical-device gesture.
    await this.notch.evaluate((notch, delta) => {
      for (const [type, y] of [['touchstart', 100], ['touchmove', 100 + delta], ['touchend', 100 + delta]]) {
        const event = new Event(type, { bubbles: true });
        Object.defineProperty(event, 'changedTouches', { value: [{ clientY: y }] });
        notch.dispatchEvent(event);
      }
    }, distance);
  }
}

module.exports = MultifunctionButtonBlock;
