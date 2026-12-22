import { expect } from '@esm-bundle/chai';

const { constructProps } = await import('../../../express/code/blocks/template-x/template-x.js');

function buildBlock(rows) {
  const block = document.createElement('div');
  rows.forEach(([key, value]) => {
    const row = document.createElement('div');
    const keyCol = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = key;
    keyCol.append(strong);
    const valueCol = document.createElement('div');
    valueCol.textContent = value;
    row.append(keyCol, valueCol);
    block.append(row);
  });
  return block;
}

describe('template-x constructProps', () => {
  it('normalizes authored premium/animated values to lowercase to match toolbar options', () => {
    const props = constructProps(buildBlock([['Premium', 'FALSE'], ['Animated', 'TRUE']]));
    expect(props.filters.premium).to.equal('false');
    expect(props.filters.animated).to.equal('true');
  });

  it('omits premium/animated filters when authored as ALL in any case', () => {
    const props = constructProps(buildBlock([['Premium', 'ALL'], ['Animated', 'All']]));
    expect(props.filters).to.not.have.property('premium');
    expect(props.filters).to.not.have.property('animated');
  });
});
