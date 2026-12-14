const fs = require('fs');
const path = require('path');
const createZazzlePDPStore = require('./fixtures/sdk.mock.cjs');

const root = path.resolve(__dirname, '../../..');
const fixturePath = '/nala/blocks/print-product-detail/fixtures/product.html';
const fixture = fs.readFileSync(path.join(root, fixturePath), 'utf8');
const sdkMock = `export const createZazzlePDPStore = ${createZazzlePDPStore.toString()};`;
const contentTypes = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

async function installFixture(page, baseURL) {
  const { origin } = new URL(baseURL);
  await page.addInitScript(() => {
    sessionStorage.setItem('visitorCountry', 'us');
  });
  await page.route((url) => url.origin === origin, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === fixturePath) {
      return route.fulfill({ contentType: 'text/html', body: fixture });
    }
    if (url.pathname === '/express/code/blocks/print-product-detail/sdk/index.min.js') {
      return route.fulfill({ contentType: 'text/javascript', body: sdkMock });
    }
    if (url.pathname === '/express/code/scripts/instrument.js') {
      return route.fulfill({
        contentType: 'text/javascript',
        body: `export function trackViewTemplatePage() {}
          export function trackPrintPdpView() {}
          export async function trackPrintAddonOptionSelect() {}`,
      });
    }
    if (!url.pathname.startsWith('/express/code/')
      && !url.pathname.startsWith('/nala/blocks/print-product-detail/fixtures/')) {
      return route.fallback();
    }
    const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (!file.startsWith(`${root}${path.sep}`)) return route.abort();
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fallback();
    return route.fulfill({
      contentType: contentTypes[path.extname(file)] || 'application/octet-stream',
      body: fs.readFileSync(file),
    });
  });
}

module.exports = { installFixture };
