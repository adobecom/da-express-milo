const { expect } = require('../../utils/test.cjs');

class MiniEditorBlock {
  constructor(page, selector = 'main .mini-editor') {
    this.page = page;
    this.block = page.locator(selector);
    this.cta = this.block.locator('.mini-editor-header a.button');
    this.font = this.block.locator('.me-control--font');
    this.background = this.block.locator('.me-control--colour');
    this.quote = this.block.locator('.me-card .me-quote');
    this.author = this.block.locator('.me-card .me-author');
    this.copy = this.block.locator('.me-card .me-quote-wrap');
    this.center = this.block.locator('.me-arc-card--center');
    this.next = this.block.locator('.me-arc-nav--next');
    this.previous = this.block.locator('.me-arc-nav--prev');
    this.download = this.block.locator('.me-action--download');
  }

  async installServiceMocks(data, empty = false) {
    // Stub external data/font/clipboard boundaries; do not replace block or widget code.
    await this.page.addInitScript(() => {
      window.Typekit = {
        config: { fc: [{ family: 'rubik' }, { family: 'anton', descriptors: { weight: '700' } }] },
        load: ({ active }) => active(),
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            document.documentElement.dataset.nalaClipboard = text;
          },
        },
      });
    });
    const backgrounds = [
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4/+U6AAXAAsvmyhgyAAAAAElFTkSuQmCC',
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4/P0/AAWaAtoBd9cQAAAAAElFTkSuQmCC',
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49fs5AAWfAs0uqV0wAAAAAElFTkSuQmCC',
    ];
    const items = data.backgrounds.map((title, index) => {
      const image = `data:image/png;base64,${backgrounds[index]}`;
      return {
        id: `urn:nala:mini-editor:${index}`,
        status: 'approved',
        behaviors: ['still'],
        customLinks: { branchUrl: '#design-destination' },
        'dc:title': { 'i-default': title },
        internalTags: ['light background'],
        pages: [{ width: 600, height: 600, rendition: { image: { thumbnail: { componentId: `nala-${index}` } } } }],
        _links: {
          'http://ns.adobe.com/adobecloud/rel/rendition': { href: image },
          'http://ns.adobe.com/adobecloud/rel/component': { href: image },
        },
      };
    });
    await this.page.route((url) => url.pathname === '/express-search-api-v3', async (route) => {
      await route.fulfill({ json: { items: empty ? [] : items } });
    });
  }

  options(kind, mobile) {
    const container = mobile ? '.me-sheet-grid' : '.me-row';
    const suffix = kind === 'font' ? 'fonts .me-font' : 'colour .me-swatch-btn';
    return this.block.locator(`${container}--${suffix}`);
  }

  async waitForQuoteActions(count) {
    await expect(this.block.locator('.me-deco-copy')).toHaveCount(count);
    // Widget decoration completes before the lazy Spectrum buttons self-upgrade.
    const buttons = this.block.locator('sp-button');
    await buttons.evaluateAll(async (elements) => {
      await customElements.whenDefined('sp-button');
      await Promise.all(elements.map((element) => element.updateComplete));
    });
    for (const button of await buttons.all()) {
      await expect(button).toHaveRole('button');
    }
  }

  async closePanel(mobile) {
    if (mobile) {
      await this.block.locator('.me-sheet-overlay.is-open').click({
        position: { x: 5, y: this.page.viewportSize().height / 3 },
      });
    } else {
      await this.page.keyboard.press('Escape');
    }
  }
}

module.exports = MiniEditorBlock;
