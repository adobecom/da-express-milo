import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';

const { loadAreaSafely } = await import('../../express/code/scripts/scripts.js');

describe('loadAreaSafely', () => {
  let originalLana;

  beforeEach(() => {
    originalLana = window.lana;
    window.lana = { log: sinon.stub() };
  });

  afterEach(() => {
    window.lana = originalLana;
  });

  it('resolves and logs to lana when loadArea rejects', async () => {
    const loadArea = sinon.stub().rejects(new Error('Failed to fetch dynamically imported module: delayed.js'));

    await loadAreaSafely(loadArea);

    expect(loadArea.calledOnce).to.be.true;
    expect(window.lana.log.calledOnce).to.be.true;
    const [message, options] = window.lana.log.firstCall.args;
    expect(message).to.equal('loadArea failed: Failed to fetch dynamically imported module: delayed.js');
    expect(options).to.deep.equal({ tags: 'scripts, loadArea', severity: 'error' });
  });

  it('does not log when loadArea resolves', async () => {
    const loadArea = sinon.stub().resolves();

    await loadAreaSafely(loadArea);

    expect(loadArea.calledOnce).to.be.true;
    expect(window.lana.log.called).to.be.false;
  });
});
