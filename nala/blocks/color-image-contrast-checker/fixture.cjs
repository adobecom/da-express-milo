const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../../..');
const fixturePath = '/test/blocks/color-image-contrast-checker/mocks/default.html';
const fixture = fs.readFileSync(path.join(root, fixturePath), 'utf8');
const placeholders = JSON.parse(fs.readFileSync(
  path.join(root, 'test/blocks/color-image-contrast-checker/mocks/placeholders.json'),
  'utf8',
));
const contentTypes = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

async function installFixture(page, baseURL) {
  const { origin } = new URL(baseURL);
  await page.addInitScript((strings) => {
    window.isTestEnv = true;
    window.placeholders = strings;
  }, placeholders);
  await page.route((url) => url.origin === origin, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === fixturePath) {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head>
          <title>Image contrast checker</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <link rel="canonical" href="${url.href}">
          <link rel="stylesheet" href="/express/code/styles/styles.css">
          <link rel="stylesheet" href="/express/code/blocks/color-headline/color-headline.css">
          <link rel="stylesheet" href="/express/code/blocks/color-image-contrast-checker/color-image-contrast-checker.css">
          <link rel="stylesheet" href="/express/code/scripts/color-shared/components/image-upload/image-upload.css">
          <link rel="stylesheet" href="/express/code/scripts/color-shared/components/image-extract/buildExtractOverlays.css">
          <link rel="stylesheet" href="/express/code/scripts/color-shared/action-menu.css">
          <script type="module">
            const { setLibs } = await import('/express/code/scripts/utils.js');
            setLibs('/test/mocks/libs', { hostname: 'example.com', search: '' });
            const { default: headline } = await import('/express/code/blocks/color-headline/color-headline.js');
            const { default: decorate } = await import('/express/code/blocks/color-image-contrast-checker/color-image-contrast-checker.js');
            await headline(document.querySelector('.color-headline'));
            await decorate(document.querySelector('.color-image-contrast-checker'));
          </script>
        </head><body>${fixture}</body></html>`,
      });
    }
    if (!url.pathname.startsWith('/express/code/')
      && !url.pathname.startsWith('/test/mocks/libs/')) return route.fallback();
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
