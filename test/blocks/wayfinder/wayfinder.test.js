import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import decorate from '../../../express/code/blocks/wayfinder/wayfinder.js';

const LINK_SELECTOR = 'link[rel="stylesheet"][href*="/blocks/wayfinder/wayfinder.css"]';

function createWayfinderBlock() {
  const block = document.createElement('div');
  block.className = 'wayfinder';

  const textRow = document.createElement('div');
  const heading = document.createElement('p');
  heading.textContent = 'Explore tools';
  textRow.append(heading);

  const ctaRow = document.createElement('div');
  const link = document.createElement('a');
  link.href = '#explore';
  link.textContent = 'Get started';
  ctaRow.append(link);

  block.append(textRow, ctaRow);
  document.body.append(block);
  return { block, cta: link };
}

describe('Wayfinder', () => {
  afterEach(() => {
    sinon.restore();
    document.body.replaceChildren();
  });

  it('waits for stylesheet load before adding .button and role="button"', async () => {
    const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const link = document.createElement('link');
    sinon.stub(document.head, 'querySelector').withArgs(LINK_SELECTOR).returns(link);

    const { block, cta } = createWayfinderBlock();
    const decoratePromise = decorate(block);
    await Promise.resolve();

    expect(cta.classList.contains('button')).to.be.false;
    expect(cta.getAttribute('role')).to.be.null;
    expect(clock.countTimers()).to.equal(1);

    link.dispatchEvent(new Event('load'));
    await decoratePromise;

    expect(cta.classList.contains('button')).to.be.true;
    expect(cta.getAttribute('role')).to.equal('button');
    expect(clock.countTimers()).to.equal(0);
  });

  it('resolves on stylesheet error and clears the fallback timeout', async () => {
    const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const link = document.createElement('link');
    sinon.stub(document.head, 'querySelector').withArgs(LINK_SELECTOR).returns(link);

    const { block, cta } = createWayfinderBlock();
    const decoratePromise = decorate(block);
    await Promise.resolve();

    expect(cta.classList.contains('button')).to.be.false;
    expect(clock.countTimers()).to.equal(1);

    link.dispatchEvent(new Event('error'));
    await decoratePromise;

    expect(cta.classList.contains('button')).to.be.true;
    expect(cta.getAttribute('role')).to.equal('button');
    expect(clock.countTimers()).to.equal(0);
  });

  it('resolves via timeout fallback when neither load nor error fires', async () => {
    const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const link = document.createElement('link');
    sinon.stub(document.head, 'querySelector').withArgs(LINK_SELECTOR).returns(link);

    const { block, cta } = createWayfinderBlock();
    const decoratePromise = decorate(block);
    await Promise.resolve();

    expect(cta.classList.contains('button')).to.be.false;

    clock.tick(1999);
    await Promise.resolve();
    expect(cta.classList.contains('button')).to.be.false;

    clock.tick(1);
    await decoratePromise;

    expect(cta.classList.contains('button')).to.be.true;
    expect(cta.getAttribute('role')).to.equal('button');
  });

  it('resolves immediately when the stylesheet link is absent', async () => {
    const { block, cta } = createWayfinderBlock();
    await decorate(block);

    expect(cta.classList.contains('button')).to.be.true;
    expect(cta.getAttribute('role')).to.equal('button');
  });

  it('resolves immediately when link.sheet is already populated', async () => {
    const link = document.createElement('link');
    Object.defineProperty(link, 'sheet', { value: {}, configurable: true });
    const addEventListenerSpy = sinon.spy(link, 'addEventListener');
    sinon.stub(document.head, 'querySelector').withArgs(LINK_SELECTOR).returns(link);

    const { block, cta } = createWayfinderBlock();
    await decorate(block);

    expect(cta.classList.contains('button')).to.be.true;
    expect(cta.getAttribute('role')).to.equal('button');
    expect(addEventListenerSpy.called).to.be.false;
  });
});
