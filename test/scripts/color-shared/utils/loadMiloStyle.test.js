import { expect } from '@esm-bundle/chai';
import { setLibs } from '../../../../express/code/scripts/utils.js';
import loadMiloStyle from '../../../../express/code/scripts/color-shared/utils/loadMiloStyle.js';

setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });

const flush = () => new Promise((r) => { setTimeout(r, 20); });

describe('loadMiloStyle', () => {
  it('waits for an existing, still-loading <link> instead of resolving immediately', async () => {
    const href = '/express/code/test/pending-style.css';
    // type="text/plain" keeps the browser from fetching it, so it stays "loading" (no sheet).
    const link = document.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('type', 'text/plain');
    link.setAttribute('href', href);
    document.head.append(link);

    let resolved = false;
    const promise = loadMiloStyle(href).then(() => { resolved = true; });
    await flush();
    expect(resolved).to.be.false;

    link.dispatchEvent(new Event('load'));
    await promise;
    expect(resolved).to.be.true;
    link.remove();
  });
});
