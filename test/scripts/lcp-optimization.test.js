import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';

const {
  decorateAreaWithLCP,
  decorateLCPImage,
  findLCPImage,
  preloadLCPImage,
} = await import('../../express/code/scripts/scripts.js');

describe('LCP Image Optimization', () => {
  const getPreloadLinks = () => [...document.head.querySelectorAll('link[rel="preload"][as="image"]')];

  beforeEach(() => {
    document.body.innerHTML = '<main><div></div></main>';
    getPreloadLinks().forEach((link) => link.remove());
  });

  afterEach(() => {
    sinon.restore();
    document.body.innerHTML = '';
    getPreloadLinks().forEach((link) => link.remove());
  });

  it('sets loading="eager" on all first-section images and fetchpriority="high" only on the LCP image', () => {
    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <picture>
        <img src="http://localhost:2000/test1.jpg" alt="Test 1" loading="lazy">
      </picture>
      <picture>
        <img src="http://localhost:2000/test2.jpg" alt="Test 2" loading="lazy">
      </picture>
    `;

    decorateLCPImage();

    const [first, second] = firstSection.querySelectorAll('img');
    expect(first.getAttribute('loading')).to.equal('eager');
    expect(first.getAttribute('fetchpriority')).to.equal('high');
    expect(second.getAttribute('loading')).to.equal('eager');
    expect(second.getAttribute('fetchpriority')).to.be.null;
  });

  it('selects the matching mobile <source> when desktop media query does not match', () => {
    sinon.stub(window, 'matchMedia').callsFake((query) => ({
      matches: query !== '(min-width: 600px)',
      media: query,
    }));

    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <picture>
        <source type="image/webp" srcset="http://localhost:2000/hero.png?width=2000&format=webply" media="(min-width: 600px)">
        <source type="image/webp" srcset="http://localhost:2000/hero.png?width=750&format=webply">
        <source type="image/png" srcset="http://localhost:2000/hero.png?width=2000&format=png" media="(min-width: 600px)">
        <img src="http://localhost:2000/hero.png?width=750&format=png" alt="Hero" loading="lazy">
      </picture>
    `;

    preloadLCPImage(firstSection.querySelector('img'));

    const preloads = getPreloadLinks();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('type')).to.equal('image/webp');
    expect(preloads[0].getAttribute('imagesrcset')).to.equal('http://localhost:2000/hero.png?width=750&format=webply');
    expect(preloads[0].getAttribute('media')).to.be.null;
    expect(preloads[0].fetchPriority).to.equal('high');
  });

  it('selects the desktop <source> when desktop media query matches', () => {
    sinon.stub(window, 'matchMedia').callsFake((query) => ({
      matches: query === '(min-width: 600px)',
      media: query,
    }));

    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <picture>
        <source type="image/webp" srcset="http://localhost:2000/hero.png?width=2000&format=webply" media="(min-width: 600px)">
        <source type="image/webp" srcset="http://localhost:2000/hero.png?width=750&format=webply">
        <img src="http://localhost:2000/hero.png?width=750&format=png" alt="Hero" loading="lazy">
      </picture>
    `;

    preloadLCPImage(firstSection.querySelector('img'));

    const preloads = getPreloadLinks();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('imagesrcset')).to.equal('http://localhost:2000/hero.png?width=2000&format=webply');
    expect(preloads[0].getAttribute('media')).to.equal('(min-width: 600px)');
  });

  it('falls back to img.src when no <source> matches the viewport', () => {
    sinon.stub(window, 'matchMedia').returns({ matches: false });

    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <picture>
        <source type="image/webp" srcset="http://localhost:2000/desktop.webp" media="(min-width: 1200px)">
        <img src="http://localhost:2000/fallback.png" alt="Fallback" loading="lazy">
      </picture>
    `;

    preloadLCPImage(firstSection.querySelector('img'));

    const preloads = getPreloadLinks();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('href')).to.equal('http://localhost:2000/fallback.png');
  });

  it('skips decorative background row in undecorated legacy grid-marquee and promotes the first card image', () => {
    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <div class="grid-marquee ratings">
        <div><div><h1>The quick and easy create-anything app.</h1></div></div>
        <div><div><picture><img src="http://localhost:2000/bg-gradient.png" alt="" loading="lazy"></picture></div></div>
        <div><div><picture><img src="http://localhost:2000/card-1.png" alt="" loading="lazy"></picture></div></div>
        <div><div><picture><img src="http://localhost:2000/card-2.png" alt="" loading="lazy"></picture></div></div>
      </div>
    `;

    decorateLCPImage();

    const [bgImg, card1Img, card2Img] = firstSection.querySelectorAll('img');
    expect(bgImg.getAttribute('loading')).to.equal('eager');
    expect(bgImg.getAttribute('fetchpriority')).to.be.null;
    expect(card1Img.getAttribute('loading')).to.equal('eager');
    expect(card1Img.getAttribute('fetchpriority')).to.equal('high');
    expect(card2Img.getAttribute('loading')).to.equal('eager');
    expect(card2Img.getAttribute('fetchpriority')).to.be.null;

    const preloads = getPreloadLinks();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('href')).to.equal('http://localhost:2000/card-1.png');
  });

  it('skips images inside .background and .section-metadata, falling back to first image if all are decorative', () => {
    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = `
      <div class="section-metadata"><img src="http://localhost:2000/sec-bg.png" alt=""></div>
      <div class="background"><img src="http://localhost:2000/block-bg.png" alt=""></div>
      <div class="foreground"><img src="http://localhost:2000/hero-fg.png" alt=""></div>
    `;

    expect(findLCPImage(firstSection.querySelectorAll('img')).src).to.equal('http://localhost:2000/hero-fg.png');

    firstSection.querySelector('.foreground').remove();
    expect(findLCPImage(firstSection.querySelectorAll('img')).src).to.equal('http://localhost:2000/sec-bg.png');
  });

  it('does not add duplicate preload links', () => {
    const firstSection = document.querySelector('main > div');
    firstSection.innerHTML = '<img src="http://localhost:2000/test-image.jpg" alt="Test">';

    const img = firstSection.querySelector('img');
    preloadLCPImage(img);
    preloadLCPImage(img);

    expect(getPreloadLinks().length).to.equal(1);
  });

  it('falls back to first image on page when first section has no images', () => {
    document.body.innerHTML = `
      <main>
        <div><p>No images here</p></div>
        <div><img src="http://localhost:2000/elsewhere.jpg" alt="Elsewhere" loading="lazy"></div>
      </main>
    `;

    decorateLCPImage();

    const fallbackImg = document.querySelector('img');
    expect(fallbackImg.getAttribute('loading')).to.equal('eager');
    expect(fallbackImg.getAttribute('fetchpriority')).to.equal('high');
    expect(getPreloadLinks().length).to.equal(1);
  });

  it('only optimizes images in first section, not other sections', () => {
    document.body.innerHTML = `
      <main>
        <div>
          <img src="http://localhost:2000/first.jpg" alt="First section" loading="lazy">
        </div>
        <div>
          <img src="http://localhost:2000/second.jpg" alt="Second section" loading="lazy">
        </div>
      </main>
    `;

    decorateLCPImage();

    const firstImg = document.querySelector('main > div:first-child img');
    const secondImg = document.querySelector('main > div:nth-child(2) img');
    expect(firstImg.getAttribute('loading')).to.equal('eager');
    expect(firstImg.getAttribute('fetchpriority')).to.equal('high');
    expect(secondImg.getAttribute('loading')).to.equal('lazy');
    expect(secondImg.getAttribute('fetchpriority')).to.be.null;
  });
});

// decorateAreaWithLCP guards the fragment preload behind a one-shot module-level
// flag with no reset, so test order matters: the cases that must not consume the
// guard run first, then the successful preload, then the one-shot check.
describe('decorateAreaWithLCP (MEP fragment LCP preload)', () => {
  let fragmentLink;

  const getPreloadLinks = () => [...document.head.querySelectorAll('link[rel="preload"][as="image"]')];

  // What Milo MEP fetches and passes as `area`: a detached document whose body
  // holds a single section div. Detached imgs never load, nothing is fetched.
  const makeFragmentDoc = (innerHtml) => {
    const doc = document.implementation.createHTMLDocument('fragment');
    doc.body.innerHTML = `<div>${innerHtml}</div>`;
    return doc;
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <main>
        <div>
          <a class="fragment" href="/express/fragments/hero"></a>
        </div>
      </main>`;
    fragmentLink = document.querySelector('a.fragment');
    getPreloadLinks().forEach((link) => link.remove());
  });

  afterEach(() => {
    document.body.innerHTML = '';
    getPreloadLinks().forEach((link) => link.remove());
  });

  it('still decorates the area when no fragmentLink is passed, without preloading', () => {
    const fragmentDoc = makeFragmentDoc('<img src="http://localhost:2000/fragment-hero.png" alt="Fragment hero" loading="lazy">');
    decorateAreaWithLCP(fragmentDoc, {});

    expect(getPreloadLinks().length).to.equal(0);
    const img = fragmentDoc.querySelector('img');
    expect(img.getAttribute('fetchpriority')).to.be.null;
    // decorateArea ran on the fragment: it removes `loading` from the area's first image
    expect(img.getAttribute('loading')).to.be.null;
  });

  it('does not preload when fragmentLink is not the topmost a.fragment in the LCP section', () => {
    const otherLink = document.createElement('a');
    otherLink.className = 'fragment';
    otherLink.href = '/express/fragments/other';
    fragmentLink.after(otherLink);

    const fragmentDoc = makeFragmentDoc('<img src="http://localhost:2000/other.png" alt="Other" loading="lazy">');
    decorateAreaWithLCP(fragmentDoc, { fragmentLink: otherLink });

    expect(getPreloadLinks().length).to.equal(0);
    expect(fragmentDoc.querySelector('img').getAttribute('fetchpriority')).to.be.null;
  });

  it('does not preload or consume the one-shot guard when the fragment has no images', () => {
    const fragmentDoc = makeFragmentDoc('<p>No images here</p>');
    decorateAreaWithLCP(fragmentDoc, { fragmentLink });

    expect(getPreloadLinks().length).to.equal(0);
  });

  it('eager-loads and preloads the fragment images when the fragment replaces the LCP section', () => {
    const fragmentDoc = makeFragmentDoc(`
      <img src="http://localhost:2000/fragment-hero.png" alt="Fragment hero" loading="lazy">
      <img src="http://localhost:2000/fragment-secondary.png" alt="Fragment secondary" loading="lazy">`);
    decorateAreaWithLCP(fragmentDoc, { fragmentLink });

    const preloads = getPreloadLinks();
    expect(preloads.length).to.equal(1);
    expect(preloads[0].getAttribute('href')).to.equal('http://localhost:2000/fragment-hero.png');
    expect(preloads[0].fetchPriority).to.equal('high');

    const [first, second] = fragmentDoc.querySelectorAll('img');
    expect(first.getAttribute('fetchpriority')).to.equal('high');
    // eagerLoad sets loading="eager", then decorateArea strips `loading` from
    // the area's first image
    expect(first.getAttribute('loading')).to.be.null;
    expect(second.getAttribute('loading')).to.equal('eager');
    expect(second.getAttribute('fetchpriority')).to.be.null;
  });

  it('only preloads once: later fragments are not preloaded after the guard is consumed', () => {
    const fragmentDoc = makeFragmentDoc('<img src="http://localhost:2000/late-fragment.png" alt="Late fragment" loading="lazy">');
    decorateAreaWithLCP(fragmentDoc, { fragmentLink });

    expect(getPreloadLinks().length).to.equal(0);
    expect(fragmentDoc.querySelector('img').getAttribute('fetchpriority')).to.be.null;
  });
});
