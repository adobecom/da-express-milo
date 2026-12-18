import { readFile, setViewport } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import {
  delayFloatingCtaUntilMiniEditorPassed,
  delayFloatingCtaUntilViewportPassed,
  initShortViewportInline,
  syncFloatingCtaAccessibility,
} from '../../../express/code/scripts/widgets/floating-cta.js';

const floatingCtaCss = await readFile({ path: '../../../express/code/scripts/widgets/floating-cta.css' });

describe('Floating CTA mini editor delay', () => {
  let originalIntersectionObserver;
  let observerCallback;
  let observedTarget;

  beforeEach(() => {
    originalIntersectionObserver = window.IntersectionObserver;
    observerCallback = undefined;
    observedTarget = undefined;
    window.IntersectionObserver = class MockIntersectionObserver {
      constructor(callback) {
        observerCallback = callback;
        this.observe = (target) => {
          observedTarget = target;
        };
      }
    };
    sinon.stub(window, 'requestAnimationFrame').callsFake((callback) => {
      queueMicrotask(() => callback(performance.now()));
      return 1;
    });
  });

  afterEach(() => {
    sinon.restore();
    window.IntersectionObserver = originalIntersectionObserver;
    document.body.replaceChildren();
  });

  it('stays hidden until the entire mini editor has scrolled above the viewport', () => {
    document.body.innerHTML = `
      <div class="mini-editor"></div>
      <div class="floating-button-wrapper">
        <div class="floating-button"></div>
      </div>`;
    const miniEditor = document.querySelector('.mini-editor');
    const wrapper = document.querySelector('.floating-button-wrapper');
    const button = document.querySelector('.floating-button');
    let restored = false;

    delayFloatingCtaUntilMiniEditorPassed(
      wrapper,
      button,
      miniEditor,
      () => { restored = true; },
    );

    expect(observedTarget).to.equal(miniEditor);
    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.true;
    expect(wrapper.getAttribute('aria-hidden')).to.equal('true');
    expect(wrapper.hasAttribute('inert')).to.be.true;

    observerCallback([{ boundingClientRect: { bottom: 500 } }]);
    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.true;
    expect(button.style.bottom).to.equal('0px');
    expect(restored).to.be.false;

    observerCallback([{ boundingClientRect: { bottom: 0 } }]);
    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.false;
    expect(wrapper.hasAttribute('aria-hidden')).to.be.false;
    expect(wrapper.hasAttribute('inert')).to.be.false;
    expect(restored).to.be.true;
  });

  it('tracks mini editor position when IntersectionObserver is unavailable', async () => {
    window.IntersectionObserver = undefined;
    document.body.innerHTML = `
      <div class="mini-editor"></div>
      <div class="floating-button-wrapper">
        <div class="floating-button"></div>
      </div>`;
    const miniEditor = document.querySelector('.mini-editor');
    const wrapper = document.querySelector('.floating-button-wrapper');
    const button = document.querySelector('.floating-button');
    let miniEditorBottom = 500;
    let restored = false;
    miniEditor.getBoundingClientRect = () => ({ bottom: miniEditorBottom });

    delayFloatingCtaUntilMiniEditorPassed(
      wrapper,
      button,
      miniEditor,
      () => { restored = true; },
    );

    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.true;
    expect(button.style.bottom).to.equal('0px');

    miniEditorBottom = 0;
    window.dispatchEvent(new Event('scroll'));
    await Promise.resolve();

    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.false;
    expect(restored).to.be.true;
  });

  it('does nothing when a mini editor is not authored', () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('div');

    delayFloatingCtaUntilMiniEditorPassed(wrapper, button, null, () => {});

    expect(observedTarget).to.be.undefined;
    expect(wrapper.classList.contains('floating-button--mini-editor-suppressed')).to.be.false;
  });
});

