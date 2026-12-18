/* eslint-env mocha */
/* eslint-disable no-unused-vars */

import { readFile, setViewport } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';

const locales = { '': { ietf: 'en-US', tk: 'hah7vzn.css' } };
const imports = await Promise.all([import('../../../express/code/scripts/utils.js'), import('../../../express/code/scripts/scripts.js')]);
const { getLibs } = imports[0];

await import(`${getLibs()}/utils/utils.js`).then((mod) => {
  const conf = { locales };
  mod.setConfig(conf);
});
const { default: decorate } = await import('../../../express/code/blocks/ax-columns/ax-columns.js');

// eslint-disable-next-line max-len
const [buttonLight, color, fullsize, highlight, icon, iconWithSibling, iconList, notHighlight, numbered30, offer, offerIcon, picture, video, marquee, fullsizeTwoButtons, injectLogo] = await Promise.all(
  [readFile({ path: './mocks/button-light.html' }), readFile({ path: './mocks/color.html' }), readFile({ path: './mocks/fullsize.html' }), readFile({ path: './mocks/highlight.html' }),
    readFile({ path: './mocks/icon.html' }), readFile({ path: './mocks/icon-with-sibling.html' }), readFile({ path: './mocks/icon-list.html' }), readFile({ path: './mocks/not-highlight.html' }), readFile({ path: './mocks/numbered-30.html' }),
    readFile({ path: './mocks/offer.html' }), readFile({ path: './mocks/offer-icon.html' }), readFile({ path: './mocks/picture.html' }), readFile({ path: './mocks/video.html' }),
    readFile({ path: './mocks/marquee.html' }), readFile({ path: './mocks/fullsize-two-buttons.html' }),
    readFile({ path: './mocks/inject-logo.html' })],
);

const marqueeNoBackground = await readFile({ path: './mocks/marquee-no-background.html' });
const staticMarquee = await readFile({ path: './mocks/static-marquee.html' });

describe('Columns', () => {
  it('Columns exists', async () => {
    const body = await readFile({ path: './mocks/body.html' });
    document.body.innerHTML = body;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);
    expect(columns).to.exist;
  });

  it('Should render a numbered column', async () => {
    document.body.innerHTML = numbered30;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const columnNumber = columns.querySelector('.num');
    expect(columnNumber.textContent).to.be.equal('01/30 —');
  });

  it('Should render an offer column & have only 1 row', async () => {
    document.body.innerHTML = offer;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const rows = Array.from(columns.children);
    expect(rows.length).to.be.equal(1);
  });

  it('Should transform primary color to bg color and secondary color to fill', async () => {
    document.body.innerHTML = color;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const imgWrapper = columns.querySelector('.img-wrapper');
    expect(imgWrapper.style.backgroundColor).to.be.equal('rgb(255, 87, 51)');
    expect(imgWrapper.style.fill).to.be.equal('rgb(52, 210, 228)');
  });

  it('Should render an offer column and decorate icons', async () => {
    document.body.innerHTML = offerIcon;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const title = columns.querySelector('h1');
    const titleIcon = columns.querySelector('.columns-offer-icon');
    expect(title).to.exist;
    expect(titleIcon).to.exist;
  });

  it('Should render a column and decorate icons', async () => {
    document.body.innerHTML = icon;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const iconDecorate = columns.querySelector('.brand');
    const iconParent = columns.children[0];
    expect(iconDecorate).to.exist;
    expect(iconParent.classList.contains('has-brand')).to.be.true;
  });

  it('Should render a column and decorate icons with sibling', async () => {
    document.body.innerHTML = iconWithSibling;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const columnsIcon = columns.querySelector('.columns-iconlist');
    expect(columnsIcon).to.exist;
  });

  it('Should contain right classes if column video has highlight', async () => {
    document.body.innerHTML = highlight;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const highlightRow = columns.querySelector('#hightlight-row');
    highlightRow.click();
    highlightRow.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));

    const sibling = columns.querySelector('.column-picture');
    const columnVideo = columns.querySelector('.column-video');
    expect(sibling).to.exist;
    expect(columnVideo).to.exist;
  });

  it('Icon list should be wrapped in a column-iconlist div', async () => {
    document.body.innerHTML = iconList;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const childrenLength = columns.children.length;
    const iconListDiv = columns.querySelector('.columns-iconlist');
    expect(childrenLength).to.not.equal(0);
    expect(iconListDiv).to.exist;
  });

  it('Picture should be wrapped in a div if it exists', async () => {
    document.body.innerHTML = picture;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const picDiv = columns.querySelector('picture');
    const parent = picDiv.parentElement;
    expect(parent.tagName).to.equal('DIV');
  });

  it('Should replace accent to primary if button contains classList light', async () => {
    document.body.innerHTML = buttonLight;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const button = columns.querySelector('.button');
    expect(button.classList.contains('light')).to.be.true;
    expect(button.classList.contains('primary')).to.be.true;
  });

  it('P should be removed if empty', async () => {
    document.body.innerHTML = buttonLight;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const p = columns.querySelectorAll('p');
    expect(p.length).to.equal(1);
  });

  it('Powered by classList should be added if innerText matches/has Powered By', async () => {
    document.body.innerHTML = buttonLight;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const poweredBy = columns.querySelector('.powered-by');
    expect(poweredBy).to.exist;
  });

  it('Invert buttons in regular columns inside columns-highlight-container', async () => {
    document.body.innerHTML = notHighlight;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const button = columns.querySelector('.button');
    expect(button.classList.contains('dark')).to.be.true;
  });

  it('Supports a Milo-authored black fill button', async () => {
    document.body.innerHTML = '<div class="ax-columns"><div><div><p><strong><a href="https://www.adobe.com/#_button-fill">CTA</a></strong></p></div></div></div>';
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const button = columns.querySelector('a.button.fill');
    expect(button).to.exist;
    expect(button.href).to.equal('https://www.adobe.com/');
  });

  it('Should decorate two buttons in a row', async () => {
    document.body.innerHTML = fullsizeTwoButtons;
    const columns = document.querySelector('.ax-columns');
    await decorate(columns);

    const buttons = columns.querySelectorAll('.button');
    expect(buttons.length).to.equal(2);

    const primaryButton = buttons[0];
    expect(primaryButton.classList.contains('accent')).to.be.true;
    expect(primaryButton.classList.contains('primaryCTA')).to.be.true;

    const secondaryButton = buttons[1];
    expect(secondaryButton.classList.contains('primary')).to.be.true;
    expect(secondaryButton.classList.contains('reverse')).to.be.true;
  });
});

