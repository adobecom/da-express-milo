/* eslint-env mocha */
import { readFile } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';

const { getLibs } = await import('../../../express/code/scripts/utils.js');
await import('../../../express/code/scripts/scripts.js');
await import(`${getLibs()}/utils/utils.js`).then((mod) => {
  mod.setConfig({ locales: { '': { ietf: 'en-US', tk: 'hah7vzn.css' } } });
});
const { default: init, renderCritical } = await import('../../../express/code/blocks/ax-columns/marquee/ax-columns-marquee.js');

const fullMarquee = `
<div class="ax-columns bg marquee-dark marquee">
  <div><div><picture><img src="/bg.jpg" alt=""></picture></div></div>
  <div>
    <div><h1>A fairly long heading that crosses the long threshold</h1><p><a href="https://example.com/x">Start now</a></p></div>
    <div><picture><img src="/hero.jpg" alt=""></picture></div>
  </div>
  <div><div><picture><img src="/mobile.jpg" alt=""></picture></div></div>
</div>`;

describe('ax-columns marquee renderCritical', () => {
  afterEach(() => {
    document.head.querySelectorAll('link[rel="preload"][as="image"]').forEach((l) => l.remove());
  });

  it('decorates the marquee synchronously without Milo', () => {
    document.body.innerHTML = fullMarquee;
    const block = document.querySelector('.ax-columns');
    expect(renderCritical(block)).to.be.true;

    expect(block.dataset.heroFast).to.equal('rendered');
    expect(block.children.length).to.equal(2);
    expect(block.style.getPropertyValue('--bg-image')).to.contain('/bg.jpg');
    expect(block.classList.contains('width-2-columns')).to.be.true;
    expect(block.querySelectorAll('.column').length).to.equal(3);
    expect(block.querySelector('.column-picture img').getAttribute('fetchpriority')).to.equal('high');
    expect(block.querySelector('h1').classList.contains('columns-heading-long')).to.be.true;
    expect(block.querySelector('a').getAttribute('aria-label')).to.contain('Start now');
  });

  it('marks hosted video links as video columns', () => {
    document.body.innerHTML = `
<div class="ax-columns marquee">
  <div><div><picture><img src="/bg.jpg" alt=""></picture></div></div>
  <div><div><h1>Title</h1></div><div><a href="https://example.com/media_abc123.mp4">https://example.com/media_abc123.mp4</a></div></div>
</div>`;
    const block = document.querySelector('.ax-columns');
    renderCritical(block);
    expect(block.querySelector('.column-video')).to.exist;
    expect(block.querySelector('.columns-video')).to.exist;
  });

  it('is idempotent', () => {
    document.body.innerHTML = fullMarquee;
    const block = document.querySelector('.ax-columns');
    renderCritical(block);
    const html = block.outerHTML;
    expect(renderCritical(block)).to.be.true;
    expect(block.outerHTML).to.equal(html);
  });

  it('rejects an empty block', () => {
    document.body.innerHTML = '<div class="ax-columns marquee"></div>';
    expect(renderCritical(document.querySelector('.ax-columns'))).to.be.false;
  });

  it('init does not re-render a pre-rendered block', async () => {
    document.body.innerHTML = fullMarquee;
    const block = document.querySelector('.ax-columns');
    renderCritical(block);
    const html = block.outerHTML;
    await init(block);
    expect(block.querySelectorAll('.column').length).to.equal(3);
    expect(block.children.length).to.equal(2);
    expect(block.querySelector('h1').className).to.equal(new DOMParser().parseFromString(html, 'text/html').querySelector('h1').className);
  });

  it('is reached through the ax-columns default export', async () => {
    document.body.innerHTML = await readFile({ path: './mocks/marquee.html' });
    const { default: decorate } = await import('../../../express/code/blocks/ax-columns/ax-columns.js');
    const block = document.querySelector('.ax-columns');
    await decorate(block);
    expect(block.dataset.heroFast).to.equal('rendered');
  });
});