describe('Floating CTA hero delay', () => {
  beforeEach(() => {
    sinon.stub(window, 'requestAnimationFrame').callsFake((callback) => {
      queueMicrotask(() => callback(performance.now()));
      return 1;
    });
  });
  afterEach(() => {
    sinon.restore();
    document.body.replaceChildren();
  });

  it('reveals after the hero fully exits the viewport', async () => {
    document.body.innerHTML = `
      <div class="resume-hero"></div>
      <div class="floating-button-wrapper">
        <div class="floating-button"></div>
      </div>`;
    const hero = document.querySelector('.resume-hero');
    const wrapper = document.querySelector('.floating-button-wrapper');
    const button = document.querySelector('.floating-button');
    let heroBottom = 500;
    let restored = false;
    hero.getBoundingClientRect = () => ({ bottom: heroBottom });

    delayFloatingCtaUntilViewportPassed(
      wrapper,
      button,
      hero,
      () => { restored = true; },
    );

    expect(wrapper.classList.contains('floating-button--hero-suppressed')).to.be.true;
    expect(wrapper.getAttribute('aria-hidden')).to.equal('true');
    expect(wrapper.hasAttribute('inert')).to.be.true;

    heroBottom = 1;
    window.dispatchEvent(new Event('scroll'));
    await Promise.resolve();
    expect(wrapper.classList.contains('floating-button--hero-suppressed')).to.be.true;
    expect(button.style.bottom).to.equal('0px');
    expect(restored).to.be.false;

    heroBottom = 0;
    window.dispatchEvent(new Event('scroll'));
    await Promise.resolve();
    expect(wrapper.classList.contains('floating-button--hero-suppressed')).to.be.false;
    expect(wrapper.hasAttribute('aria-hidden')).to.be.false;
    expect(wrapper.hasAttribute('inert')).to.be.false;
    expect(restored).to.be.true;
  });

  it('stays inaccessible until all suppression states clear', () => {
    const wrapper = document.createElement('div');
    wrapper.classList.add(
      'floating-button--hero-suppressed',
      'floating-button--mini-editor-suppressed',
    );
    syncFloatingCtaAccessibility(wrapper);

    wrapper.classList.remove('floating-button--hero-suppressed');
    syncFloatingCtaAccessibility(wrapper);

    expect(wrapper.getAttribute('aria-hidden')).to.equal('true');
    expect(wrapper.hasAttribute('inert')).to.be.true;

    wrapper.classList.remove('floating-button--mini-editor-suppressed');
    syncFloatingCtaAccessibility(wrapper);

    expect(wrapper.hasAttribute('aria-hidden')).to.be.false;
    expect(wrapper.hasAttribute('inert')).to.be.false;
  });

  it('makes the existing suppression state inaccessible', () => {
    const wrapper = document.createElement('div');
    wrapper.classList.add('floating-button--suppressed');

    syncFloatingCtaAccessibility(wrapper);

    expect(wrapper.getAttribute('aria-hidden')).to.equal('true');
    expect(wrapper.hasAttribute('inert')).to.be.true;
  });

  it('removes and restores focusability when inert is unavailable', () => {
    const inertDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
    delete HTMLElement.prototype.inert;
    document.body.innerHTML = `
      <div class="floating-button-wrapper floating-button--suppressed">
        <a href="/express/">Create</a>
        <button tabindex="2">Upload</button>
      </div>`;
    const wrapper = document.querySelector('.floating-button-wrapper');
    const [link, button] = wrapper.querySelectorAll('a, button');

    try {
      syncFloatingCtaAccessibility(wrapper);
      expect(link.getAttribute('tabindex')).to.equal('-1');
      expect(button.getAttribute('tabindex')).to.equal('-1');

      wrapper.classList.remove('floating-button--suppressed');
      syncFloatingCtaAccessibility(wrapper);
      expect(link.hasAttribute('tabindex')).to.be.false;
      expect(button.getAttribute('tabindex')).to.equal('2');
    } finally {
      if (inertDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'inert', inertDescriptor);
      }
    }
  });

  it('does nothing when a hero is not authored', () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('div');

    delayFloatingCtaUntilViewportPassed(wrapper, button, null, () => {});

    expect(wrapper.classList.contains('floating-button--hero-suppressed')).to.be.false;
  });
});

