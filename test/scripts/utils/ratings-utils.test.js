import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { setLibs } from '../../../express/code/scripts/utils.js';
import {
  populateStars,
  hasRated,
  determineActionUsed,
  buildSchema,
  updateSliderStyle,
  fetchRatingsData,
  submitRating,
  sliderFunctionality,
  createRatingSlider,
  RATINGS_CONFIG,
} from '../../../express/code/scripts/utils/ratings-utils.js';

setLibs('/libs');

describe('Ratings Utils', () => {
  let originalGetLibs;
  let originalImport;

  beforeEach(() => {
    // Save original values
    originalGetLibs = window.getLibs;
    originalImport = window.import;

    // Mock getLibs and import
    window.getLibs = () => '/libs';
    window.import = (path) => {
      if (path === '/libs/utils/utils.js') {
        return Promise.resolve({
          getConfig: () => ({
            env: { name: 'prod' },
            locale: { prefix: '/us', ietf: 'en-US' },
          }),
          getMetadata: () => ({ 'rating-sheet': 'test-sheet' }),
          createTag: (tag, attrs, html) => {
            const element = document.createElement(tag);
            if (attrs) Object.assign(element, attrs);
            if (html) element.innerHTML = html;
            return element;
          },
        });
      }
      return Promise.reject(new Error('Unknown module'));
    };
  });

  afterEach(() => {
    // Restore original values
    window.getLibs = originalGetLibs;
    window.import = originalImport;
  });

  describe('populateStars', () => {
    it('should create the correct number of stars', () => {
      const parent = document.createElement('div');
      const count = 5;
      const starType = 'star';

      populateStars(count, starType, parent);

      expect(parent.children.length).to.equal(count);
    });

    it('should handle zero count', () => {
      const parent = document.createElement('div');
      const count = 0;
      const starType = 'star';

      populateStars(count, starType, parent);

      expect(parent.children.length).to.equal(0);
    });

    it('should handle different star types', () => {
      const parent = document.createElement('div');
      const count = 3;
      const starType = 'star-half';

      populateStars(count, starType, parent);

      expect(parent.children.length).to.equal(count);
    });
  });

  describe('hasRated', () => {
    it('should return false for new sheet', () => {
      const result = hasRated('new-sheet');
      expect(result).to.not.be.true; // false or null when localStorage is empty
    });

    it('should return true for previously rated sheet', () => {
      // Set up localStorage with rated sheet
      localStorage.setItem('ccxActionRatings', 'test-sheet,other-sheet');

      const result = hasRated('test-sheet');
      expect(result).to.be.true;

      // Clean up
      localStorage.removeItem('ccxActionRatings');
    });

    it('should handle empty localStorage', () => {
      const result = hasRated('test-sheet');
      expect(result).to.not.be.true; // false or null when localStorage is empty
    });
  });

  describe('determineActionUsed', () => {
    it('should return correct action for segments', () => {
      const segments = 'action1,action2,action3';
      const result = determineActionUsed(segments);
      expect(result).to.be.a('boolean');
    });

    it('should handle empty segments', () => {
      const result = determineActionUsed('');
      expect(result).to.be.a('boolean');
    });

    it('should handle null segments', () => {
      const result = determineActionUsed(null);
      expect(result).to.be.a('boolean');
    });
  });

  describe('buildSchema', () => {
    it('should handle null values', () => {
      const result = buildSchema(null, null);
      expect(result).to.be.undefined;
    });

    it('should handle zero values', () => {
      const result = buildSchema(0, 0);
      expect(result).to.be.undefined;
    });
  });

  describe('updateSliderStyle', () => {
    it('should handle null block', () => {
      const value = 50;

      expect(() => updateSliderStyle(null, value)).to.throw();
    });

    it('should handle zero value', () => {
      const block = document.createElement('div');
      const value = 0;

      expect(() => updateSliderStyle(block, value)).to.throw();
    });
  });

  describe('fetchRatingsData', () => {
    it('should be a function', () => {
      expect(fetchRatingsData).to.be.a('function');
    });
  });

  describe('submitRating', () => {
    it('should be a function', () => {
      expect(submitRating).to.be.a('function');
    });
  });

  describe('sliderFunctionality', () => {
    it('should be a function', () => {
      expect(sliderFunctionality).to.be.a('function');
    });

    it('should handle null block', () => {
      expect(() => sliderFunctionality(null, {})).to.throw();
    });

    it('should handle undefined block', () => {
      expect(() => sliderFunctionality(undefined, {})).to.throw();
    });

    it('should handle empty options', () => {
      const block = document.createElement('div');
      expect(() => sliderFunctionality(block, {})).to.throw();
    });
  });

  describe('sliderFunctionality accessibility', () => {
    const labels = {};
    RATINGS_CONFIG.forEach((cfg, i) => {
      labels[cfg.ratingKey] = `rating-${i + 1}`;
      labels[cfg.textKey] = `label-${i + 1}`;
    });
    const expected = (n) => `rating-${n} - label-${n}`;
    let block;
    let input;
    let scrollStub;

    const wait = (ms = 50) => new Promise((resolve) => { setTimeout(resolve, ms); });
    // Mimics the browser: native arrow stepping happens on keydown, then keyup fires
    const pressArrow = (code, step) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      if (step > 0) input.stepUp(step); else input.stepDown(-step);
      input.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };

    before(() => {
      setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });
    });

    after(() => {
      setLibs('/libs');
    });

    beforeEach(async () => {
      window.placeholders = labels;
      localStorage.clear();
      const { container } = await createRatingSlider('Rate');
      block = document.createElement('div');
      block.append(container);
      document.body.append(block);
      input = block.querySelector('input[type=range]');
      scrollStub = sinon.stub(Element.prototype, 'scrollIntoViewIfNeeded').callsFake(() => {});
    });

    afterEach(() => {
      scrollStub.restore();
      block.remove();
      localStorage.clear();
      delete window.placeholders;
    });

    it('sets aria-valuetext initially without rating or storing', async () => {
      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      await wait();
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(5));
      expect(input.value).to.equal('5');
      expect(block.querySelector('.tooltip--text').textContent).to.equal(expected(5));
      expect(block.classList.contains('five-stars')).to.be.true;
      expect(block.classList.contains('rated')).to.be.false;
      expect(localStorage.getItem('ccxActionRatingsFeedbacktest')).to.be.null;
      expect(window.ratingSubmitCountdown).to.not.be.ok;
      expect(block.querySelector('.timer')).to.not.exist;
    });

    it('restores value and aria-valuetext from storage', async () => {
      localStorage.setItem('ccxActionRatingsFeedbacktest', '4,previous');
      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      await wait();
      expect(input.value).to.equal('4');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(4));
      expect(block.querySelector('.tooltip--text').textContent).to.equal(expected(4));
      expect(block.classList.contains('four-stars')).to.be.true;
      expect(block.classList.contains('five-stars')).to.be.false;
      await wait(100);
      expect(input.value).to.not.equal('5');
    });

    it('does not overwrite a change made right after setup', async () => {
      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      input.value = '2';
      input.dispatchEvent(new Event('change'));
      await wait(100);
      expect(input.value).to.equal('2');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(2));
      expect(block.classList.contains('two-stars')).to.be.true;
      expect(block.classList.contains('five-stars')).to.be.false;
    });

    it('keeps a 2-star change when the initial five-star lookup resolves late', async () => {
      let release;
      const pending = new Promise((resolve) => { release = resolve; });
      let requested = false;
      window.placeholders = { ...labels };
      Object.defineProperty(window.placeholders, 'five-star-rating', {
        get() {
          requested = true;
          return pending;
        },
        enumerable: true,
        configurable: true,
      });
      const until = async (predicate, timeout = 2000) => {
        const start = Date.now();
        while (!predicate()) {
          if (Date.now() - start > timeout) throw new Error('until: timed out');
          // eslint-disable-next-line no-await-in-loop
          await wait(10);
        }
      };

      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      await until(() => requested);

      const tooltip = block.querySelector('.tooltip');
      const tooltipText = block.querySelector('.tooltip--text');
      const tooltipImg = block.querySelector('.tooltip--image');
      let sawFiveStar = false;
      const observer = new MutationObserver(() => {
        if (tooltipText.textContent.includes('rating-5')
          || tooltipImg.outerHTML.includes('emoji-star-struck')) {
          sawFiveStar = true;
        }
      });
      observer.observe(tooltip, { subtree: true, childList: true, characterData: true });

      input.value = '2';
      input.dispatchEvent(new Event('change'));
      await until(() => input.value === '2'
        && input.getAttribute('aria-valuetext') === expected(2)
        && tooltipText.textContent === expected(2)
        && block.classList.contains('two-stars')
        && localStorage.getItem('ccxActionRatingsFeedbacktest') === '2,');
      const imgSnapshot = tooltipImg.outerHTML;
      expect(imgSnapshot).to.not.include('emoji-star-struck');

      release('rating-5');
      await pending;
      await wait();

      expect(input.value).to.equal('2');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(2));
      expect(tooltipText.textContent).to.equal(expected(2));
      expect(tooltipImg.outerHTML).to.equal(imgSnapshot);
      expect(block.classList.contains('two-stars')).to.be.true;
      expect(block.classList.contains('five-stars')).to.be.false;
      expect(localStorage.getItem('ccxActionRatingsFeedbacktest')).to.equal('2,');
      expect(sawFiveStar).to.be.false;
      observer.disconnect();
    });

    it('syncs value, class and aria-valuetext for 1 to 5 on change and star click', async () => {
      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      for (let n = 1; n <= 5; n += 1) {
        input.value = String(n);
        input.dispatchEvent(new Event('change'));
        // eslint-disable-next-line no-await-in-loop
        await wait();
        expect(input.getAttribute('aria-valuetext')).to.equal(expected(n));
        expect(block.classList.contains(RATINGS_CONFIG[n - 1].class)).to.be.true;
      }
      // the shared slider renders a single .stars element, which maps to rating 1
      block.querySelector('.stars').click();
      await wait();
      expect(input.value).to.equal('1');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(1));
    });

    it('moves exactly one step per arrow key and stays within bounds', async () => {
      sliderFunctionality(block, { sheetCamelCase: 'test', ratings: RATINGS_CONFIG });
      input.value = '3';
      pressArrow('ArrowRight', 1);
      await wait();
      expect(input.value).to.equal('4');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(4));
      pressArrow('ArrowUp', 1);
      await wait();
      expect(input.value).to.equal('5');
      pressArrow('ArrowUp', 1);
      await wait();
      expect(input.value).to.equal('5');
      pressArrow('ArrowLeft', -1);
      pressArrow('ArrowDown', -1);
      await wait();
      expect(input.value).to.equal('3');
      expect(input.getAttribute('aria-valuetext')).to.equal(expected(3));
      input.value = '1';
      pressArrow('ArrowDown', -1);
      await wait();
      expect(input.value).to.equal('1');
    });
  });

  describe('RATINGS_CONFIG', () => {
    it('should be defined', () => {
      expect(RATINGS_CONFIG).to.be.an('array');
    });

    it('should have config items', () => {
      expect(RATINGS_CONFIG.length).to.be.greaterThan(0);
    });
  });
});
