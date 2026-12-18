/* eslint-env mocha */
/* eslint-disable no-unused-expressions */

import { readFile } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';

const [
  ,
  { default: decorate, decorateTextWithTag },
  colorCarouselHelpers,
  { serviceManager },
] = await Promise.all([
  import('../../../express/code/scripts/scripts.js'),
  import('../../../express/code/blocks/cta-carousel/cta-carousel.js'),
  import('../../../express/code/blocks/cta-carousel/color-carousel.js'),
  import('../../../express/code/libs/services/index.js'),
]);

const create = await readFile({ path: './mocks/create.html' });
const quickAction = await readFile({ path: './mocks/quick-action.html' });
const genAI = await readFile({ path: './mocks/gen-ai.html' });
const genAiQuickAction = await readFile({ path: './mocks/gen-ai-quick-action.html' });
const genAiUpload = await readFile({ path: './mocks/gen-ai-upload.html' });
const colorMock = await readFile({ path: './mocks/color.html' });

describe('CTA Carousel - Create Variant', () => {
  beforeEach(() => {
    document.body.innerHTML = create;
    window.placeholders = { 'search-branch-links': 'https://adobesparkpost.app.link/c4bWARQhWAb' };
  });

  it('has a heading', async () => {
    const createVariant = document.getElementById('create-variant');
    await decorate(createVariant);
    const heading = createVariant.querySelector('.cta-carousel-heading-section h2, h3, h4, h5 ,h6');
    expect(heading).to.exist;
  });

  it('has subtext in the heading', async () => {
    const createVariant = document.getElementById('create-variant');
    await decorate(createVariant);
    const subtext = createVariant.querySelector('.cta-carousel-heading-section p');
    expect(subtext).to.exist;
  });

  it('supports up to 2 CTAs', async () => {
    const createVariant = document.getElementById('create-variant');
    await decorate(createVariant);
    const cards = createVariant.querySelectorAll('.card');

    let ctaCounts = 0;
    cards.forEach((card) => {
      const ctas = card.querySelectorAll('a');
      ctaCounts = Math.max(ctas.length, ctaCounts);
    });
    expect(ctaCounts).to.be.greaterThan(1);
  });

  it('support video media', async () => {
    const createVariant = document.getElementById('create-variant');
    await decorate(createVariant);
    const videoMedia = createVariant.querySelector('.media-wrapper video');

    expect(videoMedia).to.exist;
  });

  it('linkless card will have coming soon class', async () => {
    const createVariant = document.getElementById('create-variant');
    await decorate(createVariant);
    const cards = createVariant.querySelectorAll('.card');
    const linkLessCard = Array.from(cards).find((card) => !card.querySelector('.links-wrapper > a'));

    expect(linkLessCard).to.exist;
    expect(linkLessCard.classList.contains('coming-soon')).to.be.true;
  });

  it('tag generate helper works', async () => {
    const pTag = decorateTextWithTag('Text to image (Beta) [AI]');
    const spanTag = pTag.querySelector('span.tag');
    expect(spanTag).to.exist;
  });
});

describe('CTA Carousel - Quick Action Variant', () => {
  beforeEach(() => {
    document.body.innerHTML = quickAction;
  });

  it('supports only one CTA', async () => {
    const qaVariant = document.getElementById('qa-variant');
    await decorate(qaVariant);
    const cards = qaVariant.querySelectorAll('.card');
    let ctaCounts = 0;
    cards.forEach((card) => {
      const ctas = card.querySelectorAll('a');
      ctaCounts = Math.max(ctas.length, ctaCounts);
    });

    expect(ctaCounts).to.be.lessThan(2);
  });
});

