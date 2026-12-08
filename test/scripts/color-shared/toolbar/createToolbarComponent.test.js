/* eslint-disable max-len, no-promise-executor-return */
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { setLibs } from '../../../../express/code/scripts/utils.js';
import { serviceManager } from '../../../../express/code/libs/services/core/ServiceManager.js';
import {
  createToolbar, refreshLibraryButtonsStacking,
} from '../../../../express/code/scripts/color-shared/toolbar/createToolbarComponent.js';
import { consumeSusiColorRedirect } from '../../../../express/code/scripts/color-shared/utils/susiRedirect.js';
import { MOCK_PALETTE, MOCK_GRADIENT } from './mocks/palette.js';
import { createMockGetLibraryContext } from './mocks/stubs.js';

setLibs('/test/mocks/libs', { hostname: 'prod.example.com', search: '' });

const noopDeps = { loadDeps: () => {} };

function defaultOptions(overrides = {}) {
  return {
    palette: MOCK_PALETTE,
    type: 'palette',
    variant: 'standalone',
    ctaText: 'Create with my color palette',
    mobileCTAText: 'Create',
    showEdit: true,
    showPaletteName: true,
    editPaletteName: false,
    onCTA: sinon.stub(),
    deps: noopDeps,
    ...overrides,
  };
}