describe('Floating CTA short viewport suppression', () => {
  let listeners;
  let matches;
  let wrapper;
  let inlineCta;
  let main;

  beforeEach(() => {
    listeners = [];
    matches = false;
    sinon.stub(window, 'matchMedia').callsFake(() => ({
      get matches() { return matches; },
      addEventListener: (_, cb) => listeners.push(cb),
    }));
    document.body.dataset.device = 'desktop';
    main = document.createElement('main');
    document.body.append(main);
    wrapper = document.createElement('div');
    wrapper.innerHTML = '<a href="/x">Go</a>';
    inlineCta = document.createElement('a');
    inlineCta.className = 'same-fcta';
    main.append(wrapper, document.createElement('div'));
  });

  afterEach(() => {
    window.matchMedia.restore();
    main.remove();
    delete document.body.dataset.device;
  });

  const setMatches = (value) => {
    matches = value;
    listeners.forEach((cb) => cb());
  };

  it('renders inline above the footer and restores same-fcta on short viewports', () => {
    initShortViewportInline(wrapper, [inlineCta]);
    expect(wrapper.classList.contains('floating-button--short-viewport-inline')).to.be.false;
    expect(inlineCta.classList.contains('same-fcta')).to.be.true;

    setMatches(true);
    expect(wrapper.classList.contains('floating-button--short-viewport-inline')).to.be.true;
    expect(wrapper.hasAttribute('inert')).to.be.false;
    expect(wrapper.getAttribute('aria-hidden')).to.be.null;
    expect(document.querySelector('main').lastElementChild).to.equal(wrapper);
    expect(inlineCta.classList.contains('same-fcta')).to.be.false;

    setMatches(false);
    expect(wrapper.classList.contains('floating-button--short-viewport-inline')).to.be.false;
    expect(wrapper.hasAttribute('inert')).to.be.false;
    expect(inlineCta.classList.contains('same-fcta')).to.be.true;
  });

  it('applies on initial short load and keeps other suppression intact', () => {
    matches = true;
    wrapper.classList.add('floating-button--hidden');
    initShortViewportInline(wrapper, [inlineCta]);
    expect(wrapper.classList.contains('floating-button--short-viewport-inline')).to.be.true;
    expect(wrapper.hasAttribute('inert')).to.be.false;
    setMatches(false);
    expect(wrapper.hasAttribute('inert')).to.be.true;
  });

  it('does nothing on non-desktop devices', () => {
    document.body.dataset.device = 'mobile';
    matches = true;
    initShortViewportInline(wrapper, [inlineCta]);
    expect(wrapper.classList.contains('floating-button--short-viewport-inline')).to.be.false;
  });
});

describe('Floating CTA scroll padding', () => {
  let stylesheet;
  let wrapper;

  before(() => {
    stylesheet = document.createElement('style');
    stylesheet.textContent = floatingCtaCss;
    document.head.append(stylesheet);
  });

  after(() => {
    stylesheet.remove();
  });

  beforeEach(() => {
    wrapper = document.createElement('div');
    wrapper.className = 'floating-button-wrapper floating-button--below-the-fold';
    wrapper.dataset.audience = 'desktop';
    document.body.dataset.device = 'desktop';
    document.body.append(wrapper);
  });

  afterEach(async () => {
    wrapper.remove();
    document.body.classList.remove('branch-banner-is-active');
    delete document.body.dataset.device;
    await setViewport({ width: 1280, height: 900 });
  });

  it('reserves 150px while the floating button is visible', async () => {
    await setViewport({ width: 1280, height: 900 });
    expect(getComputedStyle(document.documentElement).scrollPaddingBottom).to.equal('150px');
  });

  it('clears reserved space when the floating button is hidden', async () => {
    await setViewport({ width: 1280, height: 900 });
    wrapper.classList.add('floating-button--hidden');
    // Initial value is `auto` when the :has() rule no longer matches.
    expect(getComputedStyle(document.documentElement).scrollPaddingBottom).to.equal('auto');
  });

  it('reserves 226px with the Branch banner below 900px', async () => {
    await setViewport({ width: 390, height: 800 });
    document.body.classList.add('branch-banner-is-active');
    expect(getComputedStyle(document.documentElement).scrollPaddingBottom).to.equal('226px');
  });

  it('keeps 150px with the Branch banner at desktop widths', async () => {
    await setViewport({ width: 1280, height: 900 });
    document.body.classList.add('branch-banner-is-active');
    expect(getComputedStyle(document.documentElement).scrollPaddingBottom).to.equal('150px');
  });
});
