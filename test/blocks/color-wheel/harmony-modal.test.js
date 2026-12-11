/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import { executeServerCommand, sendKeys, sendMouse, setViewport } from '@web/test-runner-commands';
import createHarmonyModalContent from '../../../express/code/blocks/color-wheel/createHarmonyModal.js';
import { setLibs } from '../../../express/code/scripts/utils.js';
import { createModalManager } from '../../../express/code/scripts/color-shared/modal/createModalManager.js';

setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });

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

  describe('rendered modal keyboard focus', () => {
    let manager;
    let trigger;
    let background;
    let modalStyle;
    let openPromise;

    const waitForAnimation = () => new Promise((resolve) => {
      setTimeout(resolve, 350);
    });
    const selectedCard = () => view.element.querySelector('[aria-checked="true"]');
    const closeButton = () => document.querySelector('.ax-color-modal-close');
    const confirmButton = () => view.element.querySelector('.color-harmony-modal-confirm');
    const expectFocus = (element) => expect(document.activeElement === element).to.equal(true);

    async function tabBack() {
      await sendKeys({ down: 'Shift' });
      try {
        await sendKeys({ press: 'Tab' });
      } finally {
        await sendKeys({ up: 'Shift' });
      }
    }

    async function openModal() {
      trigger.focus();
      await sendKeys({ press: 'Enter' });
      await openPromise;
      await waitForAnimation();
      expectFocus(selectedCard());
    }

    before(async () => {
      modalStyle = document.createElement('link');
      modalStyle.rel = 'stylesheet';
      modalStyle.href = '/express/code/scripts/color-shared/modal/modal-styles.css';
      await new Promise((resolve, reject) => {
        modalStyle.onload = resolve;
        modalStyle.onerror = reject;
        document.head.append(modalStyle);
      });
    });

    beforeEach(async () => {
      await executeServerCommand('bring-to-front');
      await setViewport({ width: 1440, height: 900 });
      view.element.remove();
      manager = createModalManager();
      trigger = document.createElement('button');
      trigger.textContent = 'Learn More';
      background = document.createElement('a');
      background.href = '#background';
      background.textContent = 'AdChoices';
      document.body.append(trigger, background);
      trigger.addEventListener('click', () => {
        openPromise = manager.open({
          title: 'Learn about color harmonies',
          content: view.element,
          initialFocusSelector: selectedCard,
        });
      });
      confirmButton().addEventListener('click', () => manager.close());
      await openModal();
    });

    afterEach(() => {
      manager.destroy();
      trigger.remove();
      background.remove();
    });

    after(() => modalStyle.remove());

    it('traps backward and forward Tab after clicking a non-first card, then Escape restores the trigger', async () => {
      // Start on Custom so this exercises the ticket's non-first-card selection.
      await sendKeys({ press: 'Home' });
      const analogous = view.element.querySelector('[data-harmony-value="ANALOGOUS"]');
      const rect = analogous.getBoundingClientRect();
      await sendMouse({
        type: 'click',
        position: [Math.round(rect.x + rect.width / 2), Math.round(rect.y + rect.height / 2)],
      });
      expectFocus(analogous);
      expect(view.getSelectedValue()).to.equal('ANALOGOUS');
      expect(confirmed).to.deep.equal([]);

      await tabBack();
      expectFocus(closeButton());
      await sendKeys({ press: 'Tab' });
      expectFocus(analogous);
      await sendKeys({ press: 'Tab' });
      expectFocus(confirmButton());
      await sendKeys({ press: 'Tab' });
      expectFocus(closeButton());
      await sendKeys({ press: 'Escape' });
      await waitForAnimation();
      expect(manager.isOpen()).to.equal(false);
      expectFocus(trigger);
      expect(confirmed).to.deep.equal([]);
    });

    it('recomputes tab boundaries after keyboard selection and palette rerender, applies only on confirmation and reopens cleanly', async () => {
      const oldPalette = view.element.querySelector('.ax-swatch-strip');
      await sendKeys({ press: 'End' });
      expect(view.getSelectedValue()).to.equal('TRIAD');
      expectFocus(selectedCard());
      expect(view.element.querySelector('.ax-swatch-strip')).to.not.equal(oldPalette);
      await tabBack();
      expectFocus(closeButton());
      await tabBack();
      expectFocus(confirmButton());
      await tabBack();
      expectFocus(selectedCard());

      await sendKeys({ press: 'ArrowRight' });
      expect(view.getSelectedValue()).to.equal('CUSTOM');
      await sendKeys({ press: 'ArrowLeft' });
      expect(view.getSelectedValue()).to.equal('TRIAD');
      expect(confirmed).to.deep.equal([]);
      await sendKeys({ press: 'Tab' });
      expectFocus(confirmButton());
      await sendKeys({ press: 'Enter' });
      await waitForAnimation();
      expect(confirmed).to.deep.equal(['TRIAD']);
      expect(manager.isOpen()).to.equal(false);
      expectFocus(trigger);

      await openModal();
      await tabBack();
      expectFocus(closeButton());
      await sendKeys({ press: 'Enter' });
      await waitForAnimation();
      expect(manager.isOpen()).to.equal(false);
      expectFocus(trigger);
    });
  });
});