describe('createToolbar', () => {
  before(() => {
    if (!('share' in navigator)) {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        writable: true,
        value: () => Promise.resolve(),
      });
    }
  });

  afterEach(() => {
    window.isTestEnv = false;
    delete window.adobeIMS;
    sinon.restore();
    document.body.innerHTML = '';
  });

  describe('API', () => {
    it('returns { element, on, emit, sticky, getState, updateSwatches, destroy }', () => {
      const toolbar = createToolbar(defaultOptions());
      expect(toolbar.element).to.exist;
      expect(toolbar.element.tagName.toLowerCase()).to.equal('sp-theme');
      expect(toolbar.on).to.be.a('function');
      expect(toolbar.emit).to.be.a('function');
      expect(typeof toolbar.sticky).to.equal('boolean');
      expect(toolbar.getState).to.be.a('function');
      expect(toolbar.updateSwatches).to.be.a('function');
      expect(toolbar.destroy).to.be.a('function');
    });

    it('sticky is false for standalone variant', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'standalone' }));
      expect(toolbar.sticky).to.be.false;
    });

    it('sticky is true for sticky variant', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'sticky' }));
      expect(toolbar.sticky).to.be.true;
    });
  });

  describe('DOM — palette type', () => {
    it('renders sp-theme > .ax-toolbar with role="toolbar"', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const theme = document.querySelector('sp-theme');
      expect(theme).to.exist;
      const tb = theme.querySelector('.ax-toolbar[role="toolbar"]');
      expect(tb).to.exist;
    });

    it('renders swatch strip with correct number of .ax-swatch children', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const swatches = toolbar.element.querySelectorAll('.ax-swatch-strip .ax-swatch');
      expect(swatches.length).to.equal(MOCK_PALETTE.colors.length);
    });

    it('each swatch has correct background-color and aria-label', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const swatches = toolbar.element.querySelectorAll('.ax-swatch-strip .ax-swatch');
      swatches.forEach((swatch, i) => {
        expect(swatch.style.backgroundColor).to.exist;
        expect(swatch.getAttribute('aria-label')).to.equal(`Color ${i + 1}: ${MOCK_PALETTE.colors[i]}`);
      });
    });

    it('renders action buttons: Share, Download, CC Library with correct labels', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const actions = toolbar.element.querySelector('.ax-toolbar-actions');
      expect(actions).to.exist;
      const buttons = actions.querySelectorAll('sp-action-button');
      expect(buttons.length).to.equal(3);

      const labels = [...buttons].map((btn) => btn.getAttribute('label'));
      expect(labels).to.include('Share this color palette');
      expect(labels).to.include('Download this color palette');
      expect(labels).to.include('Save this palette to your Library');
    });

    it('renders CTA button with correct text', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const cta = toolbar.element.querySelector('sp-button[variant="accent"]');
      expect(cta).to.exist;
      expect(cta.textContent).to.equal('Create with my color palette');
    });
  });

  describe('DOM — gradient type', () => {
    it('renders .ax-gradient-strip instead of discrete swatches', () => {
      const toolbar = createToolbar(defaultOptions({
        palette: MOCK_GRADIENT,
        type: 'gradient',
      }));
      document.body.appendChild(toolbar.element);

      const strip = toolbar.element.querySelector('.ax-gradient-strip');
      expect(strip).to.exist;
      const discreteSwatches = strip.querySelectorAll('.ax-swatch');
      expect(discreteSwatches.length).to.equal(0);
    });

    it('gradient strip has correct CSS linear-gradient background', () => {
      const toolbar = createToolbar(defaultOptions({
        palette: MOCK_GRADIENT,
        type: 'gradient',
      }));
      document.body.appendChild(toolbar.element);

      const strip = toolbar.element.querySelector('.ax-gradient-strip');
      const bg = strip.style.background.toLowerCase();
      expect(bg).to.include('linear-gradient');
      expect(bg).to.include(`${MOCK_GRADIENT.angle}deg`);
    });
  });

  describe('DOM — options', () => {
    it('showEdit: true renders Edit button', () => {
      const toolbar = createToolbar(defaultOptions({ showEdit: true }));
      document.body.appendChild(toolbar.element);

      const editBtn = toolbar.element.querySelector('sp-action-button[label="Edit this color palette"]');
      expect(editBtn).to.exist;
    });

    it('showEdit: false omits Edit button', () => {
      const toolbar = createToolbar(defaultOptions({ showEdit: false }));
      document.body.appendChild(toolbar.element);

      const editBtn = toolbar.element.querySelector('sp-action-button[label="Edit this color palette"]');
      expect(editBtn).to.not.exist;
    });

    it('showPaletteName: true renders .ax-palette-name with label and input', () => {
      const toolbar = createToolbar(defaultOptions({ showPaletteName: true }));
      document.body.appendChild(toolbar.element);

      const nameField = toolbar.element.querySelector('.ax-palette-name');
      expect(nameField).to.exist;
      expect(nameField.querySelector('label')).to.exist;
      const input = nameField.querySelector('input');
      expect(input).to.exist;
      expect(input.value).to.equal(MOCK_PALETTE.name);
    });

    it('showPaletteName: false omits palette name field', () => {
      const toolbar = createToolbar(defaultOptions({ showPaletteName: false }));
      document.body.appendChild(toolbar.element);

      const nameField = toolbar.element.querySelector('.ax-palette-name');
      expect(nameField).to.not.exist;
    });

    it('editPaletteName: false makes input readonly with tabindex="-1"', () => {
      const toolbar = createToolbar(defaultOptions({ editPaletteName: false }));
      document.body.appendChild(toolbar.element);

      const input = toolbar.element.querySelector('.ax-palette-name-input');
      expect(input.hasAttribute('readonly')).to.be.true;
      expect(input.getAttribute('tabindex')).to.equal('-1');
    });

    it('editPaletteName: true makes input editable (no readonly)', () => {
      const toolbar = createToolbar(defaultOptions({ editPaletteName: true }));
      document.body.appendChild(toolbar.element);

      const input = toolbar.element.querySelector('.ax-palette-name-input');
      expect(input.hasAttribute('readonly')).to.be.false;
    });

    it('creates a unique palette name input id for each toolbar instance', () => {
      const first = createToolbar(defaultOptions({ editPaletteName: true }));
      const second = createToolbar(defaultOptions({ editPaletteName: true }));
      document.body.appendChild(first.element);
      document.body.appendChild(second.element);

      const firstInput = first.element.querySelector('.ax-palette-name-input');
      const secondInput = second.element.querySelector('.ax-palette-name-input');

      expect(firstInput.id).to.not.equal(secondInput.id);
    });
  });

  describe('DOM — sticky variant', () => {
    it('adds .ax-toolbar-sticky class', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'sticky' }));
      document.body.appendChild(toolbar.element);

      const tb = toolbar.element.querySelector('.ax-toolbar');
      expect(tb.classList.contains('ax-toolbar-sticky')).to.be.true;
    });

    it('renders .ax-swatch-band element with aria-hidden="true"', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'sticky' }));
      document.body.appendChild(toolbar.element);

      const band = toolbar.element.querySelector('.ax-swatch-band');
      expect(band).to.exist;
      expect(band.getAttribute('aria-hidden')).to.equal('true');
    });
  });

  describe('event bus', () => {
    // TODO: Fix this MWPW-192264
    it.skip('on("edit", cb) fires when Edit button clicked', () => {
      const onEdit = sinon.stub();
      const toolbar = createToolbar(defaultOptions({ onEdit }));
      document.body.appendChild(toolbar.element);

      // Prevent the edit link from navigating the page away during tests
      toolbar.element.addEventListener('click', (e) => {
        if (e.target.closest('a')) e.preventDefault();
      });

      const cb = sinon.stub();
      toolbar.on('edit', cb);

      const editBtn = toolbar.element.querySelector('sp-action-button[label="Edit this color palette"]');
      editBtn.click();

      expect(cb.calledOnce).to.be.true;
      expect(cb.firstCall.args[0]).to.have.property('palette');
    });

    it('on("share", cb) fires when Share button clicked', async () => {
      sinon.stub(navigator, 'share').resolves();
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('share', cb);

      const shareBtn = toolbar.element.querySelector('sp-action-button[label="Share this color palette"]');
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(cb.calledOnce).to.be.true;
      expect(cb.firstCall.args[0]).to.have.property('palette');
    });

    it('share passes a URL with color-palette params to navigator.share', async () => {
      const shareStub = sinon.stub(navigator, 'share').resolves();
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const shareBtn = toolbar.element.querySelector('sp-action-button[label="Share this color palette"]');
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(shareStub.calledOnce).to.be.true;
      const shareArg = shareStub.firstCall.args[0];
      expect(shareArg).to.have.property('url');
      expect(shareArg.url).to.include('color-palette=');
      expect(shareArg).to.have.property('title', MOCK_PALETTE.name);
    });

    it('share falls back to clipboard when navigator.share is unavailable', async () => {
      sinon.stub(navigator, 'share').rejects(new TypeError('share not supported'));
      const clipboardStub = sinon.stub(navigator.clipboard, 'writeText').resolves();
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const shareBtn = toolbar.element.querySelector('sp-action-button[label="Share this color palette"]');
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(clipboardStub.calledOnce).to.be.true;
      expect(clipboardStub.firstCall.args[0]).to.include('color-palette=');
    });

    it('share does nothing when user cancels native share dialog (AbortError)', async () => {
      const abortErr = new DOMException('Share canceled', 'AbortError');
      sinon.stub(navigator, 'share').rejects(abortErr);
      const clipboardStub = sinon.stub(navigator.clipboard, 'writeText').resolves();
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const shareBtn = toolbar.element.querySelector('sp-action-button[label="Share this color palette"]');
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(clipboardStub.called).to.be.false;
    });

    it('share logs error when both share and clipboard fail', async () => {
      sinon.stub(navigator, 'share').rejects(new TypeError('share not supported'));
      sinon.stub(navigator.clipboard, 'writeText').rejects(new Error('clipboard denied'));
      const lanaStub = sinon.stub();
      window.lana = { log: lanaStub };
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const shareBtn = toolbar.element.querySelector('sp-action-button[label="Share this color palette"]');
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(lanaStub.calledOnce).to.be.true;
      expect(lanaStub.firstCall.args[0]).to.include('Share/clipboard failed');
      delete window.lana;
    });

    it('download menu exposes only ASE/JPEG for palettes', async () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const items = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .map((i) => i.getAttribute('value'));
      expect(items).to.deep.equal(['ase', 'jpeg']);
    });

    it('download menu exposes JPEG/PNG/SVG for gradients', async () => {
      const toolbar = createToolbar(defaultOptions({ type: 'gradient', palette: MOCK_GRADIENT }));
      document.body.appendChild(toolbar.element);

      const items = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .map((i) => i.getAttribute('value'));
      expect(items).to.deep.equal(['jpeg', 'png', 'svg']);
    });

    it('on("download", cb) fires with the selected format when a download item is clicked', async () => {
      const downloadJPEG = sinon.stub().resolves({ fileName: 'foo.jpeg' });
      sinon.stub(serviceManager, 'getProvider').resolves({ downloadJPEG });

      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('download', cb);

      const trigger = toolbar.element.querySelector('.ax-download-menu sp-action-button');
      trigger.click();
      const jpegItem = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .find((i) => i.getAttribute('value') === 'jpeg');
      jpegItem.click();
      await new Promise((r) => { setTimeout(r, 50); });

      expect(downloadJPEG.calledOnce).to.equal(true);
      expect(cb.calledOnce).to.equal(true);
      expect(cb.firstCall.args[0]).to.have.property('palette');
      expect(cb.firstCall.args[0].format).to.equal('jpeg');
    });

    it('on("download", cb) fires with the selected format for gradient type', async () => {
      const downloadPNG = sinon.stub().resolves({ fileName: 'foo.png' });
      sinon.stub(serviceManager, 'getProvider').resolves({ downloadPNG });

      const toolbar = createToolbar(defaultOptions({
        type: 'gradient',
        palette: MOCK_GRADIENT,
      }));
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('download', cb);

      const trigger = toolbar.element.querySelector('.ax-download-menu sp-action-button');
      trigger.click();
      const pngItem = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .find((i) => i.getAttribute('value') === 'png');
      pngItem.click();
      await new Promise((r) => { setTimeout(r, 50); });

      expect(downloadPNG.calledOnce).to.equal(true);
      expect(cb.calledOnce).to.equal(true);
      expect(cb.firstCall.args[0]).to.have.property('palette');
    });

    it('passes each stop\'s real offset to the download provider — not an evenly-spaced index (regression: SVG/PNG downloads used to ignore colorStops and always space stops evenly)', async () => {
      const downloadSVG = sinon.stub().resolves({ fileName: 'foo.svg' });
      sinon.stub(serviceManager, 'getProvider').resolves({ downloadSVG });

      const gradientWithRealStops = {
        ...MOCK_GRADIENT,
        colorStops: [
          { color: '#FF6B35', position: 0 },
          { color: '#F7C59F', position: 0.2 },
          { color: '#EFEFD0', position: 1 },
        ],
      };
      const toolbar = createToolbar(defaultOptions({
        type: 'gradient',
        palette: gradientWithRealStops,
      }));
      document.body.appendChild(toolbar.element);

      const trigger = toolbar.element.querySelector('.ax-download-menu sp-action-button');
      trigger.click();
      const svgItem = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .find((i) => i.getAttribute('value') === 'svg');
      svgItem.click();
      await new Promise((r) => { setTimeout(r, 50); });

      expect(downloadSVG.calledOnce).to.equal(true);
      expect(downloadSVG.firstCall.args[0].swatches[1].offset).to.equal(0.2);
    });

    it('passes each stop\'s real offset to the PNG download provider too — downloadAsPNG reads the same themeData.swatches as SVG', async () => {
      const downloadPNG = sinon.stub().resolves({ fileName: 'foo.png' });
      sinon.stub(serviceManager, 'getProvider').resolves({ downloadPNG });

      const gradientWithRealStops = {
        ...MOCK_GRADIENT,
        colorStops: [
          { color: '#FF6B35', position: 0 },
          { color: '#F7C59F', position: 0.2 },
          { color: '#EFEFD0', position: 1 },
        ],
      };
      const toolbar = createToolbar(defaultOptions({
        type: 'gradient',
        palette: gradientWithRealStops,
      }));
      document.body.appendChild(toolbar.element);

      const trigger = toolbar.element.querySelector('.ax-download-menu sp-action-button');
      trigger.click();
      const pngItem = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .find((i) => i.getAttribute('value') === 'png');
      pngItem.click();
      await new Promise((r) => { setTimeout(r, 50); });

      expect(downloadPNG.calledOnce).to.equal(true);
      expect(downloadPNG.firstCall.args[0].swatches[1].offset).to.equal(0.2);
    });

    it('shows an error toast and does not emit "download" when the provider rejects', async () => {
      const downloadJPEG = sinon.stub().rejects(new Error('network down'));
      sinon.stub(serviceManager, 'getProvider').resolves({ downloadJPEG });
      const lanaStub = sinon.stub();
      window.lana = { log: lanaStub };

      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('download', cb);

      const trigger = toolbar.element.querySelector('.ax-download-menu sp-action-button');
      trigger.click();
      const jpegItem = [...toolbar.element.querySelectorAll('.ax-download-menu sp-menu-item')]
        .find((i) => i.getAttribute('value') === 'jpeg');
      jpegItem.click();
      await new Promise((r) => { setTimeout(r, 50); });

      expect(cb.called).to.equal(false);
      expect(lanaStub.calledOnce).to.equal(true);
      delete window.lana;
    });

    // Resolves once the drawer panel is attached, which happens in the same tick
    // open() marks the drawer open, so closeDrawer() can then tear it down.
    async function waitForDrawerPanel(timeout = 2000) {
      const start = Date.now();
      while (!document.querySelector('.ax-drawer-panel')) {
        if (Date.now() - start > timeout) throw new Error('Drawer panel never attached');
        await new Promise((r) => setTimeout(r, 20));
      }
    }

    it('on("save", cb) fires when CC Library button clicked', async () => {
      window.adobeIMS = { isSignedInUser: () => false };
      const mockCtx = createMockGetLibraryContext([], null);
      const toolbar = createToolbar(defaultOptions({ getLibraryContext: mockCtx }));
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('save', cb);

      const saveBtn = toolbar.element.querySelector('sp-action-button[label="Save this palette to your Library"]');
      saveBtn.click();
      await new Promise((r) => setTimeout(r, 100));

      expect(cb.calledOnce).to.be.true;
      expect(cb.firstCall.args[0]).to.have.property('palette');

      await waitForDrawerPanel();
      toolbar.closeDrawer();
    });

    it('ignores repeat Save clicks while the first is still loading (opens one drawer)', async () => {
      window.adobeIMS = { isSignedInUser: () => false };
      let resolveCtx;
      const getLibraryContext = sinon.stub().returns(new Promise((r) => { resolveCtx = r; }));
      const toolbar = createToolbar(defaultOptions({ getLibraryContext }));
      document.body.appendChild(toolbar.element);

      const saveBtn = toolbar.element.querySelector('sp-action-button[label="Save this palette to your Library"]');
      saveBtn.click();
      saveBtn.click();
      resolveCtx({ libraries: [], provider: null });
      await waitForDrawerPanel();
      await new Promise((r) => setTimeout(r, 100));

      expect(getLibraryContext.calledOnce).to.be.true;
      expect(document.querySelectorAll('.ax-drawer-panel').length).to.equal(1);

      toolbar.closeDrawer();
    });

    it('on("cta", cb) fires when CTA button clicked', () => {
      const onCTA = sinon.stub();
      const toolbar = createToolbar(defaultOptions({ onCTA }));
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('cta', cb);

      const ctaBtn = toolbar.element.querySelector('sp-button[variant="accent"]');
      ctaBtn.click();

      expect(cb.calledOnce).to.be.true;
      expect(onCTA.calledOnce).to.be.true;
      expect(cb.firstCall.args[0]).to.have.property('palette');
    });
  });

  describe('updateSwatches', () => {
    it('replaces swatch strip with new colors', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      const newColors = ['#111111', '#222222', '#333333'];
      toolbar.updateSwatches(newColors);

      const swatches = toolbar.element.querySelectorAll('.ax-palette-summary .ax-swatch-strip .ax-swatch');
      expect(swatches.length).to.equal(3);
    });

    it('replaces swatch band with new colors (sticky variant)', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'sticky' }));
      document.body.appendChild(toolbar.element);

      const newColors = ['#111111', '#222222'];
      toolbar.updateSwatches(newColors);

      const bandSwatches = toolbar.element.querySelectorAll('.ax-swatch-band .ax-swatch');
      expect(bandSwatches.length).to.equal(2);
    });

    it('merges accessibilityData onto palette when provided', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);

      toolbar.updateSwatches(['#111111', '#222222'], {
        accessibilityData: { wcagLevel: 'AA' },
      });

      const state = toolbar.getState();
      expect(state.palette.accessibilityData).to.deep.equal({ wcagLevel: 'AA' });
    });

    it('does not add accessibilityData when paletteData is omitted', () => {
      const freshPalette = { name: 'Fresh', colors: ['#AA0000', '#00AA00'] };
      const toolbar = createToolbar(defaultOptions({ palette: freshPalette }));
      document.body.appendChild(toolbar.element);

      toolbar.updateSwatches(['#111111', '#222222']);

      const state = toolbar.getState();
      expect(state.palette.accessibilityData).to.be.undefined;
    });
  });

  describe('getState', () => {
    it('returns current palette including edited name', () => {
      const toolbar = createToolbar(defaultOptions({ editPaletteName: true }));
      document.body.appendChild(toolbar.element);

      const input = toolbar.element.querySelector('.ax-palette-name-input');
      input.value = 'Updated Name';

      const state = toolbar.getState();
      expect(state.palette.name).to.equal('Updated Name');
    });
  });

  describe('name updates', () => {
    it('updateName synchronizes the palette name input value', () => {
      const toolbar = createToolbar(defaultOptions({ showPaletteName: true }));
      document.body.appendChild(toolbar.element);

      toolbar.updateName('Synced Name');

      const input = toolbar.element.querySelector('.ax-palette-name-input');
      expect(input.value).to.equal('Synced Name');
      expect(toolbar.getState().palette.name).to.equal('Synced Name');
    });

    it('emits namechange when the palette name input changes', () => {
      const toolbar = createToolbar(defaultOptions({ editPaletteName: true }));
      document.body.appendChild(toolbar.element);

      const cb = sinon.stub();
      toolbar.on('namechange', cb);

      const input = toolbar.element.querySelector('.ax-palette-name-input');
      input.value = 'Renamed Palette';
      input.dispatchEvent(new Event('input'));

      expect(cb.calledOnce).to.be.true;
      expect(cb.firstCall.args[0].name).to.equal('Renamed Palette');
    });
  });

  describe('setVariant', () => {
    it('setVariant("sticky") adds ax-toolbar-sticky class and sets sticky to true', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'standalone' }));
      document.body.appendChild(toolbar.element);

      toolbar.setVariant('sticky');

      const tb = toolbar.element.querySelector('.ax-toolbar');
      expect(tb.classList.contains('ax-toolbar-sticky')).to.be.true;
      expect(toolbar.sticky).to.be.true;
    });

    it('setVariant("standalone") removes ax-toolbar-sticky class and sets sticky to false', () => {
      const toolbar = createToolbar(defaultOptions({ variant: 'sticky' }));
      document.body.appendChild(toolbar.element);

      toolbar.setVariant('standalone');

      const tb = toolbar.element.querySelector('.ax-toolbar');
      expect(tb.classList.contains('ax-toolbar-sticky')).to.be.false;
      expect(toolbar.sticky).to.be.false;
    });
  });

  describe('destroy', () => {
    it('removes theme element from DOM', () => {
      const toolbar = createToolbar(defaultOptions());
      document.body.appendChild(toolbar.element);
      expect(document.querySelector('sp-theme')).to.exist;

      toolbar.destroy();
      expect(toolbar.element.parentNode).to.be.null;
    });
  });

  describe('handleOpenInExpress URL selection', () => {
    let openStub;

    beforeEach(() => {
      openStub = sinon.stub(window, 'open');
      window.adobeIMS = {
        isSignedInUser: sinon.stub().returns(true),
      };
    });

    afterEach(() => {
      window.history.pushState({}, '', '/');
      delete window.adobeIMS;
    });

    async function clickCTA() {
      const toolbar = createToolbar(defaultOptions({ onCTA: undefined }));
      document.body.appendChild(toolbar.element);
      toolbar.element.querySelector('sp-button[variant="accent"]').click();
      await new Promise((r) => setTimeout(r, 100));
      return openStub.firstCall.args[0];
    }

    it('opens with noopener noreferrer', async () => {
      await clickCTA();
      expect(openStub.firstCall.args[1]).to.equal('_blank');
      expect(openStub.firstCall.args[2]).to.equal('noopener noreferrer');
    });

    it('uses the branch link URL by default', async () => {
      const url = await clickCTA();
      expect(url).to.include('adobesparkpost.app.link/color-palette');
    });

    it('uses stage URL when hzenv=stage', async () => {
      window.history.pushState({}, '', '?hzenv=stage');
      const url = await clickCTA();
      expect(url).to.include('stage.projectx.corp.adobe.com');
    });

    it('uses prenv base URL when hostname matches *.prenv.projectx.corp.adobe.com', async () => {
      window.history.pushState({}, '', '?hzenv=stage&base=https%3A%2F%2F273916.prenv.projectx.corp.adobe.com%2Fnew');
      const url = await clickCTA();
      expect(url).to.include('273916.prenv.projectx.corp.adobe.com');
    });

    it('falls back to stage URL when base hostname is not in the allowlist', async () => {
      window.history.pushState({}, '', '?hzenv=stage&base=https%3A%2F%2Fattacker.com%2F');
      const url = await clickCTA();
      expect(url).to.include('stage.projectx.corp.adobe.com');
      expect(url).not.to.include('attacker.com');
    });

    it('appends color palette params to the URL', async () => {
      const urlStr = await clickCTA();
      const url = new URL(urlStr);
      expect(url.searchParams.get('referrer')).to.equal('express-colors');
      expect(url.searchParams.get('entryPoint')).to.equal('color-explorer');
      expect(url.searchParams.get('feature-enable')).to.equal('colors-product-entry');
      expect(url.searchParams.get('category')).to.equal('yourStuff');
      expect(url.searchParams.has('colorPalette')).to.be.true;
    });
  });

  describe('handleOpenInExpress sign-in enforcement', () => {
    let openStub;

    beforeEach(() => {
      openStub = sinon.stub(window, 'open');
    });

    afterEach(() => {
      delete window.adobeIMS;
      consumeSusiColorRedirect();
    });

    async function clickCTA() {
      const toolbar = createToolbar(defaultOptions({ onCTA: undefined }));
      document.body.appendChild(toolbar.element);
      toolbar.element.querySelector('sp-button[variant="accent"]').click();
      await new Promise((r) => setTimeout(r, 100));
    }

    it('does not open Express when user is not signed in', async () => {
      window.adobeIMS = {
        isSignedInUser: sinon.stub().returns(false),
      };

      await clickCTA();

      expect(openStub.called).to.be.false;
    });

    it('stores the Express URL as the SUSI redirect when not signed in', async () => {
      window.adobeIMS = {
        isSignedInUser: sinon.stub().returns(false),
      };

      await clickCTA();

      const stored = consumeSusiColorRedirect();
      expect(stored).to.be.a('string');
      expect(stored).to.include('colorPalette=');
    });

    it('opens Express in a new tab when user is signed in', async () => {
      window.adobeIMS = {
        isSignedInUser: sinon.stub().returns(true),
      };

      await clickCTA();

      expect(openStub.calledOnce).to.be.true;
      expect(openStub.firstCall.args[1]).to.equal('_blank');
      expect(consumeSusiColorRedirect()).to.be.null;
    });
  });

  describe('responsive CTA text', () => {
    it('CTA text updates based on isMobileViewport() when matchMedia fires', () => {
      const origMatchMedia = window.matchMedia;
      let mobileMatches = false;
      let changeListeners = [];
      sinon.stub(window, 'matchMedia').callsFake((query) => {
        if (query === '(max-width: 599px)') {
          return {
            get matches() { return mobileMatches; },
            media: query,
            addEventListener(_evt, cb) { changeListeners.push(cb); },
            removeEventListener(_evt, cb) { changeListeners = changeListeners.filter((l) => l !== cb); },
            addListener() {},
            removeListener() {},
          };
        }
        return origMatchMedia.call(window, query);
      });

      const toolbar = createToolbar(defaultOptions({
        ctaText: 'Desktop CTA',
        mobileCTAText: 'Mobile CTA',
      }));
      document.body.appendChild(toolbar.element);

      const ctaBtn = toolbar.element.querySelector('sp-button[variant="accent"]');
      expect(ctaBtn.textContent).to.equal('Desktop CTA');

      mobileMatches = true;
      changeListeners.forEach((cb) => cb({ matches: true }));
      expect(ctaBtn.textContent).to.equal('Mobile CTA');
    });
  });
});

