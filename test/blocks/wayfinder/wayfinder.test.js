import { expect } from '@esm-bundle/chai';
import decorate from '../../../express/code/blocks/wayfinder/wayfinder.js';

function createWayfinderBlock() {
  const block = document.createElement('div');
  block.className = 'wayfinder';
  block.innerHTML = `
    <div><div><p>Creating Content for your business?</p></div></div>
    <div><div>
      <a href="/small-business">Small Business</a>
      <strong><a href="/teams">Teams and Enterprise</a></strong>
      <em><strong><a href="/other">Other</a></strong></em>
    </div></div>
  `;
  return block;
}

describe('Wayfinder', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('decorates CTAs with block-scoped wayfinder-cta class instead of global button class', () => {
    const block = createWayfinderBlock();
    document.body.append(block);

    decorate(block);

    const ctas = block.querySelectorAll('.cta-row a');
    expect(ctas.length).to.equal(3);
    ctas.forEach((cta) => {
      expect(cta.classList.contains('wayfinder-cta')).to.equal(true);
      expect(cta.classList.contains('button')).to.equal(false);
      expect(cta.getAttribute('role')).to.equal('button');
    });
  });
});