describe('Logo injection', () => {
  function addMeta(name, content) {
    const meta = document.createElement('meta');
    meta.name = name;
    meta.content = content;
    document.head.appendChild(meta);
  }

  afterEach(() => {
    document.head.querySelectorAll('meta[name^="marquee-inject"]').forEach((m) => m.remove());
  });

  it('Should inject the regular logo when marquee-inject-logo is on', async () => {
    document.body.innerHTML = injectLogo;
    addMeta('marquee-inject-logo', 'on');
    const block = document.querySelector('.ax-columns');
    await decorate(block);
    const logo = block.querySelector('.express-logo');
    expect(logo).to.exist;
    expect(logo.classList.contains('icon-adobe-express-logo')).to.be.true;
  });

  it('Should inject the photo logo when marquee-inject-photo-logo is on', async () => {
    document.body.innerHTML = injectLogo;
    addMeta('marquee-inject-photo-logo', 'on');
    const block = document.querySelector('.ax-columns');
    await decorate(block);
    const logo = block.querySelector('.express-logo');
    expect(logo).to.exist;
    expect(logo.classList.contains('icon-adobe-express-photos-logo')).to.be.true;
  });

  it('Should select the RTL logo only when logo injection is enabled', async () => {
    const originalDirection = document.documentElement.dir;
    document.documentElement.dir = 'rtl';
    try {
      document.body.innerHTML = injectLogo;
      let block = document.querySelector('.ax-columns');
      await decorate(block);
      expect(block.querySelector('.express-logo')).to.not.exist;

      document.body.innerHTML = injectLogo;
      addMeta('marquee-inject-logo', 'on');
      block = document.querySelector('.ax-columns');
      await decorate(block);
      expect(block.querySelector('.express-logo').getAttribute('src')).to.equal('/express/code/icons/adobe-express-logo-rtl.svg');
    } finally {
      document.documentElement.dir = originalDirection;
    }
  });

  it('Should inject the acrobat co-brand logo when marquee-inject-acrobat-logo is on', async () => {
    document.body.innerHTML = injectLogo;
    addMeta('marquee-inject-acrobat-logo', 'on');
    const block = document.querySelector('.ax-columns');
    await decorate(block);
    const logo = block.querySelector('.express-logo');
    expect(logo).to.exist;
    expect(logo.classList.contains('marquee-eyebrow-logo-wide')).to.be.true;
    expect(logo.alt).to.equal('Adobe Acrobat X Adobe Express co-brand logo');
  });
});