describe('CTA Carousel - Gen AI variant', async () => {
  beforeEach(() => {
    document.body.innerHTML = genAI;
  });

  it('supports prompt form', async () => {
    const gaVariant = document.getElementById('ga-variant');
    await decorate(gaVariant);
    const cards = gaVariant.querySelectorAll('.card');
    let formFound;
    let textAreaFound;
    let buttonFound;

    cards.forEach((card) => {
      formFound = formFound || card.querySelector('form.gen-ai-input-form');
      textAreaFound = textAreaFound || card.querySelector('textarea.gen-ai-input');
      buttonFound = buttonFound || card.querySelector('button.gen-ai-submit');
    });

    expect(formFound).to.exist;
    expect(textAreaFound).to.exist;
    expect(buttonFound).to.exist;
  });

  it('form input responds to keypress events', async () => {
    const gaVariant = document.getElementById('ga-variant');
    await decorate(gaVariant);
    const form = gaVariant.querySelector('form.gen-ai-input-form');
    const input = form.querySelector('textarea.gen-ai-input');
    const button = form.querySelector('button.gen-ai-submit');

    input.value = 'test';
    input.dispatchEvent(new Event('input'));
    expect(button.disabled).to.be.false;
  });
});

describe('CTA Carousel - Quick Action + Gen AI combo', async () => {
  beforeEach(() => {
    document.body.innerHTML = genAiQuickAction;
  });

  it('first card has gen AI input', async () => {
    const qgVariant = document.getElementById('qa-ga-variant');
    await decorate(qgVariant);
    const card = qgVariant.querySelector('.card');
    const formFound = card.querySelector('form.gen-ai-input-form');
    const textAreaFound = card.querySelector('textarea.gen-ai-input');
    const buttonFound = card.querySelector('button.gen-ai-submit');

    expect(formFound).to.exist;
    expect(textAreaFound).to.exist;
    expect(buttonFound).to.exist;
  });
});

describe('Gen AI + Upload Combo', async () => {
  beforeEach(() => {
    document.body.innerHTML = genAiUpload;
  });

  it('first card has gen AI upload link', async () => {
    const guVariant = document.getElementById('ga-upload-variant');
    await decorate(guVariant);

    const card = guVariant.querySelector('.card');
    const uploadLink = card.querySelector('.gen-ai-upload');

    expect(uploadLink).to.exist;
  });
});

