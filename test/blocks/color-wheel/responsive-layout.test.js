/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { executeServerCommand, sendKeys, setViewport } from '@web/test-runner-commands';
import { setLibs } from '../../../express/code/scripts/utils.js';
import { createActionMenuComponent } from '../../../express/code/scripts/color-shared/components/createActionMenuComponent.js';
import createImageExtractComponent from '../../../express/code/blocks/color-wheel/createImageExtractComponent.js';

setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });
const { configureResponsiveLayout } = await import('../../../express/code/blocks/color-wheel/color-wheel.js');

describe('color-wheel responsive layout', () => {
  let block;
  let desktopMenu;
  let mobileMenu;
  let dispose;
  let exitDesktop;
  let slots;
  let notifyBreakpointChange;
  let extract;
  const styles = [];

  async function resizeTo(width) {
    await setViewport({ width, height: 900 });
    notifyBreakpointChange?.();
  }

  before(async () => {
    await Promise.all([
      '/express/code/styles/styles.css',
      '/express/code/blocks/color-wheel/color-wheel.css',
      '/express/code/scripts/color-shared/action-menu.css',
      '/express/code/scripts/color-shared/shell/layouts/styles/color-tool-layout.css',
    ].map((href) => new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = reject;
      styles.push(link);
      document.head.append(link);
    })));
  });

  beforeEach(async () => {
    await resizeTo(1440);
    block = document.createElement('div');
    block.className = 'color-wheel';
    const root = document.createElement('div');
    root.className = 'ax-color-tool-layout';
    slots = {};
    ['sidebar', 'topbar', 'canvas', 'footer'].forEach((name) => {
      const slot = document.createElement('div');
      slot.className = `ax-shell-slot ax-shell-slot--${name}`;
      slots[name] = slot;
      root.append(slot);
    });
    const section = document.createElement('section');
    section.append(root);
    block.append(section);
    document.body.append(block);
    const options = {
      id: 'responsive-wheel-test',
      controls: [
        { id: 'undo', label: 'Undo' },
        { id: 'redo', label: 'Redo' },
        { id: 'generate-random', label: 'Generate random' },
      ],
    };
    desktopMenu = await createActionMenuComponent({
      ...options,
      controls: [...options.controls, { id: 'expand', label: 'Maximize', expandedLabel: 'Minimize' }],
      onExpand: (expanded) => {
        block.toggleAttribute('data-sidebar-collapsed', expanded);
      },
    });
    mobileMenu = await createActionMenuComponent({ ...options, type: 'controls-only' });
    slots.topbar.append(desktopMenu.element);
    slots.canvas.append(mobileMenu.element);
    exitDesktop = sinon.spy();
    const desktopQuery = {
      get matches() { return window.innerWidth >= 1200; },
      addEventListener(event, handler) { notifyBreakpointChange = handler; },
      removeEventListener() { notifyBreakpointChange = null; },
    };
    sinon.stub(window, 'matchMedia').callThrough()
      .withArgs('(min-width: 1200px)').returns(desktopQuery);
    dispose = configureResponsiveLayout(block, { slots, actionMenu: desktopMenu }, exitDesktop);
    desktopMenu.pushState(['#FF0000', '#00FF00']);
  });

  afterEach(async () => {
    extract?.destroy();
    extract = null;
    dispose?.();
    desktopMenu?.destroy();
    mobileMenu?.destroy();
    block?.remove();
    sinon.restore();
    await setViewport({ width: 800, height: 600 });
  });

  after(() => { styles.forEach((style) => style.remove()); });

  it('shows exactly one control set across mobile, tablet, and desktop breakpoints', async () => {
    const desktopControls = desktopMenu.element.querySelector('.action-menu-controls');
    const root = slots.topbar.parentNode;
    const initialSlots = [...root.children];
    expect(initialSlots[0]).to.equal(slots.topbar);

    for (const width of [375, 600, 887, 888, 1199, 1200, 1440, 1199, 1200]) {
      await resizeTo(width);
      const isDesktop = width >= 1200;
      expect(getComputedStyle(desktopControls).display === 'none').to.equal(!isDesktop);
      expect(getComputedStyle(mobileMenu.element).display === 'none').to.equal(isDesktop);
      expect(desktopControls.querySelector('.undo-btn').getBoundingClientRect().width > 0).to.equal(isDesktop);
      expect(mobileMenu.element.querySelector('.undo-btn').getBoundingClientRect().width > 0).to.equal(!isDesktop);
      const visibleMenu = isDesktop ? desktopMenu : mobileMenu;
      const undoIcon = visibleMenu.element.querySelector('.undo-btn svg');
      expect(undoIcon.querySelector('[id], mask, [mask], rect')).to.be.null;
      expect(undoIcon.firstElementChild.localName).to.equal('path');
      expect(undoIcon.getBBox().width).to.be.within(15, 19);
      expect([...root.children]).to.deep.equal(initialSlots);
      expect(desktopMenu.getCurrentPalette()).to.deep.equal(['#FF0000', '#00FF00']);
    }
  });

  it('preserves undo and redo history when switching between control sets', async () => {
    desktopMenu.pushState(['#0000FF', '#FFFFFF']);
    await resizeTo(500);
    mobileMenu.element.querySelector('.undo-btn').click();
    expect(desktopMenu.getCurrentPalette()).to.deep.equal(['#FF0000', '#00FF00']);
    expect(mobileMenu.element.querySelector('.redo-btn').getAttribute('aria-disabled')).to.equal('false');
    await resizeTo(1440);
    desktopMenu.element.querySelector('.redo-btn').click();
    expect(mobileMenu.getCurrentPalette()).to.deep.equal(['#0000FF', '#FFFFFF']);
    expect(desktopMenu.element.querySelector('.redo-btn').getAttribute('aria-disabled')).to.equal('true');
  });

  it('restores the sidebar and expand label when leaving desktop', async () => {
    const expand = desktopMenu.element.querySelector('.expand-btn');
    expand.click();
    expect(block.hasAttribute('data-sidebar-collapsed')).to.equal(true);
    await resizeTo(1199);
    expect(block.hasAttribute('data-sidebar-collapsed')).to.equal(false);
    expect(expand.getAttribute('aria-label')).to.equal('Maximize');
    expect(desktopMenu.element.classList.contains('expanded')).to.equal(false);
    expect(exitDesktop.calledOnce).to.equal(true);
    await resizeTo(1440);
    expect(expand.getAttribute('aria-label')).to.equal('Maximize');
  });

  it('removes its breakpoint listener on disposal', async () => {
    dispose();
    await resizeTo(500);
    expect(exitDesktop.called).to.equal(false);
  });

  it('visibly tracks keyboard-active moods without committing until Enter', async () => {
    await executeServerCommand('bring-to-front');
    const controller = {
      metadata: { mood: 'colorful' },
      getState: () => ({ swatches: [{ hex: '#808080' }], baseColorIndex: 0 }),
      subscribe: () => () => {},
      replaceSwatchesFromHexes() {},
      setMetadata: sinon.spy(),
    };
    extract = createImageExtractComponent({ controller });
    extract.element.classList.add('has-image');
    slots.canvas.append(extract.element);
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (extract.element.querySelector('.color-extract-mood-trigger')) break;
      await new Promise((resolve) => { setTimeout(resolve, 10); });
    }
    const trigger = extract.element.querySelector('.color-extract-mood-trigger');
    expect(trigger.getBoundingClientRect().width).to.be.greaterThan(0);
    trigger.focus();
    await sendKeys({ press: 'ArrowDown' });
    await sendKeys({ press: 'ArrowDown' });
    const active = extract.element.querySelector('.color-dropdown-option.is-active');
    const selected = extract.element.querySelector('[aria-selected="true"]');
    expect(document.activeElement).to.equal(trigger);
    expect(trigger.getAttribute('aria-activedescendant')).to.equal(active.id);
    expect(active.dataset.value).to.equal('bright');
    expect(selected.dataset.value).to.equal('colorful');
    expect(getComputedStyle(active).outlineStyle).to.equal('solid');
    expect(getComputedStyle(active).outlineWidth).to.equal('2px');
    expect(getComputedStyle(active).outlineColor).not.to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(selected).outlineStyle).to.equal('none');
    expect(controller.setMetadata.called).to.equal(false);
    await sendKeys({ press: 'Escape' });
    expect(selected.getAttribute('aria-selected')).to.equal('true');
    expect(controller.setMetadata.called).to.equal(false);
    await sendKeys({ press: 'ArrowDown' });
    await sendKeys({ press: 'ArrowDown' });
    await sendKeys({ press: 'Enter' });
    expect(controller.setMetadata.calledOnceWith({ mood: 'bright' })).to.equal(true);
    expect(active.getAttribute('aria-selected')).to.equal('true');
    expect(trigger.getAttribute('aria-expanded')).to.equal('false');
  });
});