describe('Static marquee', () => {
  function renderMarquee() {
    const authored = new DOMParser().parseFromString(staticMarquee, 'text/html');
    document.body.replaceChildren(...authored.body.children);
    return document.querySelector('.ax-columns');
  }

  afterEach(() => sinon.restore());

  it('Keeps both responsive images at the larger size without a transition', async () => {
    const block = renderMarquee();
    await decorate(block);
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/express/code/blocks/ax-columns/ax-columns.css';
    const loaded = new Promise((resolve, reject) => {
      stylesheet.addEventListener('load', resolve, { once: true });
      stylesheet.addEventListener('error', reject, { once: true });
    });
    document.head.append(stylesheet);

    try {
      await loaded;
      for (const width of [375, 900]) {
        await setViewport({ width, height: 900 });
        const image = block.querySelector(width < 600
          ? '.column-picture-mobile img'
          : '.column-picture:not(.column-picture-mobile) img');
        const style = getComputedStyle(image);
        expect(style.transform).to.equal('matrix(1.1, 0, 0, 1.1, 0, 0)');
        expect(style.transitionDuration).to.equal('0s');
      }
    } finally {
      stylesheet.remove();
      await setViewport({ width: 800, height: 600 });
    }
  });

  [true, false].forEach((complete) => {
    it(`Keeps authored pictures without popups when images are ${complete ? 'cached' : 'loading'}`, async () => {
      const block = renderMarquee();
      const pictures = [...block.querySelectorAll('picture')].slice(1);
      pictures.forEach((pictureElement) => {
        sinon.stub(pictureElement.querySelector('img'), 'complete').get(() => complete);
      });
      const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      await decorate(block);
      const cells = [...block.querySelectorAll('.column-picture')];
      cells.forEach((cell) => {
        cell.querySelector('img').dispatchEvent(new Event('load'));
        cell.dispatchEvent(new MouseEvent('mouseleave'));
      });
      clock.tick(2100);

      expect([...block.querySelectorAll('picture')]).to.deep.equal(pictures);
      expect(block.querySelectorAll('img').length).to.equal(2);
      expect(block.querySelector('.corner-overlay, .animating-out, .reset-position')).to.not.exist;
      expect(block.querySelector('h1').textContent).to.equal('Create a presentation');
      expect(block.style.getPropertyValue('--bg-image')).to.not.equal('');
    });
  });
});

describe('Marquee LCP background preload', () => {
  const imagePreloads = () => [...document.head.querySelectorAll('link[rel="preload"][as="image"]')];
  const bgUrlOf = (block) => block.style.getPropertyValue('--bg-image').replace(/^url\("|"\)$/g, '');

  beforeEach(() => {
    imagePreloads().forEach((link) => link.remove());
  });

  after(() => {
    imagePreloads().forEach((link) => link.remove());
  });

  it('Preloads the background image at high priority, since it is the LCP element', async () => {
    document.body.innerHTML = marquee;
    const block = document.querySelector('.ax-columns');
    await decorate(block);

    const preloads = imagePreloads();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('fetchpriority')).to.equal('high');
    expect(preloads[0].getAttribute('href')).to.equal(bgUrlOf(block));
  });

  it('Preloads a viewport appropriate variant rather than the raw authored asset', async () => {
    document.body.innerHTML = marquee;
    const block = document.querySelector('.ax-columns');
    await decorate(block);

    const href = imagePreloads()[0].getAttribute('href');
    expect(href).to.contain('format=webply');
    expect(href).to.match(/width=\d+/);
  });

  it('Does not append a duplicate preload when the same block is decorated twice', async () => {
    document.body.innerHTML = marquee;
    await decorate(document.querySelector('.ax-columns'));
    document.body.innerHTML = marquee;
    await decorate(document.querySelector('.ax-columns'));

    expect(imagePreloads().length).to.equal(1);
  });

  it('Falls back to preloading the first picture when there is no background image', async () => {
    document.body.innerHTML = marqueeNoBackground;
    const block = document.querySelector('.ax-columns');
    await decorate(block);

    expect(bgUrlOf(block)).to.equal('');
    const preloads = imagePreloads();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('fetchpriority')).to.equal('high');
    expect(preloads[0].getAttribute('href')).to.contain('fallback-image.jpg');
  });
});
