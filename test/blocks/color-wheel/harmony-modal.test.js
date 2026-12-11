/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import { setViewport } from '@web/test-runner-commands';
import 'axe-core';
import createHarmonyModalContent from '../../../express/code/blocks/color-wheel/createHarmonyModal.js';

const RULES = [
  {
    value: 'CUSTOM',
    label: 'Custom',
    description: 'Random colors.',
    imageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/custom.png',
    summaryImageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/summary/custom.png',
    previewColors: ['#1900AB', '#6BB1FF', '#FF7500', '#FFFDEB', '#0076FF'],
  },
  {
    value: 'ANALOGOUS',
    label: 'Analogous',
    description: 'Neighboring colors.',
    imageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/analogous.png',
    summaryImageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/summary/analogous.png',
    previewColors: ['#1900AB', '#DB8B69', '#FFA000', '#FF1F02', '#FFBE00'],
  },
  {
    value: 'TRIAD',
    label: 'Triad',
    description: 'Evenly spaced colors.',
    imageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/triad.png',
    summaryImageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/summary/triad.png',
    previewColors: ['#1900AB', '#3C00FF', '#00FF0E', '#AA6E39', '#4F4080'],
  },
];

describe('color harmony modal content', () => {
  let view;
  let confirmed;
  let style;

  before(async () => {
    style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/express/code/blocks/color-wheel/color-harmony-modal.css';
    await new Promise((resolve, reject) => {
      style.onload = resolve;
      style.onerror = reject;
      document.head.appendChild(style);
    });
  });

  beforeEach(() => {
    confirmed = [];
    view = createHarmonyModalContent({
      rules: RULES,
      selectedValue: 'ANALOGOUS',
      paletteColors: ['#112233', '#445566', '#778899', '#AABBCC', '#DDEEFF'],
      strings: { title: 'Learn about color harmonies', confirm: 'Apply harmony' },
      onConfirm: (value) => confirmed.push(value),
    });
    document.body.appendChild(view.element);
  });

  afterEach(async () => {
    view.element.remove();
    await setViewport({ width: 800, height: 600 });
  });

  after(() => style.remove());

  it('renders one selectable card per supplied harmony', () => {
    const cards = [...view.element.querySelectorAll('[role="radio"]')];
    expect(cards).to.have.length(RULES.length);
    expect(cards.map((card) => card.dataset.harmonyValue)).to.deep.equal(
      RULES.map((rule) => rule.value),
    );
    expect(cards[1].getAttribute('aria-checked')).to.equal('true');
    // Roving tabindex: only the selected card is in the tab sequence.
    expect(cards[1].tabIndex).to.equal(0);
    expect(cards.map((card) => card.tabIndex)).to.deep.equal([-1, 0, -1]);
    expect(view.element.querySelectorAll('.color-harmony-card-palette-swatch')).to.have.length(15);
    const configuredPalette = view.element.querySelector('.color-harmony-modal-palette-strip .ax-swatch-strip');
    expect(configuredPalette).to.exist;
    expect(configuredPalette.querySelectorAll('.ax-swatch')).to.have.length(5);
    expect(configuredPalette.getAttribute('aria-label')).to.equal('5 colors in palette');
    expect(view.element.querySelector('.color-harmony-modal-summary-palette')).to.not.exist;
    const footerContent = view.element.querySelector('.color-harmony-modal-footer-content');
    expect(footerContent.contains(view.element.querySelector('.color-harmony-modal-summary'))).to.equal(true);
    expect(footerContent.contains(view.element.querySelector('.color-harmony-modal-confirm'))).to.equal(true);
    expect(view.element.querySelector('.color-harmony-modal-confirm').textContent).to.equal('Apply harmony');
    expect(view.element.querySelector('.color-harmony-modal-summary-image').src).to.contain('/harmony-thumbnails/summary/analogous.png');
  });

  it('previews a card selection and applies it only on confirmation', () => {
    const triad = view.element.querySelector('[data-harmony-value="TRIAD"]');
    triad.click();

    expect(view.getSelectedValue()).to.equal('TRIAD');
    expect(triad.getAttribute('aria-checked')).to.equal('true');
    expect(confirmed).to.deep.equal([]);
    expect(view.element.querySelector('.color-harmony-modal-summary-name').textContent).to.equal('Triad');
    const configuredPalette = view.element.querySelector('.color-harmony-modal-palette-strip .ax-swatch-strip');
    const previewColors = [...configuredPalette.querySelectorAll('.ax-swatch')]
      .map((swatch) => swatch.style.backgroundColor);
    expect(previewColors).to.deep.equal([
      'rgb(25, 0, 171)',
      'rgb(60, 0, 255)',
      'rgb(0, 255, 14)',
      'rgb(170, 110, 57)',
      'rgb(79, 64, 128)',
    ]);

    const confirm = view.element.querySelector('.color-harmony-modal-confirm');
    expect(confirm.getAttribute('daa-ll')).to.equal('apply-harmony:triad');
    confirm.click();
    expect(confirmed).to.deep.equal(['TRIAD']);
  });

  it('exposes named, noninteractive footer swatches without prohibited ARIA before and after selection', async () => {
    const assertPalette = async (colors) => {
      const { violations } = await window.axe.run(view.element, {
        runOnly: ['aria-prohibited-attr', 'aria-allowed-attr', 'image-alt'],
      });
      expect(violations).to.deep.equal([]);
      const strip = view.element.querySelector('.color-harmony-modal-palette-strip .ax-swatch-strip');
      expect(strip.getAttribute('role')).to.equal('group');
      expect(strip.getAttribute('aria-label')).to.equal('5 colors in palette');
      const swatches = [...strip.querySelectorAll('.ax-swatch')];
      expect(swatches).to.have.length(5);
      swatches.forEach((swatch, index) => {
        expect(swatch.getAttribute('role')).to.equal('img');
        expect(swatch.getAttribute('aria-label')).to.equal(`Color ${index + 1}: ${colors[index]}`);
        expect(swatch.tabIndex).to.equal(-1);
        expect(swatch.hasAttribute('tabindex')).to.equal(false);
      });
    };

    await assertPalette(RULES[1].previewColors);
    view.element.querySelector('[data-harmony-value="TRIAD"]').click();
    await assertPalette(RULES[2].previewColors);
  });

  it('uses an English, dash-separated harmony name in the apply analytics link name', () => {
    const splitView = createHarmonyModalContent({
      rules: [{
        value: 'SPLIT_COMPLEMENTARY',
        label: 'Complementaire divisee',
        description: 'Split complementary colors.',
        imageSrc: '/express/code/blocks/color-wheel/harmony-thumbnails/split-complementary.png',
        previewColors: ['#1900AB', '#3C00FF', '#00FF0E'],
      }],
      selectedValue: 'SPLIT_COMPLEMENTARY',
    });
    expect(splitView.element.querySelector('.color-harmony-modal-confirm').getAttribute('daa-ll'))
      .to.equal('apply-harmony:split-complementary');
  });

  it('supports arrow, Home, and End navigation with announced selection state', () => {
    const analogous = view.element.querySelector('[data-harmony-value="ANALOGOUS"]');
    analogous.focus();
    analogous.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

    const triad = view.element.querySelector('[data-harmony-value="TRIAD"]');
    expect(document.activeElement).to.equal(triad);
    expect(triad.getAttribute('aria-checked')).to.equal('true');

    const tabStops = () => [...view.element.querySelectorAll('[role="radio"]')]
      .map((card) => card.tabIndex);
    expect(tabStops()).to.deep.equal([-1, -1, 0]);

    triad.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    const custom = view.element.querySelector('[data-harmony-value="CUSTOM"]');
    expect(document.activeElement).to.equal(custom);
    expect(custom.getAttribute('aria-checked')).to.equal('true');
    expect(tabStops()).to.deep.equal([0, -1, -1]);

    custom.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).to.equal(triad);
    expect(tabStops()).to.deep.equal([-1, -1, 0]);
  });

  it('uses one card column on mobile and tablet and two on desktop', async () => {
    const grid = view.element.querySelector('.color-harmony-modal-cards');
    await setViewport({ width: 375, height: 800 });
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).to.have.length(1);

    await setViewport({ width: 1024, height: 800 });
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).to.have.length(1);

    await setViewport({ width: 1440, height: 900 });
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).to.have.length(2);
  });
});