describe('refreshLibraryButtonsStacking', () => {
  let rectStub;
  let rafStub;

  beforeEach(() => {
    // getBoundingClientRect is stubbed on the prototype rather than the
    // instance: measureNaturalGridItemHeight measures a cloneNode(true) of
    // each button, and clones don't inherit instance-level sinon stubs.
    // Keying the fake off dataset (which cloneNode does copy) and each
    // call's own inline-size lets the same stub answer correctly for both
    // the live button and its temporary clone.
    rectStub = sinon.stub(Element.prototype, 'getBoundingClientRect').callsFake(function fakeRect() {
      const isMaxContent = this.style.inlineSize === 'max-content';
      const height = Number(isMaxContent ? this.dataset.natural : this.dataset.squeezed);
      return { height };
    });
    // Real requestAnimationFrame is throttled/paused in backgrounded tabs,
    // which this suite's tab can be when many test files run concurrently —
    // that hung measureNaturalGridItemHeight's await past mocha's timeout.
    // The decision logic under test doesn't depend on real frame timing, so
    // resolve on the next microtask instead.
    rafStub = sinon.stub(window, 'requestAnimationFrame').callsFake((cb) => {
      Promise.resolve().then(cb);
      return 0;
    });
  });

  afterEach(() => {
    rectStub.restore();
    rafStub.restore();
    sinon.restore();
    document.body.innerHTML = '';
  });

  function makeGroup() {
    const group = document.createElement('div');
    document.body.appendChild(group);
    return group;
  }

  // A button whose live rendered height is `squeezedHeight` under its current
  // (possibly wrap-constrained) width, but `naturalHeight` once
  // measureNaturalGridItemHeight's clone sets inline-size: max-content to
  // reveal the unwrapped single-line height. Appended to `group` since the
  // measurement reads el.parentElement to place its measurement clone.
  function makeButton(group, naturalHeight, squeezedHeight = naturalHeight) {
    const el = document.createElement('div');
    el.dataset.natural = String(naturalHeight);
    el.dataset.squeezed = String(squeezedHeight);
    group.appendChild(el);
    return el;
  }

  it('does not stack when both buttons render at their natural single-line height', async () => {
    const group = makeGroup();
    await refreshLibraryButtonsStacking(group, makeButton(group, 40), makeButton(group, 40));
    expect(group.classList.contains('ax-toolbar-lib-buttons--stacked')).to.be.false;
  });

  it('stacks when either button wraps (rendered height exceeds its natural single-line height)', async () => {
    const group = makeGroup();
    await refreshLibraryButtonsStacking(group, makeButton(group, 40), makeButton(group, 40, 80));
    expect(group.classList.contains('ax-toolbar-lib-buttons--stacked')).to.be.true;
  });

  it('un-stacks again once there is enough room (e.g. after a resize)', async () => {
    const group = makeGroup();
    const btnA = makeButton(group, 40);
    const btnB = makeButton(group, 40, 80);
    await refreshLibraryButtonsStacking(group, btnA, btnB);
    expect(group.classList.contains('ax-toolbar-lib-buttons--stacked')).to.be.true;

    btnB.dataset.squeezed = '40';
    await refreshLibraryButtonsStacking(group, btnA, btnB);
    expect(group.classList.contains('ax-toolbar-lib-buttons--stacked')).to.be.false;
  });

  it('is a no-op when group or buttons are missing', async () => {
    await refreshLibraryButtonsStacking(null, null, null);
  });
});
