import { expect } from '@esm-bundle/chai';
import { setLibs, getIconElementDeprecated } from '../../../express/code/scripts/utils.js';
import { labelLoadMoreButton as labelTemplateX } from '../../../express/code/blocks/template-x/template-x.js';
import { labelLoadMoreButton as labelTemplateList } from '../../../express/code/blocks/template-list/template-list.js';

setLibs('/libs');

const blocks = [
  ['template-x', labelTemplateX],
  ['template-list', labelTemplateList],
];

function buildButton() {
  const button = document.createElement('button');
  button.className = 'load-more-button';
  button.append(getIconElementDeprecated('plus-icon'));
  return button;
}

describe('Load more button accessible name', () => {
  blocks.forEach(([name, label]) => {
    describe(name, () => {
      it('matches the visible localized label, including the placeholder-provided fallback', () => {
        ['Load More', 'Charger davantage de modeles', 'Weitere Vorlagen laden', 'load more'].forEach((text) => {
          const button = buildButton();
          label(button, text);
          expect(button.getAttribute('aria-label')).to.equal(text);
        });
      });

      it('makes the plus icon decorative and keeps the class', () => {
        const button = buildButton();
        label(button, 'Load More');
        const icon = button.querySelector('.icon');
        expect(icon.getAttribute('aria-hidden')).to.equal('true');
        if (icon.tagName === 'IMG') expect(icon.getAttribute('alt')).to.equal('');
        expect(button.className).to.equal('load-more-button');
      });
    });
  });
});
