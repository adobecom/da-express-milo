/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { executeServerCommand, sendKeys, sendMouse, setViewport } from '@web/test-runner-commands';
import { createExpressTooltip } from '../../../../../express/code/scripts/color-shared/spectrum/components/express-tooltip.js';

async function waitFor(condition, diagnostics = () => '') {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (condition()) return;
    await new Promise((resolve) => { setTimeout(resolve, 10); });
  }
  throw new Error(`Timed out waiting for tooltip ${diagnostics()}`);
}

describe('Express tooltip anchoring', () => {
  let target;
  let tip;
  let dialog;
  let viewport;

  beforeEach(async () => {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    await setViewport({ width: 1200, height: 900 });
    await executeServerCommand('bring-to-front');
    target = document.createElement('button');
    target.type = 'button';
    target.textContent = 'Tooltip target';
    Object.assign(target.style, {
      position: 'absolute', left: '420px', top: '360px', width: '120px', height: '32px',
    });
    document.body.append(target);
  });

  afterEach(async () => {
    tip?.destroy();
    if (dialog?.open) dialog.close();
    dialog?.remove();
    target.remove();
    sinon.restore();
    await setViewport(viewport);
  });

  async function create(options = {}) {
    tip = await createExpressTooltip({
      targetEl: target, content: 'Tooltip help', delay: 0, ...options,
    });
    return tip.element.querySelector('sp-tooltip');
  }

  async function expectAnchored(tooltip, placement = 'top') {
    const overlay = tooltip.shadowRoot.querySelector('sp-overlay');
    const content = tooltip.shadowRoot.querySelector('sp-tooltip-openable');
    await waitFor(() => {
      const anchor = target.getBoundingClientRect();
      const box = content.getBoundingClientRect();
      const gap = placement === 'top' ? anchor.top - box.bottom : box.top - anchor.bottom;
      return tooltip.hasAttribute('open') && box.width > 0
        && Math.abs(box.left + box.width / 2 - anchor.left - anchor.width / 2) <= 2
        && Math.abs(gap - 8) <= 2;
    }, () => JSON.stringify({
      anchor: target.getBoundingClientRect(),
      content: content.getBoundingClientRect(),
      open: tooltip.open,
      overlayOpen: overlay.open,
      placement: overlay.placement,
      state: overlay.getAttribute('state'),
    }));
    expect(overlay.triggerElement).to.equal(target);
    expect(overlay.triggerInteraction).to.equal(undefined);
    const anchor = target.getBoundingClientRect();
    const box = content.getBoundingClientRect();
    expect(box.left + box.width / 2).to.be.closeTo(anchor.left + anchor.width / 2, 2);
    if (placement === 'top') expect(box.bottom).to.be.closeTo(anchor.top - 8, 2);
    else expect(box.top).to.be.closeTo(anchor.bottom + 8, 2);
  }

  it('reads an optional description prefix before the tooltip text and releases it', async () => {
    const tooltip = await create({ descriptionPrefix: 'Tooltip' });
    const ids = target.getAttribute('aria-describedby').split(' ');
    expect(ids).to.have.length(2);
    expect(document.getElementById(ids[0]).textContent).to.equal('Tooltip');
    expect(ids[1]).to.equal(tooltip.id);
    tip.destroy();
    tip = null;
    expect(target.hasAttribute('aria-describedby')).to.equal(false);
  });

  it('supports keyboard focus and Escape without Spectrum reopening the tooltip', async () => {
    const tooltip = await create();
    await sendKeys({ press: 'Tab' });
    target.focus();
    await expectAnchored(tooltip);
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(tooltip.hasAttribute('open')).to.equal(false);
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(tooltip.hasAttribute('open')).to.equal(false);
    expect(document.activeElement).to.equal(target);
    expect(target.getAttribute('aria-describedby')).to.equal(tooltip.id);
  });

  it('anchors touch tooltips while preserving guarded dismissal and cleanup', async () => {
    const matchMedia = window.matchMedia.bind(window);
    sinon.stub(window, 'matchMedia').callsFake((query) => {
      const result = matchMedia(query);
      if (query === '(hover: none)') {
        return { matches: true, media: query };
      }
      return result;
    });
    const tooltip = await create();
    target.click();
    await expectAnchored(tooltip);
    tooltip.removeAttribute('open');
    await waitFor(() => tooltip.hasAttribute('open'));
    tip.hide();
    expect(tooltip.hasAttribute('open')).to.equal(false);
    tip.destroy();
    expect(target.hasAttribute('aria-describedby')).to.equal(false);
    expect(tip.element.isConnected).to.equal(false);
  });

  it('opens non-button help on keyboard focus on touch devices without breaking tap toggling', async function touchKeyboardToggle() {
    // Several real mouse/keyboard round-trips plus three anchor waits; the
    // default 2000ms is too tight on CI runners.
    this.timeout(10000);
    const matchMedia = window.matchMedia.bind(window);
    sinon.stub(window, 'matchMedia').callsFake((query) => (
      query === '(hover: none)' ? { matches: true, media: query } : matchMedia(query)
    ));
    const help = document.createElement('span');
    help.tabIndex = 0;
    help.textContent = target.textContent;
    help.style.cssText = target.style.cssText;
    target.replaceWith(help);
    target = help;
    const tooltip = await create();
    const bounds = target.getBoundingClientRect();
    const click = () => sendMouse({
      type: 'click', position: [Math.round(bounds.x + 10), Math.round(bounds.y + 10)],
    });
    await click();
    await expectAnchored(tooltip);
    await click();
    expect(tooltip.hasAttribute('open')).to.equal(false);
    target.blur();
    await sendKeys({ press: 'Tab' });
    target.focus();
    await expectAnchored(tooltip);
    await sendKeys({ press: 'Enter' });
    expect(tooltip.hasAttribute('open')).to.equal(true);
    await sendKeys({ press: 'Escape' });
    expect(tooltip.hasAttribute('open')).to.equal(false);
    target.blur();
    target.focus();
    await expectAnchored(tooltip);
    target.blur();
    expect(tooltip.hasAttribute('open')).to.equal(false);
  });
});
