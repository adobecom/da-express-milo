import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import decorate from '../../../express/code/blocks/wayfinder/wayfinder.js';

function createWayfinderBlock() {
  const block = document.createElement('div');
  block.className = 'wayfinder';
  block.innerHTML = `
    <div><div><p>Creating Content for your business?</p></div></div>
    <div><div>
      <a href="/small-business">Small Business</a>
      <strong><a href="/teams">Teams and Enterprise</a></strong>
      <em><strong><a href="/other">Other</a></strong></em>
    </div></div>
  `;
  return block;
}

function createPendingStylesheetLink(href) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.setAttribute('href', href);
  Object.defineProperty(link, 'sheet', {
    configurable: true,
    get: () => null,
  });
  document.head.append(link);
  return link;
}

describe('Wayfinder', () => {
  afterEach(() => {
    sinon.restore();
    document.body.innerHTML = '';
    document.head.querySelectorAll('link[data-test-wayfinder]').forEach((el) => el.remove());
  });

  it('decorates CTAs with block-scoped wayfinder-cta class instead of global button class', async () => {
    const block = createWayfinderBlock();
    document.body.append(block);

    await decorate(block);

    const ctas = block.querySelectorAll('.cta-row a');
    expect(ctas.length).to.equal(3);
    ctas.forEach((cta) => {
      expect(cta.classList.contains('wayfinder-cta')).to.equal(true);
      expect(cta.classList.contains('button')).to.equal(false);
      expect(cta.getAttribute('role')).to.equal('button');
    });
  });

  it('keeps the block hidden until pending required stylesheets finish loading', async () => {
    const block = createWayfinderBlock();
    document.body.append(block);

    const globalLink = createPendingStylesheetLink('/express/code/styles/styles.css');
    globalLink.dataset.testWayfinder = 'true';
    const blockLink = createPendingStylesheetLink('/express/code/blocks/wayfinder/wayfinder.css');
    blockLink.dataset.testWayfinder = 'true';

    let resolved = false;
    const promise = decorate(block).then(() => {
      resolved = true;
    });

    await Promise.resolve();
    expect(resolved).to.equal(false);
    expect(block.style.visibility).to.equal('hidden');
    expect(block.querySelectorAll('a.wayfinder-cta').length).to.equal(0);

    blockLink.dispatchEvent(new Event('load'));
    await Promise.resolve();
    expect(resolved).to.equal(false);
    expect(block.style.visibility).to.equal('hidden');

    globalLink.dispatchEvent(new Event('load'));
    await promise;

    expect(resolved).to.equal(true);
    expect(block.style.visibility).to.equal('');
    expect(block.querySelectorAll('a.wayfinder-cta').length).to.equal(3);
  });

  it('falls back after timeout if a required stylesheet never fires load or error', async () => {
    const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const block = createWayfinderBlock();
    document.body.append(block);

    const stalledLink = createPendingStylesheetLink('/express/code/blocks/wayfinder/wayfinder.css');
    stalledLink.dataset.testWayfinder = 'true';

    const promise = decorate(block);
    expect(block.style.visibility).to.equal('hidden');

    clock.tick(1500);
    await promise;

    expect(block.style.visibility).to.equal('');
    expect(block.querySelectorAll('a.wayfinder-cta').length).to.equal(3);
  });

  it('enables interaction transitions only after initial styled paint', async () => {
    const rafCallbacks = [];
    sinon.stub(window, 'requestAnimationFrame').callsFake((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const block = createWayfinderBlock();
    document.body.append(block);

    await decorate(block);

    expect(block.classList.contains('wayfinder-ready')).to.equal(false);
    expect(rafCallbacks.length).to.equal(1);

    rafCallbacks.shift()();
    expect(block.classList.contains('wayfinder-ready')).to.equal(false);
    expect(rafCallbacks.length).to.equal(1);

    rafCallbacks.shift()();
    expect(block.classList.contains('wayfinder-ready')).to.equal(true);
  });
});
