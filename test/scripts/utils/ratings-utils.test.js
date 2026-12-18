import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { setLibs } from '../../../express/code/scripts/utils.js';
import { waitFor } from '../../helpers/waitfor.js';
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

  describe('slider path does not auto-submit and submits explicitly', () => {
    let clock;

    before(() => {
      setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });
    });

    after(() => {
      setLibs('/libs');
    });

    afterEach(() => {
      if (clock) clock.restore();
      clock = null;
      localStorage.removeItem('ccxActionRatingsFeedbacktestSheet');
      document.body.replaceChildren();
    });

    const setup = async () => {
      const { container } = await createRatingSlider('', 'h3');
      const form = document.createElement('form');
      const onSubmit = sinon.spy((e) => e.preventDefault());
      form.addEventListener('submit', onSubmit);
      form.append(container);
      document.body.append(form);
      sliderFunctionality(container, { sheetCamelCase: 'testSheet', ratings: RATINGS_CONFIG });
      return { container, onSubmit };
    };

    it('keeps feedback visible at 5 stars and submits only on click', async () => {
      const { container, onSubmit } = await setup();
      const input = container.querySelector('input[type=range]');
      const commentBox = container.querySelector('.slider-comment');
      clock = sinon.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });

      input.value = '5';
      input.dispatchEvent(new Event('change'));
      await clock.tickAsync(20000);
      clock.restore();
      clock = null;

      expect(onSubmit.called).to.be.false;
      expect(window.ratingSubmitCountdown).to.not.be.ok;
      expect(container.querySelector('.timer')).to.be.null;
      expect(commentBox.classList.contains('comment--appear')).to.be.true;
      expect(commentBox.classList.contains('submit--appear')).to.be.true;

      container.querySelector('input[type=submit]').click();
      expect(onSubmit.calledOnce).to.be.true;
    });

    it('requires feedback and shows submit at 2 stars', async () => {
      const { container } = await setup();
      const input = container.querySelector('input[type=range]');
      input.value = '2';
      input.dispatchEvent(new Event('change'));

      // required is applied after the async placeholder lookups in updateSliderValue
      await waitFor(() => container.querySelector('textarea').hasAttribute('required'), 5000, 20)
        .catch(() => {});
      expect(container.querySelector('textarea').hasAttribute('required')).to.be.true;
      expect(container.querySelector('.slider-comment').classList.contains('submit--appear')).to.be.true;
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
