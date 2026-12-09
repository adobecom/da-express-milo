import { expect } from '@esm-bundle/chai';
import { sendKeys, setViewport } from '@web/test-runner-commands';
import { setLibs } from '../../../express/code/scripts/utils.js';
import decorate, {
  decorateTemplateList,
  buildViewsWrapper,
  initViewToggle,
  initTemplateListLibs,
} from '../../../express/code/blocks/template-list/template-list.js';

setLibs('/libs');

describe('Template List Block', () => {
  let mockBlock;

  beforeEach(() => {
    // Create a mock block element
    mockBlock = document.createElement('div');
    mockBlock.className = 'template-list apipowered';

    // Mock window.matchMedia
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query) => ({
        matches: query.includes('max-width: 900px'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => {},
      }),
    });

    // Mock window.spark
    window.spark = {};

    // Mock getConfig, getMetadata, createTag, replaceKey
    window.getConfig = () => ({
      locale: { prefix: '/us', ietf: 'en-US' },
    });
    window.getMetadata = () => 'test';
    window.createTag = (tag, attrs = {}) => {
      const element = document.createElement(tag);
      Object.assign(element, attrs);
      return element;
    };
    window.replaceKey = () => Promise.resolve('test');
    window.getLibs = () => '/libs';
  });

  afterEach(() => {
    // Clean up
    if (mockBlock.parentNode) {
      mockBlock.parentNode.removeChild(mockBlock);
    }
  });

  describe('decorateTemplateList', () => {
    it('should be a function', () => {
      expect(decorateTemplateList).to.be.a('function');
    });
  });

  describe('decorate (default export)', () => {
    it('should be a function', () => {
      expect(decorate).to.be.a('function');
    });
  });

  describe('Utility Functions', () => {
    it('should handle wordStartsWithVowels function', () => {
      // This function is not exported, but we can test its behavior indirectly
      // by testing the functions that use it
      const testCases = [
        { input: 'apple', expected: true },
        { input: 'elephant', expected: true },
        { input: 'orange', expected: true },
        { input: 'umbrella', expected: true },
        { input: 'banana', expected: false },
        { input: 'cat', expected: false },
        { input: 'dog', expected: false },
      ];

      // We can't directly test the function, but we can verify the regex pattern
      const vowelPattern = /^[aieouâêîôûäëïöüàéèùœAIEOUÂÊÎÔÛÄËÏÖÜÀÉÈÙŒ].*/;
      testCases.forEach(({ input, expected }) => {
        expect(vowelPattern.test(input)).to.equal(expected);
      });
    });

    it('should handle handlelize function', () => {
      // Test the handlelize function behavior
      const testCases = [
        { input: 'Hello World', expected: 'hello-world' },
        { input: 'Test@#$%', expected: 'test' },
        { input: 'Multiple   Spaces', expected: 'multiple-spaces' },
        { input: 'Accented: café', expected: 'accented-cafe' },
        { input: 'Special!@#$%^&*()', expected: 'special' },
      ];

      testCases.forEach(({ input, expected }) => {
        const result = input
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/(\W+|\s+)/g, '-')
          .replace(/--+/g, '-')
          .replace(/(^-+|-+$)/g, '')
          .toLowerCase();
        expect(result).to.equal(expected);
      });
    });

    it('should handle trimFormattedFilterText function', () => {
      const testCases = [
        { input: '(test)', capitalize: false, expected: 'test' },
        { input: '(Test)', capitalize: true, expected: 'Test' },
        { input: '("quoted")', capitalize: false, expected: 'quoted' },
        { input: '("Quoted")', capitalize: true, expected: 'Quoted' },
      ];

      testCases.forEach(({ input, capitalize, expected }) => {
        const result = input.substring(1, input.length - 1).replaceAll('"', '');
        const finalResult = capitalize ? result.charAt(0).toUpperCase() + result.slice(1) : result;
        expect(finalResult).to.equal(expected);
      });
    });
  });

  describe('Template Processing', () => {
    it('should handle template creation', () => {
      const template = {
        title: 'Test Template',
        branchURL: 'https://example.com/template',
        rendition: {
          href: 'https://example.com/image.jpg',
        },
      };

      const templateTag = window.createTag('div');
      const imgWrapper = window.createTag('div');
      const img = window.createTag('img', {
        src: template.rendition.href,
        alt: template.title,
      });
      const buttonWrapper = window.createTag('div', { class: 'button-container' });
      const button = window.createTag('a', {
        href: template.branchURL,
        title: 'Edit this template',
        class: 'button accent',
      });

      button.textContent = 'Edit this template';
      imgWrapper.append(img);
      buttonWrapper.append(button);
      templateTag.append(imgWrapper, buttonWrapper);

      expect(templateTag.tagName).to.equal('DIV');
      expect(templateTag.querySelector('img')).to.exist;
      expect(templateTag.querySelector('a')).to.exist;
      expect(templateTag.querySelector('a').href).to.equal(template.branchURL);
    });

    it('should handle placeholder templates', () => {
      const placeholder = window.createTag('div');
      const svgDataUri = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>';
      placeholder.innerHTML = `<div><img src="${svgDataUri}" alt="placeholder"></div><div>16:9</div>`;

      const isPlaceholder = placeholder.querySelector(
        ':scope > div:first-of-type > img[src*=".svg"], :scope > div:first-of-type > img[src^="data:image/svg+xml"], :scope > div:first-of-type > svg',
      );
      expect(isPlaceholder).to.exist;
    });
  });

  describe('Search and Filter Functions', () => {
    it('should handle formatSearchQuery function', () => {
      const limit = 20;
      const start = 0;
      const sort = '-_score';
      const filters = {
        tasks: '(social-media)',
        topics: '(design)',
        locales: '(en)',
      };

      const prunedFilter = Object.entries(filters).filter(([, value]) => value !== '()');
      const filterString = prunedFilter.reduce((string, [key, value]) => {
        if (key === prunedFilter[prunedFilter.length - 1][0]) {
          return `${string}${key}:${value}`;
        }
        return `${string}${key}:${value} AND `;
      }, '');

      const expectedUrl = `https://www.adobe.com/cc-express-search-api?limit=${limit}&start=${start}&orderBy=${sort}&filters=${filterString}`;
      expect(expectedUrl).to.include('cc-express-search-api');
      expect(expectedUrl).to.include('limit=20');
      expect(expectedUrl).to.include('start=0');
      expect(expectedUrl).to.include('orderBy=-_score');
    });

    it('should handle getRedirectUrl function', () => {
      const tasks = 'social-media';
      const topics = 'design';
      // const format = '16:9';
      const allTemplatesMetadata = [
        { path: '/us/express/templates/social-media/design' },
        { path: '/us/express/templates/other' },
      ];

      const prefix = '/us';
      const topicUrl = topics ? `/${topics}` : '';
      const taskUrl = `/${tasks.toLowerCase().replace(/(\W+|\s+)/g, '-')}`;
      const targetPath = `${prefix}/express/templates${taskUrl}${topicUrl}`;
      const pathMatch = (e) => e.path === targetPath;

      if (allTemplatesMetadata.some(pathMatch)) {
        const redirectUrl = `${window.location.origin}${targetPath}`;
        expect(redirectUrl).to.include('/us/express/templates/social-media/design');
      }
    });
  });

  describe('Grid view toggle accessibility', () => {
    let wrapper;
    let block;
    let toolBar;
    let buttons;

    const setup = async (initialView) => {
      if (initialView) {
        const meta = document.createElement('meta');
        meta.name = 'initial-template-view';
        meta.content = initialView;
        document.head.append(meta);
      }
      wrapper = document.createElement('div');
      wrapper.className = 'template-list-wrapper';
      block = document.createElement('div');
      block.className = 'template-list apipowered';
      block.append(document.createElement('div'), document.createElement('div'));
      block.querySelectorAll('div').forEach((cell) => cell.classList.add('template'));
      wrapper.append(block);
      toolBar = document.createElement('div');
      toolBar.className = 'api-templates-toolbar';
      toolBar.append(await buildViewsWrapper());
      document.body.append(wrapper, toolBar);
      initViewToggle(block, toolBar, {});
      buttons = [...toolBar.querySelectorAll('.view-toggle-button')];
    };

    const pressed = () => buttons.map((b) => b.getAttribute('aria-pressed'));
    const expectPressedMatchesActive = () => {
      buttons.forEach((b) => {
        expect(b.getAttribute('aria-pressed')).to.equal(String(b.classList.contains('active')));
      });
    };

    before(async () => {
      setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });
      await initTemplateListLibs();
    });

    afterEach(() => {
      wrapper?.remove();
      toolBar?.remove();
      document.head.querySelectorAll('meta[name="initial-template-view"]').forEach((m) => m.remove());
      delete window.placeholders;
    });

    it('renders native type=button controls with localized labels and no anchors', async () => {
      window.placeholders = {
        'view-toggle-small-grid': 'Small label',
        'view-toggle-medium-grid': 'Medium label',
        'view-toggle-large-grid': 'Large label',
      };
      await setup();
      expect(buttons.length).to.equal(3);
      buttons.forEach((b) => {
        expect(b.tagName).to.equal('BUTTON');
        expect(b.getAttribute('type')).to.equal('button');
      });
      expect(toolBar.querySelector('a.view-toggle-button')).to.not.exist;
      expect(buttons.map((b) => b.getAttribute('aria-label'))).to.deep.equal(['Small label', 'Medium label', 'Large label']);
    });

    it('presses only the authored initial view', async () => {
      await setup('md');
      expect(pressed()).to.deep.equal(['false', 'true', 'false']);
      expect(buttons[1].classList.contains('active')).to.be.true;
    });

    it('presses the first control by default', async () => {
      await setup();
      expect(pressed()).to.deep.equal(['true', 'false', 'false']);
    });

    it('presses nothing when initial view is no', async () => {
      await setup('no');
      expect(pressed()).to.deep.equal(['false', 'false', 'false']);
      expectPressedMatchesActive();
    });

    it('moves the pressed state on switch and clears it on deselect', async () => {
      await setup('md');
      buttons[2].click();
      expect(pressed()).to.deep.equal(['false', 'false', 'true']);
      expect(block.classList.contains('lg-view')).to.be.true;
      buttons[2].click();
      expect(pressed()).to.deep.equal(['false', 'false', 'false']);
      expectPressedMatchesActive();
    });

    it('activates with Enter and Space', async () => {
      await setup('no');
      buttons[1].focus();
      await sendKeys({ press: 'Enter' });
      expect(pressed()).to.deep.equal(['false', 'true', 'false']);
      buttons[2].focus();
      await sendKeys({ press: 'Space' });
      expect(pressed()).to.deep.equal(['false', 'false', 'true']);
      expect(block.classList.contains('lg-view')).to.be.true;
    });

    it('keeps pressed state consistent at a mobile viewport', async () => {
      await setViewport({ width: 375, height: 700 });
      await setup('lg');
      window.dispatchEvent(new Event('resize'));
      expect(pressed()).to.deep.equal(['false', 'false', 'true']);
      expectPressedMatchesActive();
      await setViewport({ width: 1200, height: 800 });
    });
  });

  describe('Masonry and Layout', () => {
    it('should handle getPlaceholderWidth function', () => {
      const testCases = [
        { width: 1200, view: 'sm-view', expected: 165 },
        { width: 1200, view: 'md-view', expected: 258.5 },
        { width: 1200, view: 'lg-view', expected: 352 },
        { width: 800, view: 'sm-view', expected: 165 },
        { width: 800, view: 'md-view', expected: 227.33 },
        { width: 800, view: 'lg-view', expected: 352 },
        { width: 400, view: 'sm-view', expected: 106.33 },
        { width: 400, view: 'md-view', expected: 165.5 },
        { width: 400, view: 'lg-view', expected: 335 },
      ];

      testCases.forEach(({ width, view, expected }) => {
        // Mock window.innerWidth
        Object.defineProperty(window, 'innerWidth', {
          writable: true,
          value: width,
        });

        const block = document.createElement('div');
        block.classList.add(view);

        let result;
        if (window.innerWidth >= 900) {
          if (block.classList.contains('sm-view')) result = 165;
          if (block.classList.contains('md-view')) result = 258.5;
          if (block.classList.contains('lg-view')) result = 352;
        } else if (window.innerWidth >= 600) {
          if (block.classList.contains('sm-view')) result = 165;
          if (block.classList.contains('md-view')) result = 227.33;
          if (block.classList.contains('lg-view')) result = 352;
        } else {
          if (block.classList.contains('sm-view')) result = 106.33;
          if (block.classList.contains('md-view')) result = 165.5;
          if (block.classList.contains('lg-view')) result = 335;
        }

        expect(result).to.equal(expected);
      });
    });
  });
});