describe('CTA Carousel - Color Variant', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
    document.body.innerHTML = colorMock;
  });

  afterEach(() => {
    sandbox.restore();
  });

  it('renders authored palette cards with 5 swatches, gallery controls, and explore URLs', async () => {
    const block = document.getElementById('color-authored-variant');
    await decorate(block);

    const heading = block.querySelector('.cta-carousel-heading');
    expect(heading?.textContent).to.equal('Explore color themes');

    const cards = block.querySelectorAll('.color-card');
    expect(cards.length).to.equal(2);

    const firstSwatches = cards[0].querySelectorAll('.color-card-swatch');
    expect(firstSwatches.length).to.equal(5);
    expect(cards[0].querySelector('.color-card-title')?.textContent).to.equal('Summer');

    const firstCta = cards[0].querySelector('.color-card-cta');
    expect(firstCta).to.exist;
    expect(firstCta.textContent).to.equal('Browse now');
    const firstUrl = new URL(firstCta.href);
    expect(firstUrl.origin + firstUrl.pathname).to.equal('https://color.adobe.com/explore');
    expect(firstUrl.searchParams.get('q')).to.equal('Summer');
    expect(firstUrl.searchParams.get('theme')).to.equal('color-palettes');

    const secondCta = cards[1].querySelector('.color-card-cta');
    expect(secondCta.textContent).to.equal('Explore theme');
    expect(new URL(secondCta.href).searchParams.get('q')).to.equal('Vintage');

    const prevBtn = block.querySelector('.gallery-control .prev');
    const nextBtn = block.querySelector('.gallery-control .next');
    expect(prevBtn).to.exist;
    expect(nextBtn).to.exist;
  });

  it('renders gradient strip and color-gradients theme param for gradients variant', async () => {
    const block = document.getElementById('color-gradients-variant');
    await decorate(block);

    const card = block.querySelector('.color-card');
    expect(card.classList.contains('color-card--gradient')).to.be.true;

    const strip = card.querySelector('.color-card-strip--gradient');
    expect(strip).to.exist;
    expect(strip.style.background).to.include('linear-gradient');

    const cta = card.querySelector('.color-card-cta');
    const url = new URL(cta.href);
    expect(url.searchParams.get('q')).to.equal('Sunset');
    expect(url.searchParams.get('theme')).to.equal('color-gradients');
  });

  it('toggles expanded state on click and keyboard Enter/Escape', async () => {
    const block = document.getElementById('color-authored-variant');
    await decorate(block);

    const [firstCard, secondCard] = block.querySelectorAll('.color-card');
    firstCard.querySelector('.color-card-media').click();
    expect(firstCard.classList.contains('is-expanded')).to.be.true;

    secondCard.querySelector('.color-card-media').click();
    expect(firstCard.classList.contains('is-expanded')).to.be.false;
    expect(secondCard.classList.contains('is-expanded')).to.be.true;

    secondCard.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(secondCard.classList.contains('is-expanded')).to.be.false;

    firstCard.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(firstCard.classList.contains('is-expanded')).to.be.true;
  });

  it('shows skeleton cards while loading curated API themes and replaces them with fetched cards', async () => {
    let resolveFetch;
    const fetchPromise = new Promise((resolve) => {
      resolveFetch = resolve;
    });

    sandbox.stub(serviceManager, 'getProvider').withArgs('curated').resolves({
      fetchCuratedData: () => fetchPromise,
    });

    const block = document.getElementById('color-api-variant');
    const decoratePromise = decorate(block);

    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(block.getAttribute('aria-busy')).to.equal('true');
    expect(block.querySelectorAll('.color-card--skeleton').length).to.equal(10);

    resolveFetch({
      files: [
        {
          name: 'Ocean Breeze',
          source: 'KULER',
          swatches: [{ hex: '003049' }, { hex: 'D62828' }, { hex: 'F77F00' }, { hex: 'FCBF49' }, { hex: 'EAE2B7' }],
        },
        {
          name: 'Forest Walk',
          source: 'KULER',
          swatches: [{ hex: '2D6A4F' }, { hex: '40916C' }, { hex: '52B788' }, { hex: '74C69D' }, { hex: '95D5B2' }],
        },
      ],
    });

    await decoratePromise;

    expect(block.hasAttribute('aria-busy')).to.be.false;
    expect(block.querySelectorAll('.color-card--skeleton').length).to.equal(0);

    const cards = block.querySelectorAll('.color-card');
    expect(cards.length).to.equal(2);
    expect(cards[0].classList.contains('color-card--no-image')).to.be.true;
    expect(cards[0].querySelector('.color-card-title')?.textContent).to.equal('Ocean Breeze');
    expect(cards[0].querySelectorAll('.color-card-swatch').length).to.equal(5);
  });

  it('normalizes hex values, parses gradients, and builds explore URLs accurately', () => {
    const {
      normalizeHex,
      parseColorsFromText,
      buildGradientCss,
      buildExploreUrl,
      normalizeCuratedItems,
    } = colorCarouselHelpers;

    expect(normalizeHex('ff00aa')).to.equal('#FF00AA');
    expect(normalizeHex('#abc')).to.equal('#ABC');
    expect(normalizeHex('not-a-color')).to.be.null;

    expect(parseColorsFromText('#111111, #222222')).to.deep.equal({
      colors: ['#111111', '#222222'],
      gradient: null,
    });
    expect(parseColorsFromText('linear-gradient(90deg, #000, #fff)')).to.deep.equal({
      colors: [],
      gradient: 'linear-gradient(90deg, #000, #fff)',
    });
    expect(buildGradientCss(['#000000', '#FFFFFF'])).to.equal('linear-gradient(90deg, #000000, #FFFFFF)');

    const url = buildExploreUrl('Neon', { isGradient: true });
    expect(url).to.equal('https://color.adobe.com/explore?q=Neon&theme=color-gradients');

    const normalized = normalizeCuratedItems({
      files: [
        { name: 'Has Both', image: { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, swatches: [{ hex: '112233' }] },
        { name: 'Swatches Only', swatches: [{ hex: '445566' }] },
      ],
    });
    expect(normalized.length).to.equal(1);
    expect(normalized[0].title).to.equal('Has Both');
  });
});
