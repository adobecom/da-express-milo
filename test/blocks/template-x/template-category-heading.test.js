import { expect } from '@esm-bundle/chai';
import { a11ySnapshot, executeServerCommand, findAccessibilityNode } from '@web/test-runner-commands';
import createCategoryListHeading from '../../../express/code/scripts/utils/template-category.js';

describe('Template category headings', () => {
  const stylesheets = [];

  before(async () => {
    await Promise.all([
      '/express/code/styles/styles.css',
      '/express/code/blocks/template-x/template-x.css',
      '/express/code/blocks/template-list/template-list.css',
    ].map((href) => new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = reject;
      stylesheets.push(link);
      document.head.append(link);
    })));
  });

  afterEach(() => document.body.replaceChildren());
  after(() => stylesheets.forEach((link) => link.remove()));

  ['template-x', 'template-list'].forEach((blockName) => {
    it(`exposes the localized ${blockName} heading without announcing its decorative icon`, async () => {
      const block = document.createElement('div');
      block.className = `${blockName} ${blockName}-wrapper`;
      const categories = document.createElement('div');
      categories.className = 'category-list-wrapper';
      const heading = createCategoryListHeading('Choisir une categorie');
      categories.append(heading);
      block.append(categories);
      document.body.append(block);

      const tree = await a11ySnapshot();
      const accessibleHeading = findAccessibilityNode(tree, (node) => node.role === 'heading'
        && node.name === 'Choisir une categorie');
      expect(accessibleHeading).to.exist;
      expect(accessibleHeading.level).to.equal(3);
      expect(heading.querySelector('.icon').getAttribute('aria-hidden')).to.equal('true');
      const style = getComputedStyle(heading);
      expect(style.marginTop).to.equal('0px');
      expect(style.marginBottom).to.equal('4px');
      expect(style.fontSize).to.equal('14px');
      expect(style.fontFamily).to.equal(getComputedStyle(categories).fontFamily);
    });
  });

  it('does not create an empty heading when the authored heading is hidden', async () => {
    document.body.append(createCategoryListHeading());
    const tree = await a11ySnapshot();
    expect(findAccessibilityNode(tree, (node) => node.role === 'heading')).to.not.exist;
  });

  ['horizontal', 'sixcols', 'fullwidth'].forEach((variant) => {
    it(`keeps a focused ${variant} template CTA visible after removing the CSS override`, async () => {
      await executeServerCommand('bring-to-front');
      const block = document.createElement('div');
      block.className = `template-x ${variant}`;
      const template = document.createElement('div');
      template.className = 'template';
      template.style.cssText = 'position: relative; width: 200px; height: 200px';
      const controls = document.createElement('div');
      controls.className = 'button-container';
      controls.style.transition = 'none';
      const link = document.createElement('a');
      link.href = '#edit';
      link.textContent = 'Edit template';
      controls.append(link);
      template.append(controls);
      block.append(template);
      document.body.append(block);
      expect(getComputedStyle(controls).opacity).to.equal('0');
      link.focus();
      expect(document.activeElement).to.equal(link);
      expect(getComputedStyle(controls).opacity).to.equal('1');
    });
  });
});
