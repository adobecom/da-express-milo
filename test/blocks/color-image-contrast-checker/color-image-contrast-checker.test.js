/* eslint-env mocha */
import { readFile, sendMouse, setViewport } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { setLibs } from '../../../express/code/scripts/utils.js';
import { taggedImage } from './mocks/image-fixtures.js';

setLibs('/test/mocks/libs', { hostname: 'example.com', search: '' });
const { default: decorate } = await import('../../../express/code/blocks/color-image-contrast-checker/color-image-contrast-checker.js');
const { default: headline } = await import('../../../express/code/blocks/color-headline/color-headline.js');
const { createUploadDropzone } = await import('../../../express/code/scripts/color-shared/components/image-upload/image-upload.js');
const { default: attachDrag } = await import('../../../express/code/scripts/color-shared/components/image-upload/attachImageDragHandlers.js');
const { default: loadStrings, PLACEHOLDER_KEY_MAP, loadColorImageContrastUploadPlaceholders } = await import('../../../express/code/scripts/color-shared/i18n/loadColorImageContrastCheckerPlaceholders.js');
const { default: loadUploadStrings, DEFAULT_PLACEHOLDERS: UPLOAD_DEFAULTS } = await import('../../../express/code/scripts/color-shared/i18n/loadImageUploadPlaceholders.js');
const { default: parseContent } = await import('../../../express/code/blocks/color-image-contrast-checker/content.js');
const fixture = await readFile({ path: './mocks/default.html' });
const placeholders = JSON.parse(await readFile({ path: './mocks/placeholders.json' }));
let block;
const metadata = [];

function authorMetadata(values) {
  Object.entries(values).forEach(([name, content]) => {
    const meta = document.createElement('meta');
    meta.name = name;
    meta.content = content;
    document.head.append(meta);
    metadata.push(meta);
  });
}

async function waitFor(condition, diagnostics = () => '') {
  for (let i = 0; i < 300; i += 1) {
    if (condition()) return;
    await new Promise((resolve) => { setTimeout(resolve, 10); });
  }
  throw new Error(`Timed out waiting for checker ${diagnostics()}`);
}

function mount() {
  const documentFixture = new DOMParser().parseFromString(fixture, 'text/html');
  const nodes = [...documentFixture.body.childNodes].map((node) => node.cloneNode(true));
  document.body.replaceChildren(...nodes);
  block = document.querySelector('.color-image-contrast-checker');
  return block;
}

async function setup(prepare) {
  mount();
  prepare?.(block);
  await headline(document.querySelector('.color-headline'));
  await decorate(block);
  expect(block.dataset.blockStatus).to.equal('loaded');
}

function authorSamples(checker, markup) {
  const row = new DOMParser().parseFromString(
    `<div><div>samples</div><div>${markup}</div></div>`,
    'text/html',
  ).body.firstElementChild;
  checker.append(row);
}

async function imageFile(width = 13, height = 9) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillRect(0, 0, width, height);
  context.fillStyle = 'white';
  context.fillRect(3, 0, 4, height);
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  return new File([blob], 'authored-test.png', { type: 'image/png' });
}

async function upload(file = null) {
  const input = block.querySelector('input[type="file"]');
  Object.defineProperty(input, 'files', { value: [file || await imageFile()], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await waitFor(() => block.classList.contains('has-image') && block.getAttribute('aria-busy') === 'false');
}

function chooseSpace(space) {
  block.querySelector('.color-dropdown-trigger').click();
  block.querySelector(`.color-dropdown-option[data-value="${space}"]`).click();
}

// Color-space changes animate a recalculation overlay; Save re-enables once it settles.
async function applySpace(space) {
  chooseSpace(space);
  await waitFor(() => !block.querySelector('.icc-comparison-row').classList.contains('is-recalculating')
    && !block.querySelector('[data-action="save"]').disabled);
}

// Both panes share one scroller; each image is sized against half of its border box.
const comparisonSlot = (root) => {
  const comparison = root.querySelector('.icc-comparison');
  const gap = parseFloat(getComputedStyle(comparison).columnGap);
  return { width: (comparison.offsetWidth - gap) / 2, height: comparison.offsetHeight };
};

describe('Color Image Contrast Checker placeholders and composition', function colorImageContrastCheckerSuite() {
  this.timeout(10000);

  before(async () => {
    await Promise.all([
      '/express/code/styles/styles.css',
      '/express/code/scripts/color-shared/components/image-upload/image-upload.css',
      '/express/code/scripts/color-shared/components/image-extract/buildExtractOverlays.css',
      '/express/code/blocks/color-image-contrast-checker/color-image-contrast-checker.css',
    ].map((href) => new Promise((resolve) => {
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = href;
      style.addEventListener('load', resolve, { once: true });
      document.head.append(style);
    })));
    document.body.style.margin = '0';
  });

  beforeEach(() => {
    window.placeholders = { ...placeholders };
  });

  afterEach(() => {
    block?.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    metadata.splice(0).forEach((meta) => meta.remove());
    sinon.restore();
  });

  [false, true].forEach((longCopy) => {
    it(`shows ${longCopy ? 'long localized' : 'authored'} upload guidance at every breakpoint without changing shared uploaders`, async () => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      try {
        if (longCopy) {
          window.placeholders['color-image-upload-file-hint'] = 'Laden Sie ein hochauflösendes Bild hoch, um die Farbkontraste zu analysieren. '.repeat(8);
        }
        await setup();
        const hint = block.querySelector('.image-upload-dropzone-subtitle');
        const container = block.querySelector('.image-upload-dropzone-container');
        const title = block.querySelector('.image-upload-dropzone-title');
        const shared = createUploadDropzone();
        document.body.append(shared.container);
        for (const width of [320, 375, 599, 600, 601, 768, 899, 900, 1024, 1199, 1200, 1440]) {
          await setViewport({ width, height: 1000 });
          const bounds = container.getBoundingClientRect();
          const hintBounds = hint.getBoundingClientRect();
          expect(hint.textContent).to.equal(window.placeholders['color-image-upload-file-hint']);
          expect(hintBounds.width).to.be.greaterThan(0);
          expect(hintBounds.height).to.be.greaterThan(0);
          expect(hintBounds.left).to.be.at.least(bounds.left);
          expect(hintBounds.right).to.be.at.most(bounds.right);
          expect(hintBounds.bottom).to.be.at.most(bounds.bottom);
          const contentBounds = container.querySelector('.image-upload-dropzone').getBoundingClientRect();
          expect(contentBounds.bottom).to.be.at.most(bounds.bottom);
          expect(contentBounds.right).to.be.at.most(bounds.right);
          expect(hint.scrollWidth).to.be.at.most(hint.clientWidth);
          expect(title.getClientRects().length).to.equal(width < 1200 ? 0 : 1);
          expect(getComputedStyle(shared.container.querySelector('.image-upload-dropzone-text')).display)
            .to.equal(width <= 600 ? 'none' : 'flex');
          expect(shared.container.querySelector('.image-upload-dropzone-title').getClientRects().length)
            .to.equal(width <= 600 ? 0 : 1);
          if (width <= 600) expect(bounds.height).to.be.at.least(200);
        }
        shared.container.remove();
      } finally {
        await setViewport(viewport);
      }
    });
  });

  describe('Extract upload section height contract', () => {
    const styles = [];
    let viewport;

    beforeEach(async () => {
      viewport = { width: window.innerWidth, height: window.innerHeight };
      await Promise.all([
        '/express/code/blocks/color-headline/color-headline.css',
        '/express/code/blocks/color-extract/color-extract.css',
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

    afterEach(async () => {
      styles.splice(0).forEach((style) => style.remove());
      await setViewport(viewport);
    });

    function samplesMarkup() {
      return Array.from({ length: 4 }, (_, index) => (
        `<picture><img alt="Sample ${index}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='5' height='7'/%3E"></picture>`
      )).join('');
    }

    async function extractOracle() {
      const oracle = new DOMParser().parseFromString(
        '<div class="section"><div class="color-extract"><div class="color-extract-inner">'
        + '<div class="color-extract-landing"><div class="color-extract-landing-content">'
        + '</div></div></div></div></div>',
        'text/html',
      ).body.firstElementChild;
      const heading = document.querySelector('.color-headline').cloneNode(true);
      heading.classList.remove('color-image-contrast');
      oracle.prepend(heading);
      const { container } = createUploadDropzone();
      oracle.querySelector('.color-extract-landing-content').append(container);
      document.querySelector('main').append(oracle);
      await headline(heading);
      return oracle;
    }

    function expectCentered(section, wrapper) {
      const bounds = section.getBoundingClientRect();
      const content = wrapper.getBoundingClientRect();
      expect(content.top - bounds.top).to.be.closeTo(bounds.bottom - content.bottom, 0.5);
      expect(getComputedStyle(section).alignItems).to.equal('center');
    }

    function expectContained(section) {
      const bounds = section.getBoundingClientRect();
      expect(section.scrollHeight).to.be.at.most(section.clientHeight + 1);
      expect(section.scrollWidth).to.be.at.most(section.clientWidth + 1);
      section.querySelectorAll('.color-headline h1, .color-headline p, .icc-upload, .icc-sample')
        .forEach((element) => {
          const rect = element.getBoundingClientRect();
          expect(rect.top).to.be.at.least(bounds.top - 0.5);
          expect(rect.bottom).to.be.at.most(bounds.bottom + 0.5);
          expect(rect.left).to.be.at.least(bounds.left - 0.5);
          expect(rect.right).to.be.at.most(bounds.right + 0.5);
        });
    }

    it('matches the actual Extract CSS minimum and centering at the 600px boundary', async () => {
      await setup((checker) => authorSamples(checker, samplesMarkup()));
      const section = block.closest('.section');
      const wrapper = block.parentElement;
      const oracle = await extractOracle();
      const oracleWrapper = oracle.querySelector('.color-extract-marquee-wrapper');
      for (const width of [375, 599, 600, 768, 1440]) {
        await setViewport({ width, height: 1000 });
        const bounds = section.getBoundingClientRect();
        if (width >= 600) {
          expect(getComputedStyle(section).minHeight).to.equal(getComputedStyle(oracle).minHeight);
          expect(getComputedStyle(section).minHeight).to.equal('800px');
          expect(wrapper.getBoundingClientRect().height).to.be.lessThan(800);
          expect(oracleWrapper.getBoundingClientRect().height).to.be.lessThan(800);
          expect(bounds.height).to.equal(oracle.getBoundingClientRect().height);
          expect(bounds.height).to.equal(800);
          expectCentered(section, wrapper);
          expectCentered(oracle, oracleWrapper);
        } else {
          expect(getComputedStyle(section).minHeight).not.to.equal('800px');
          expect(bounds.height).to.be.lessThan(800);
          expect(bounds.height).to.be.closeTo(wrapper.getBoundingClientRect().height, 0.5);
        }
        expectContained(section);
        block.querySelectorAll('.icc-sample img').forEach((image) => {
          expect(image.getBoundingClientRect().height).to.be.closeTo(113.75, 0.05);
        });
      }
    });

    it('grows beyond the minimum for long localized authored headings and body copy without clipping', async () => {
      await setup((checker) => {
        authorSamples(checker, samplesMarkup());
        document.querySelector('.color-headline h1').textContent = 'Prüfen Sie die Farbkontraste Ihres Bildes. '.repeat(30);
        document.querySelector('.color-headline p').textContent = 'Téléchargez une image pour analyser les contrastes et les niveaux accessibles. '.repeat(80);
      });
      const section = block.closest('.section');
      for (const width of [375, 600, 768, 1440]) {
        await setViewport({ width, height: 1000 });
        expect(section.getBoundingClientRect().height).to.be.greaterThan(800);
        expect(getComputedStyle(section).maxHeight).to.equal('none');
        expectContained(section);
        if (width >= 600) expectCentered(section, block.parentElement);
        else expect(getComputedStyle(section).minHeight).not.to.equal('800px');
      }
    });

    it('releases the upload rule in results and closed/open dialogs, restores it on Back, and leaves Extract unchanged', async () => {
      await setup();
      const checker = block;
      const section = block.closest('.section');
      const oracle = await extractOracle();
      const oracleDropzone = oracle.querySelector('.image-upload-dropzone-container');
      const dialog = block.querySelector('dialog');
      const selector = '.section:has(.color-image-contrast-marquee-wrapper > .color-image-contrast-checker:not(.has-image, .icc-dialog))';
      const expectReleased = (extractHeight, dropzoneHeight) => {
        expect(dialog.classList.contains('has-image')).to.equal(false);
        expect(section.matches(selector)).to.equal(false);
        expect(getComputedStyle(section).minHeight).not.to.equal('800px');
        expect(getComputedStyle(section).display).not.to.equal('flex');
        expect(oracle.getBoundingClientRect().height).to.equal(extractHeight);
        expect(oracleDropzone.getBoundingClientRect().height).to.equal(dropzoneHeight);
      };
      for (const width of [768, 1440]) {
        await setViewport({ width, height: 1000 });
        const extractHeight = oracle.getBoundingClientRect().height;
        const dropzoneHeight = oracleDropzone.getBoundingClientRect().height;
        expect(section.matches(selector)).to.equal(true);
        expect(getComputedStyle(section).minHeight).to.equal('800px');
        await upload();
        expect(dialog.open).to.equal(false);
        expectReleased(extractHeight, dropzoneHeight);
        block.querySelector('[data-action="expand"]').click();
        expect(dialog.open).to.equal(true);
        expectReleased(extractHeight, dropzoneHeight);
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        expect(dialog.open).to.equal(false);
        expectReleased(extractHeight, dropzoneHeight);
        block.querySelector('[data-action="expand"]').click();
        window.history.back();
        await waitFor(() => !checker.classList.contains('has-image'));
        expect(dialog.open).to.equal(false);
        expect(section.matches(selector)).to.equal(true);
        expect(getComputedStyle(section).minHeight).to.equal('800px');
        expectCentered(section, block.parentElement);
        expect(oracle.getBoundingClientRect().height).to.equal(extractHeight);
        expect(oracleDropzone.getBoundingClientRect().height).to.equal(dropzoneHeight);
      }
    });
  });

  it('uses the same shared upload placeholder keys and authored checker overrides', async () => {
    window.placeholders['color-image-upload-button'] = 'Author upload label';
    window.placeholders['color-image-contrast-checker-color-space'] = 'Author color space';
    expect((await loadUploadStrings()).uploadButtonText).to.equal('Author upload label');
    expect((await loadStrings()).colorSpace).to.equal('Author color space');
    expect(Object.keys(PLACEHOLDER_KEY_MAP)).to.have.length(47);
    await setup();
    expect(block.querySelector('.image-upload-dropzone-upload-label').textContent)
      .to.equal('Author upload label');
    expect(block.querySelector('.icc-color .icc-help').textContent).to.equal('Author color space');
    expect(block.querySelector('.express-logo')).not.to.exist;
    expect(document.querySelector('.color-image-contrast-marquee-wrapper')).to.exist;
  });

  it('uses authored Adobe RGB metadata without requiring it on existing two-space pages', async () => {
    const key = 'color-image-contrast-checker-adobe-rgb';
    delete window.placeholders[key];
    expect((await loadStrings()).adobeRgb).to.equal(undefined);
    await setup();
    expect(block.querySelectorAll('.color-dropdown-option')).to.have.length(2);
    expect(block.querySelector('[data-value="display-p3"]').textContent).to.equal('Display P3');
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    authorMetadata({ [key]: 'Authored Adobe RGB label' });
    expect((await loadStrings()).adobeRgb).to.equal('Authored Adobe RGB label');
    await setup();
    expect(block.querySelector('[data-value="adobe-rgb"]').textContent)
      .to.equal('Authored Adobe RGB label');
    window.placeholders[key] = 42;
    let error;
    try {
      await loadStrings();
    } catch (failure) {
      error = failure;
    }
    expect(error.message).to.include(key);
  });

  it('rejects Adobe RGB replacement explicitly when its authored label is missing', async () => {
    delete window.placeholders['color-image-contrast-checker-adobe-rgb'];
    await setup();
    await upload();
    const original = block.querySelector('.icc-frame img').src;
    const revoke = sinon.spy(URL, 'revokeObjectURL');
    const file = await imageFile();
    const input = block.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File([await taggedImage(file)], 'adobe.png', { type: file.type })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(block.querySelector('.icc-frame img').src).to.equal(original);
    expect(block.querySelector('.color-dropdown-trigger').value).to.equal('srgb');
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(false);
    expect(revoke.callCount).to.equal(2);
    await waitFor(() => document.querySelector('sp-toast[variant="negative"]'));
    expect(document.querySelector('sp-toast[variant="negative"]').textContent)
      .to.equal(placeholders['color-image-upload-error']);
  });

  it('automatically selects Adobe RGB for a tagged upload, resets for untagged input, and cleans up both URLs', async () => {
    await setup();
    const file = await imageFile();
    const revoke = sinon.spy(URL, 'revokeObjectURL');
    await upload(new File([await taggedImage(file)], 'adobe.png', { type: file.type }));
    expect(block.querySelector('.color-dropdown-trigger').value).to.equal('adobe-rgb');
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(false);
    expect([block.querySelector('canvas').width, block.querySelector('canvas').height])
      .to.deep.equal([13, 9]);
    await upload(file);
    expect(block.querySelector('.color-dropdown-trigger').value).to.equal('srgb');
    expect(revoke.callCount).to.equal(2);
    await upload(new File([await taggedImage(file)], 'adobe.png', { type: file.type }));
    expect(revoke.callCount).to.equal(3);
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    expect(revoke.callCount).to.equal(5);
  });

  it('shows the Extract checkerboard only on hover without changing shared consumers', async () => {
    await sendMouse({ type: 'move', position: [0, 0] });
    await setup();
    const container = block.querySelector('.image-upload-dropzone-container');
    const pattern = getComputedStyle(container, '::before');
    expect(pattern.content).to.equal('""');
    expect(pattern.backgroundImage.match(/linear-gradient/g)).to.have.length(4);
    expect(pattern.backgroundImage).to.include('rgb(204, 204, 204)');
    expect(pattern.backgroundSize).to.equal('20px 20px, 20px 20px, 20px 20px, 20px 20px');
    expect(pattern.backgroundPosition).to.equal('0px 0px, 0px 10px, 10px -10px, -10px 0px');
    expect(pattern.opacity).to.equal('0');
    expect(pattern.pointerEvents).to.equal('none');
    expect(pattern.zIndex).to.equal('0');
    expect(pattern.borderRadius).to.equal(getComputedStyle(container).borderRadius);
    expect(getComputedStyle(container.querySelector('.image-upload-dropzone')).zIndex).to.equal('1');
    container.classList.add('highlight', 'is-loading');
    expect(getComputedStyle(container, '::before').backgroundImage).to.equal(pattern.backgroundImage);
    expect(getComputedStyle(container, '::before').opacity).to.equal('0');
    container.classList.remove('highlight', 'is-loading');
    container.querySelector('.image-upload-dropzone').focus();
    expect(getComputedStyle(container, '::before').opacity).to.equal('0');
    container.scrollIntoView();
    const bounds = container.getBoundingClientRect();
    await sendMouse({ type: 'move', position: [Math.round(bounds.x + 10), Math.round(bounds.y + 10)] });
    expect(getComputedStyle(container, '::before').opacity).to.equal('0.15');
    container.classList.add('is-disabled');
    expect(getComputedStyle(container, '::before').opacity).to.equal('0');
    container.classList.remove('is-disabled');
    await sendMouse({ type: 'move', position: [0, 0] });
    expect(getComputedStyle(container, '::before').opacity).to.equal('0');
    const plainUpload = createUploadDropzone();
    document.body.append(plainUpload.container);
    expect(getComputedStyle(plainUpload.container, '::before').content).to.equal('none');
    plainUpload.container.remove();
  });

  it('keeps the upload focus ring concentric with the resting corners across viewports', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setup();
      const container = block.querySelector('.image-upload-dropzone-container');
      const dropzone = container.querySelector('.image-upload-dropzone');
      for (const width of [375, 768, 1440]) {
        await setViewport({ width, height: 1000 });
        dropzone.blur();
        expect(getComputedStyle(container).borderRadius).to.equal('16px');
        expect(getComputedStyle(container, '::after').opacity).to.equal('0');
        dropzone.focus();
        const ring = getComputedStyle(container, '::after');
        expect(ring.opacity).to.equal('1');
        expect(ring.borderRadius).to.equal('20px');
        expect(parseFloat(ring.borderRadius) + parseFloat(ring.top))
          .to.equal(parseFloat(getComputedStyle(container).borderRadius));
        expect(getComputedStyle(dropzone).borderRadius).to.equal('16px');
        expect(getComputedStyle(container, '::before').borderRadius).to.equal('16px');
      }
      const plainUpload = createUploadDropzone();
      document.body.append(plainUpload.container);
      expect(getComputedStyle(plainUpload.container, '::after').borderRadius).to.equal('10px');
      plainUpload.container.remove();
    } finally {
      await setViewport(viewport);
    }
  });

  it('requires placeholders and rejects the earlier UI-string table contract', async () => {
    delete window.placeholders['color-image-contrast-checker-color-space'];
    let error;
    try {
      await loadStrings();
    } catch (failure) {
      error = failure;
    }
    expect(error.message).to.include('color-image-contrast-checker-color-space');
    mount();
    const row = document.createElement('div');
    const key = document.createElement('div');
    const value = document.createElement('div');
    key.textContent = 'save-png';
    value.textContent = 'Not a supported UI-row override';
    row.append(key, value);
    block.append(row);
    expect(() => parseContent(block)).to.throw('Invalid image contrast content row');
  });

  [false, true].forEach((afterView) => {
    it(`shows and announces fatal initialization errors ${afterView ? 'after' : 'before'} creating the view`, async () => {
      if (!afterView) delete window.placeholders['color-image-contrast-checker-srgb'];
      mount();
      const authoredRows = [...block.children].map((row) => row.outerHTML);
      await headline(document.querySelector('.color-headline'));
      if (afterView) {
        const observer = sinon.stub(window, 'ResizeObserver').callThrough();
        observer.onFirstCall().throws(new Error('Initialization failed'));
      }
      await decorate(block);
      expect(block.dataset.blockStatus).to.equal('failed');
      expect([...block.children].map((row) => row.outerHTML)).to.deep.equal(authoredRows);
      expect(block.querySelector('.icc-panel')).to.equal(null);
      const toast = document.querySelector('sp-toast[variant="negative"]');
      try {
        expect(toast).not.to.equal(null);
        expect(toast.textContent).to.equal(placeholders['color-image-upload-error']);
        await waitFor(() => document.getElementById('express-spectrum-live-region')?.textContent
          .includes(placeholders['color-image-upload-error']));
        expect(document.getElementById('express-spectrum-live-region').getAttribute('aria-live'))
          .to.equal('assertive');
      } finally {
        toast?.dispatchEvent(new Event('close'));
      }
    });
  });

  it('requires actual heading semantics, not bold text masquerading as a heading', () => {
    mount();
    document.querySelector('.color-headline h1').replaceWith(document.createElement('strong'));
    expect(() => parseContent(block)).to.throw('Color Headline');
  });

  it('initializes from metadata alone without an external placeholder bundle', async () => {
    window.placeholders = {};
    authorMetadata(placeholders);
    await setup();
    expect(block.querySelector('.image-upload-dropzone-upload-label').textContent)
      .to.equal(placeholders['color-image-upload-button']);
    await upload();
    expect([block.querySelector('canvas').width, block.querySelector('canvas').height])
      .to.deep.equal([13, 9]);
  });

  it('uses external values first and metadata only for missing keys', async () => {
    authorMetadata({
      'color-image-contrast-checker-color-space': 'Metadata space label',
      'color-image-contrast-checker-save-png': 'Metadata save label',
      'color-image-upload-button': 'Metadata upload label',
    });
    delete window.placeholders['color-image-contrast-checker-save-png'];
    expect((await loadStrings()).colorSpace).to.equal('Color space');
    expect((await loadStrings()).savePng).to.equal('Metadata save label');
    window.placeholders['color-image-contrast-checker-color-space'] = '   ';
    expect((await loadStrings()).colorSpace).to.equal('Metadata space label');
    expect((await loadColorImageContrastUploadPlaceholders()).uploadButtonText)
      .to.equal('Upload your image');
    delete window.placeholders['color-image-upload-button'];
    expect((await loadColorImageContrastUploadPlaceholders()).uploadButtonText)
      .to.equal('Metadata upload label');
    expect((await loadUploadStrings()).uploadButtonText).to.equal('Upload your image');
  });

  it('rejects blank and unresolved metadata values instead of exposing keys as text', async () => {
    const key = 'color-image-contrast-checker-color-space';
    delete window.placeholders[key];
    for (const content of ['   ', key, key.replaceAll('-', ' ')]) {
      authorMetadata({ [key]: content });
      let failure;
      try {
        await loadStrings();
      } catch (error) {
        failure = error;
      }
      expect(failure.message).to.include(key);
      metadata.splice(0).forEach((meta) => meta.remove());
    }
  });

  it('retains shared upload defaults when external and metadata values do not resolve', async () => {
    const key = 'color-image-upload-button';
    for (const external of ['   ', key, key.replaceAll('-', ' ')]) {
      window.placeholders = { [key]: external };
      for (const content of [undefined, '   ', key, key.replaceAll('-', ' ')]) {
        if (content !== undefined) authorMetadata({ [key]: content });
        expect(await loadColorImageContrastUploadPlaceholders()).to.deep.equal(UPLOAD_DEFAULTS);
        metadata.splice(0).forEach((meta) => meta.remove());
      }
    }
  });

  it('falls back to valid upload metadata without changing the legacy loader', async () => {
    const key = 'color-image-upload-button';
    authorMetadata({ [key]: 'Metadata upload label' });
    for (const external of ['   ', key, key.replaceAll('-', ' ')]) {
      window.placeholders = { [key]: external };
      expect((await loadColorImageContrastUploadPlaceholders()).uploadButtonText)
        .to.equal('Metadata upload label');
      expect((await loadUploadStrings()).uploadButtonText)
        .to.equal(external === '   ' ? external : UPLOAD_DEFAULTS.uploadButtonText);
    }
    window.placeholders = { [key]: 'External upload label' };
    expect((await loadColorImageContrastUploadPlaceholders()).uploadButtonText)
      .to.equal('External upload label');
  });

  it('preserves invalid nonstring external values rather than hiding them with metadata', async () => {
    const checkerKey = 'color-image-contrast-checker-color-space';
    const uploadKey = 'color-image-upload-button';
    window.placeholders = { ...placeholders, [checkerKey]: 42, [uploadKey]: 42 };
    authorMetadata({
      [checkerKey]: 'Metadata space label',
      [uploadKey]: 'Metadata upload label',
    });
    let failure;
    try {
      await loadStrings();
    } catch (error) {
      failure = error;
    }
    expect(failure.message).to.include(checkerKey);
    expect((await loadColorImageContrastUploadPlaceholders()).uploadButtonText).to.equal(42);
  });

  it('reports placeholder provider failure instead of returning raw keys or default UI text', async () => {
    Object.defineProperty(window.placeholders, 'color-image-contrast-checker-color-space', {
      get() { throw new Error('Simulated placeholder provider failure'); },
    });
    let failure;
    try {
      await loadStrings();
    } catch (error) {
      failure = error;
    }
    expect(failure.message).to.include('Missing image contrast placeholders');
    expect(failure.message).to.include('color-image-contrast-checker-color-space');
  });

  it('omits displayed dimensions in normal and expanded views even with legacy metadata', async () => {
    window.placeholders['color-image-contrast-checker-dimensions'] = 'Hauteur={height}; largeur={width}';
    await setup();
    await upload();
    expect(block.querySelector('.icc-dimensions')).not.to.exist;
    expect(block.textContent).not.to.include('Hauteur=');
    expect([block.querySelector('canvas').width, block.querySelector('canvas').height])
      .to.deep.equal([13, 9]);
    block.querySelector('[data-action="expand"]').click();
    expect(block.querySelector('dialog').open).to.equal(true);
    expect(block.querySelector('dialog .icc-dimensions')).not.to.exist;
    expect(block.querySelector('dialog').textContent).not.to.include('Hauteur=');
  });

  it('preserves legacy Color Headline extract and tools composition', async () => {
    mount();
    const heading = document.querySelector('.color-headline');
    heading.classList.remove('color-image-contrast');
    const extract = document.createElement('div');
    extract.className = 'color-extract';
    block.after(extract);
    await headline(heading);
    expect(heading.closest('.color-extract-marquee-wrapper')).to.exist;
    expect(extract.parentElement).to.equal(heading.parentElement);
    expect(block.closest('.color-extract-marquee-wrapper')).not.to.exist;
    mount();
    const tools = document.querySelector('.color-headline');
    tools.className = 'color-headline tools';
    await headline(tools);
    expect(tools.querySelector('.express-logo')).to.exist;
    expect(tools.closest('.color-image-contrast-marquee-wrapper')).not.to.exist;
  });

  it('keeps the desktop background static and centered with an Extract-style bottom fade, hidden below and in results', async () => {
    const { innerWidth: width, innerHeight: height } = window;
    try {
      await setup((checker) => {
        const row = new DOMParser().parseFromString(
          '<div><div>background</div><div><picture><img alt=""></picture></div></div>',
          'text/html',
        ).body.firstElementChild;
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="800"></svg>';
        row.querySelector('img').src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
        checker.append(row);
      });
      const background = document.querySelector('.color-image-contrast-checker-background');
      const image = background.querySelector('img');
      await image.decode();
      for (const viewportWidth of [375, 899, 900, 1199, 1200, 1440, 1920, 2560]) {
        await setViewport({ width: viewportWidth, height: 900 });
        expect(getComputedStyle(background).display, `background at ${viewportWidth}px`)
          .to.equal(viewportWidth < 1200 ? 'none' : 'block');
        if (viewportWidth >= 1200) {
          const fade = getComputedStyle(background, '::after');
          expect(fade.content).to.equal('""');
          expect(fade.blockSize).to.equal('143px');
          expect(fade.insetBlockEnd).to.equal('0px');
          expect(fade.insetInlineStart).to.equal('0px');
          expect(fade.insetInlineEnd).to.equal('0px');
          expect(fade.backgroundImage)
            .to.equal('linear-gradient(rgba(255, 255, 255, 0) 0%, rgb(255, 255, 255) 80.29%)');
          expect(fade.pointerEvents).to.equal('none');
          expect(fade.zIndex).to.equal('1');
          const imageRect = image.getBoundingClientRect();
          const backgroundRect = background.getBoundingClientRect();
          expect(imageRect.width, `image width at ${viewportWidth}px`).to.equal(2000);
          expect(imageRect.height, `image height at ${viewportWidth}px`).to.equal(800);
          expect(imageRect.left + imageRect.width / 2)
            .to.be.closeTo(backgroundRect.left + backgroundRect.width / 2, 0.5);
          expect(imageRect.top).to.equal(backgroundRect.top);
          expect(getComputedStyle(image).maxInlineSize).to.equal('none');
        }
      }
      await upload();
      expect(background.hidden).to.equal(true);
      expect(getComputedStyle(background).display).to.equal('none');
    } finally {
      await setViewport({ width, height });
    }
  });

  it('loads native pixels and hides only its headline without displaying dimensions', async () => {
    await setup();
    await upload();
    expect(document.querySelector('.color-headline').hidden).to.equal(true);
    expect(block.querySelector('.icc-dimensions')).not.to.exist;
    expect(block.querySelector('canvas').width).to.equal(13);
    expect(block.querySelector('canvas').height).to.equal(9);
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(false);
  });

  it('paints the upload interstitial before reading and analyzing even a small original file', async () => {
    await setup();
    const file = await imageFile();
    const read = file.arrayBuffer.bind(file);
    const overlay = document.querySelector('.icc-overlay.color-extract-loading-overlay');
    let frames = 0;
    let frame;
    let state;
    const countFrames = () => {
      frames += 1;
      frame = requestAnimationFrame(countFrames);
    };
    frame = requestAnimationFrame(countFrames);
    sinon.stub(file, 'arrayBuffer').callsFake(() => {
      state = {
        frames,
        opacity: getComputedStyle(overlay).opacity,
        label: overlay.querySelector('.color-extract-loading-label').textContent,
      };
      return read();
    });
    try {
      await upload(file);
      expect(state.frames).to.be.at.least(2);
      expect(state.opacity).to.equal('1');
      expect(state.label).to.equal(placeholders['color-image-contrast-checker-analyzing-image']);
      expect(getComputedStyle(overlay).opacity).to.equal('0');
      expect(getComputedStyle(overlay).pointerEvents).to.equal('none');
    } finally {
      cancelAnimationFrame(frame);
    }
  });

  it('keeps a pending replacement interstitial above the modal and restores it on close', async () => {
    await setup();
    await upload();
    block.querySelector('[data-action="expand"]').click();
    const dialog = block.querySelector('dialog');
    const file = await imageFile();
    const bytes = await file.arrayBuffer();
    let finish;
    const read = sinon.stub(file, 'arrayBuffer').returns(new Promise((resolve) => { finish = resolve; }));
    const input = block.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => read.called);
    const overlay = document.querySelector('.icc-overlay.color-extract-loading-overlay');
    expect(dialog.contains(overlay)).to.equal(true);
    expect(getComputedStyle(overlay).opacity).to.equal('1');
    expect(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
      .closest('.color-extract-loading-overlay')).to.equal(overlay);
    expect(document.documentElement.classList.contains('icc-scroll-lock')).to.equal(true);
    expect(getComputedStyle(document.body).position).to.equal('fixed');
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(true);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).to.equal(false);
    expect(overlay.parentElement).to.equal(document.body);
    expect(getComputedStyle(overlay).opacity).to.equal('1');
    expect(document.documentElement.classList.contains('icc-scroll-lock')).to.equal(true);
    expect(getComputedStyle(document.body).position).to.equal('fixed');
    finish(bytes);
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(getComputedStyle(overlay).opacity).to.equal('0');
    expect(document.documentElement.classList.contains('icc-scroll-lock')).to.equal(false);
    expect(getComputedStyle(document.body).position).not.to.equal('fixed');
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(false);
  });

  it('keeps keyboard focus inside the modal when loading disables Save or the color selector', async () => {
    await setup();
    const file = await imageFile();
    await upload(file);
    block.querySelector('[data-action="expand"]').click();
    const checker = block;
    for (const control of [block.querySelector('[data-action="save"]'), block.querySelector('.color-dropdown-trigger')]) {
      control.focus();
      const input = block.querySelector('input[type="file"]');
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.activeElement === block.querySelector('[data-action="expand"]')).to.equal(true);
      expect(block.querySelector('dialog').open).to.equal(true);
      await waitFor(() => checker.getAttribute('aria-busy') === 'false');
      expect(block.querySelector('dialog').contains(document.activeElement)).to.equal(true);
    }
    const dialog = block.querySelector('dialog');
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(dialog.isConnected).to.equal(false);
    expect(document.querySelector('.icc-overlay')).not.to.exist;
  });

  it('does not start reading a superseded upload before the interstitial paints', async () => {
    await setup();
    const first = await imageFile();
    const second = await imageFile();
    const read = sinon.spy(first, 'arrayBuffer');
    const ready = sinon.spy();
    block.addEventListener('color-image-contrast-checker:ready', ready);
    const input = block.querySelector('input[type="file"]');
    for (const file of [first, second]) {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await waitFor(() => block.classList.contains('has-image') && block.getAttribute('aria-busy') === 'false');
    expect(read.called).to.equal(false);
    expect(ready.callCount).to.equal(1);
    expect(document.querySelector('.icc-overlay.color-extract-loading-overlay')
      .classList.contains('is-loading')).to.equal(false);
  });

  it('keeps the interstitial visible for the current sample and clears it on failure', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <a href="/mock/sample-a.png"><picture><img alt="A"></picture></a>
        <a href="/mock/sample-b.png"><picture><img alt="B"></picture></a>
      `);
    });
    const file = await imageFile();
    const fetchSample = sinon.stub(window, 'fetch');
    let releaseFirst;
    let releaseSecond;
    fetchSample.onCall(0).returns(new Promise((resolve) => { releaseFirst = resolve; }));
    fetchSample.onCall(1).returns(new Promise((resolve) => { releaseSecond = resolve; }));
    const samples = [...block.querySelectorAll('.icc-sample')];
    const overlay = document.querySelector('.icc-overlay.color-extract-loading-overlay');
    samples[0].click();
    expect(getComputedStyle(overlay).opacity).to.equal('1');
    samples[1].click();
    expect(fetchSample.firstCall.args[1].signal.aborted).to.equal(true);
    releaseFirst(new Response(file));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(block.getAttribute('aria-busy')).to.equal('true');
    expect(getComputedStyle(overlay).opacity).to.equal('1');
    releaseSecond(new Response('', { status: 500 }));
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(getComputedStyle(overlay).opacity).to.equal('0');
    expect(getComputedStyle(overlay).pointerEvents).to.equal('none');
    expect(block.classList.contains('has-image')).to.equal(false);
    expect(samples.map((sample) => String(sample.classList.contains('is-selected'))))
      .to.deep.equal(['false', 'false']);
  });

  it('recalculates color space without changing the original image and supports roving zoom keys', async () => {
    await setup();
    await upload();
    const original = block.querySelector('.icc-frame img').src;
    let detail;
    block.addEventListener('color-image-contrast-checker:ready', (event) => { detail = event.detail; });
    const readySpace = () => detail?.colorSpace;
    const surface = block.querySelector('.icc-comparison-row');
    const save = block.querySelector('[data-action="save"]');
    for (const space of ['display-p3', 'adobe-rgb', 'srgb']) {
      detail = null;
      chooseSpace(space);
      // Spinner overlay covers the stale analysis and Save waits for the new one.
      expect(surface.classList.contains('is-recalculating')).to.equal(true);
      expect(getComputedStyle(surface.querySelector('.icc-recalc')).backdropFilter)
        .to.equal('blur(6px)');
      expect(save.disabled).to.equal(true);
      await waitFor(() => readySpace() === space);
      await waitFor(() => !surface.classList.contains('is-recalculating'));
      expect(save.disabled).to.equal(false);
      expect(block.querySelector('.icc-frame img').src).to.equal(original);
    }
    const fit = block.querySelector('[data-action="fit"]');
    const saveLabel = block.querySelector('.icc-save > span:not(.icon)');
    expect(getComputedStyle(saveLabel).fontWeight).to.equal('700');
    const fill = block.querySelector('[data-action="fill"]');
    fit.focus();
    fit.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(fill.tabIndex).to.equal(0);
    expect(fit.tabIndex).to.equal(-1);
    expect(fill.getAttribute('aria-pressed')).to.equal('true');
  });

  it('preserves DOM focus order and shows only the noninteractive mini legend in the modal', async () => {
    await setViewport({ width: 1200, height: 900 });
    await setup();
    await upload();
    const controls = () => [...block.querySelector('.icc-panel')
      .querySelectorAll('button,select,[tabindex="0"]')]
      .filter((element) => element.tabIndex >= 0 && element.getClientRects().length)
      .map((element) => element.dataset.action || element.tagName.toLowerCase());
    expect(controls().slice(0, 6)).to.deep.equal([
      'span', 'button', 'replace', 'save', 'expand', 'fit',
    ]);
    expect(block.querySelector('.icc-comparison').hasAttribute('tabindex')).to.equal(false);
    await setViewport({ width: 375, height: 800 });
    await waitFor(() => controls()[0] === 'replace');
    expect(controls().slice(0, 6)).to.deep.equal([
      'replace', 'expand', 'span', 'button', 'fit', 'save',
    ]);
    block.querySelector('[data-action="expand"]').click();
    const dialog = block.querySelector('dialog');
    expect(dialog.open).to.equal(true);
    expect(dialog.querySelector('.icc-panel').getClientRects()).to.have.length(1);
    expect(dialog.querySelector('.icc-legend').getClientRects()).to.have.length(0);
    expect(dialog.querySelector('.icc-legend-mini').getClientRects()).to.have.length(1);
    expect(dialog.querySelector('.icc-legend-mini').querySelectorAll('button,[tabindex]'))
      .to.have.length(0);
    expect(controls()).to.deep.equal([
      'replace', 'expand', 'span', 'button', 'fit', 'save',
    ]);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).to.equal(false);
    expect(document.activeElement.dataset.action).to.equal('expand');
    expect(block.querySelector('.icc-legend-mini').getClientRects()).to.have.length(0);
    expect(block.querySelector('.icc-legend').getClientRects()).to.have.length(1);
  });

  it('uses plain color-space text with an accessible tooltip instead of a button', async () => {
    await setup();
    await upload();
    const text = block.querySelector('.icc-color .icc-help');
    const select = block.querySelector('.color-dropdown-trigger');
    expect(text.tagName).to.equal('SPAN');
    expect(text.matches('button, [role="button"]')).to.equal(false);
    expect(text.classList.contains('color-action-button')).to.equal(false);
    expect(text.textContent).to.equal(placeholders['color-image-contrast-checker-color-space']);
    expect(text.tabIndex).to.equal(0);
    expect(select.getAttribute('aria-labelledby')).to.equal(text.id);
    const [prefix, tooltipId] = text.getAttribute('aria-describedby').split(' ');
    expect(document.getElementById(prefix).textContent)
      .to.equal(placeholders['color-image-contrast-checker-tooltip']);
    const tooltip = document.getElementById(tooltipId);
    expect(tooltip.tagName).to.equal('SP-TOOLTIP');
    expect(tooltip.closest('[aria-hidden="true"]')).to.exist;
    expect(tooltip.textContent)
      .to.equal(placeholders['color-image-contrast-checker-color-space-help']);
    block.querySelector('[data-action="expand"]').click();
    expect(block.querySelector('dialog .icc-color .icc-help')).to.equal(text);
    expect(select.getAttribute('aria-labelledby')).to.equal(text.id);
    block.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
  });

  it('closes the dropdown before the expanded dialog on Escape and preserves keyboard selection', async () => {
    await setup();
    await upload();
    block.querySelector('[data-action="expand"]').click();
    const dialog = block.querySelector('dialog');
    const trigger = block.querySelector('.color-dropdown-trigger');
    const menu = block.querySelector('.color-dropdown-popover');
    const options = [...menu.querySelectorAll('[role="option"]')];
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(menu.hidden).to.equal(false);
    expect(trigger.getAttribute('aria-activedescendant')).to.equal(options[0].id);
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(trigger.getAttribute('aria-activedescendant')).to.equal(options.at(-1).id);
    expect(document.activeElement === trigger).to.equal(true);
    trigger.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', bubbles: true, cancelable: true,
    }));
    expect(menu.hidden).to.equal(true);
    expect(dialog.open).to.equal(true);
    expect(document.activeElement === trigger).to.equal(true);
    chooseSpace('display-p3');
    expect(trigger.value).to.equal('display-p3');
    expect(document.activeElement === trigger).to.equal(true);
    trigger.click();
    const selected = menu.querySelector('[aria-selected="true"]');
    expect(trigger.getAttribute('aria-activedescendant')).to.equal(selected.id);
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(menu.hidden).to.equal(true);
    expect(document.activeElement === trigger).to.equal(true);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).to.equal(false);
    expect(trigger.value).to.equal('display-p3');
  });

  it('closes and disables an open dropdown during modal replacement and releases it on teardown', async () => {
    await setup();
    await upload();
    block.querySelector('[data-action="expand"]').click();
    const trigger = block.querySelector('.color-dropdown-trigger');
    const menu = block.querySelector('.color-dropdown-popover');
    trigger.click();
    const selected = menu.querySelector('[aria-selected="true"]');
    expect(trigger.getAttribute('aria-activedescendant')).to.equal(selected.id);
    const input = block.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { value: [await imageFile()], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(trigger.disabled).to.equal(true);
    expect(menu.hidden).to.equal(true);
    expect(document.activeElement === block.querySelector('[data-action="expand"]')).to.equal(true);
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(trigger.disabled).to.equal(false);
    trigger.click();
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    trigger.click();
    expect(menu.hidden).to.equal(true);
    expect(document.querySelector('dialog[open]')).not.to.exist;
  });

  it('matches the continuous surface and floating view controls across responsive boundaries', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setup();
      await upload();
      for (const width of [320, 375, 599, 600, 699, 700, 768, 899, 900, 1199, 1200, 1440]) {
        await setViewport({ width, height: 1000 });
        const footer = block.querySelector('.icc-footer');
        await waitFor(() => footer.childElementCount === (width >= 700 ? 0 : 1));
        const workspace = block.querySelector('.icc-workspace');
        const surface = block.querySelector('.icc-comparison-row');
        const zoom = block.querySelector('.icc-zoom');
        const fit = block.querySelector('[data-action="fit"]');
        const surfaceBox = surface.getBoundingClientRect();
        const zoomBox = zoom.getBoundingClientRect();
        const cardStyle = getComputedStyle(workspace);
        const contentWidth = workspace.getBoundingClientRect().width
          - 2 * parseFloat(cardStyle.paddingLeft);
        expect(surfaceBox.width).to.be.closeTo(contentWidth, 0.1);
        let ratio = 311 / 200;
        if (width >= 600) ratio = 787 / 513;
        if (width >= 900) ratio = 881 / 516;
        if (width >= 900) {
          // Desktop hugs below the aspect cap, but the workspace never drops under 570px.
          const workspaceHeight = workspace.getBoundingClientRect().height;
          expect(workspaceHeight).to.be.at.least(570 - 0.5);
          if (workspaceHeight > 570 + 0.5) {
            expect(surfaceBox.height).to.be.at.most(surfaceBox.width / ratio + 0.1);
          }
        } else {
          expect(surfaceBox.height).to.be.closeTo(surfaceBox.width / ratio, 0.1);
        }
        expect(getComputedStyle(surface).backgroundColor).to.equal('rgb(243, 243, 243)');
        expect(getComputedStyle(surface).borderRadius).to.equal('8px');
        expect(getComputedStyle(surface).outlineColor).to.equal('rgba(82, 88, 228, 0.1)');
        expect(getComputedStyle(surface).overflow).to.equal('visible');
        expect(cardStyle.borderTopWidth).to.equal('0px');
        expect(cardStyle.boxShadow).to.equal(
          'rgba(0, 0, 0, 0.08) 0px 0px 1px 0px, '
          + 'rgba(0, 0, 0, 0.04) 0px 1px 4px 0px, '
          + 'rgba(0, 0, 0, 0.08) 0px 2px 8px 0px',
        );
        let toolbarInset = 10;
        if (width >= 600) toolbarInset = 8;
        if (width >= 900) toolbarInset = 16;
        expect(zoomBox.left - surfaceBox.left).to.equal(toolbarInset);
        expect(zoomBox.top - surfaceBox.top).to.equal(toolbarInset);
        const canvas = block.querySelector('.icc-frame canvas');
        const comparison = block.querySelector('.icc-comparison');
        // Fit centers the pair vertically in the comparison area.
        const offCenter = () => {
          const image = canvas.getBoundingClientRect();
          const area = comparison.getBoundingClientRect();
          return (image.top + image.bottom) / 2 - (area.top + area.bottom) / 2;
        };
        await waitFor(() => Math.abs(offCenter()) < 0.5);
        if (width >= 900) {
          // A start gutter appears only when the centered pair would sit under the toolbar.
          const image = canvas.getBoundingClientRect();
          const toolbar = zoom.getBoundingClientRect();
          expect(image.left >= toolbar.right + 8 - 0.1 || image.top >= toolbar.bottom)
            .to.equal(true);
          const maxHeight = surfaceBox.width / ratio;
          await waitFor(() => parseFloat(surface.style.blockSize) < maxHeight - 1);
        }
        expect(zoomBox.width).to.equal(width >= 900 ? 40 : 32);
        expect(zoomBox.height).to.equal(width >= 900 ? 68 : 60);
        expect(getComputedStyle(zoom).position).to.equal('absolute');
        expect(getComputedStyle(zoom).backgroundColor).to.equal('rgba(255, 255, 255, 0.85)');
        expect(fit.getAttribute('aria-pressed')).to.equal('true');
        expect(getComputedStyle(fit).backgroundColor).to.equal('rgb(0, 0, 0)');
        expect(getComputedStyle(fit).color).to.equal('rgb(255, 255, 255)');
        [...zoom.children].forEach((control) => {
          expect(control.getBoundingClientRect().width).to.equal(24);
          expect(control.getBoundingClientRect().height).to.equal(24);
          expect(control.querySelector('.icon').getBoundingClientRect().width).to.equal(16);
          expect(control.querySelector('use').getAttribute('href'))
            .to.include(`icons.svg#${control.dataset.action}`);
        });
        block.querySelectorAll('.icc-frame').forEach((frame) => {
          expect(getComputedStyle(frame).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
          expect(getComputedStyle(frame).overflow).to.equal('visible');
        });
        expect(getComputedStyle(block.querySelector('.icc-comparison')).overflow).to.equal('auto');
        expect(getComputedStyle(block.querySelector('.icc-footer')).display)
          .to.equal(width >= 700 ? 'none' : 'flex');
        if (width >= 1200) {
          expect(block.querySelector('.icc-legend-full').getBoundingClientRect().top)
            .to.equal(workspace.getBoundingClientRect().top);
        } else {
          const gap = parseFloat(getComputedStyle(block.querySelector('.icc-panel')).rowGap);
          expect(block.querySelector('.icc-legend-full').getBoundingClientRect().top)
            .to.be.closeTo(workspace.getBoundingClientRect().bottom + gap, 0.1);
        }
        expect(document.documentElement.scrollWidth).to.be.at.most(width);
      }
    } finally {
      await setViewport(viewport);
    }
  });

  it('locks page scroll while the expanded view is open', async () => {
    await setup();
    await upload();
    const root = document.documentElement;
    expect(root.classList.contains('icc-scroll-lock')).to.equal(false);
    block.querySelector('[data-action="expand"]').click();
    expect(root.classList.contains('icc-scroll-lock')).to.equal(true);
    expect(getComputedStyle(root).overflow).to.equal('hidden');
    expect(getComputedStyle(document.body).position).to.equal('fixed');
    block.querySelector('[data-action="expand"]').click();
    expect(root.classList.contains('icc-scroll-lock')).to.equal(false);
    expect(getComputedStyle(document.body).position).not.to.equal('fixed');
  });

  it('keeps a 570px desktop workspace floor that the surface fills for short images', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setViewport({ width: 1440, height: 1000 });
      await setup();
      const workspace = block.querySelector('.icc-workspace');
      const surface = block.querySelector('.icc-comparison-row');
      let previous = '';
      for (const [width, height] of [[1000, 100], [100, 1000]]) {
        await upload(await imageFile(width, height));
        const stale = previous;
        await waitFor(() => surface.style.blockSize && surface.style.blockSize !== stale);
        previous = surface.style.blockSize;
        const basis = parseFloat(surface.style.blockSize);
        const cap = surface.getBoundingClientRect().width / (881 / 516);
        expect(basis).to.be.at.most(cap + 0.1);
        expect(workspace.getBoundingClientRect().height).to.be.at.least(570 - 0.5);
        // The hugged block-size is only a flex basis; the surface grows to the floor.
        expect(surface.getBoundingClientRect().height).to.be.at.least(basis - 0.5);
        if (width > height) {
          expect(basis).to.be.below(240);
          expect(workspace.getBoundingClientRect().height).to.be.closeTo(570, 0.5);
          expect(surface.getBoundingClientRect().height).to.be.above(basis + 100);
        }
      }
    } finally {
      await setViewport(viewport);
    }
  });

  it('retains Fit scaling, cover Fill, view state and correct maximize/minimize icons', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setup();
      await upload();
      const panel = block.querySelector('.icc-panel');
      const fit = block.querySelector('[data-action="fit"]');
      const fill = block.querySelector('[data-action="fill"]');
      const expand = block.querySelector('[data-action="expand"]');
      const scaleMatches = (mode) => {
        const slot = comparisonSlot(block);
        const fitScale = Math.min(slot.width / 13, slot.height / 9);
        const scale = mode === 'fit'
          ? fitScale
          : Math.max(slot.width / 13, slot.height / 9, 1.5 * fitScale);
        return parseFloat(panel.style.getPropertyValue('--icc-image-width'))
          === Math.floor(13 * scale);
      };
      for (const width of [375, 600, 699, 700, 899, 1440]) {
        await setViewport({ width, height: 1000 });
        const comparison = panel.querySelector('.icc-comparison');
        fit.click();
        await waitFor(() => scaleMatches('fit'));
        expect(comparison.hasAttribute('tabindex')).to.equal(false);
        fill.click();
        await waitFor(() => scaleMatches('fill'));
        expect(comparison.hasAttribute('tabindex')).to.equal(
          comparison.scrollWidth > comparison.clientWidth
            || comparison.scrollHeight > comparison.clientHeight,
        );
        expect(getComputedStyle(fill).backgroundColor).to.equal('rgb(0, 0, 0)');
        expect(getComputedStyle(fill).color).to.equal('rgb(255, 255, 255)');
        expect(expand.querySelector('use').getAttribute('href')).to.include('icons.svg#expand');
        expand.click();
        await waitFor(() => scaleMatches('fill'));
        expect(expand.querySelector('use').getAttribute('href')).to.include('icons.svg#minimize');
        expect(fill.getAttribute('aria-pressed')).to.equal('true');
        expect(fill.tabIndex).to.equal(0);
        const surface = panel.querySelector('.icc-comparison-row');
        expect(getComputedStyle(surface).borderRadius).to.equal('8px');
        expect(getComputedStyle(panel.querySelector('.icc-workspace')).boxShadow).to.equal('none');
        expect(getComputedStyle(panel.querySelector('.icc-save > span:not(.icon)')).fontWeight)
          .to.equal('700');
        if (width < 700) {
          const mini = panel.querySelector('.icc-legend-mini').getBoundingClientRect();
          expect(mini.top).to.be.closeTo(surface.getBoundingClientRect().bottom + 16, 0.1);
          expect(panel.querySelector('.icc-footer').getBoundingClientRect().top)
            .to.be.closeTo(mini.bottom + 16, 0.1);
        }
        expand.click();
        await waitFor(() => scaleMatches('fill'));
        expect(expand.querySelector('use').getAttribute('href')).to.include('icons.svg#expand');
        expect(document.activeElement === expand).to.equal(true);
        expect(fill.getAttribute('aria-pressed')).to.equal('true');
      }
    } finally {
      await setViewport(viewport);
    }
  });

  [
    { width: 80, height: 60 },
    { width: 600, height: 400 },
  ].forEach((source) => {
    it(`fills ${source.width}x${source.height} to cover the pane with desktop toolbar clearance and unchanged Fit`, async () => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      try {
        await setup();
        await upload(await imageFile(source.width, source.height));
        const frames = [...block.querySelectorAll('.icc-frame')];
        const host = block;
        const comparison = host.querySelector('.icc-comparison');
        const fit = block.querySelector('[data-action="fit"]');
        const fill = block.querySelector('[data-action="fill"]');
        const expand = block.querySelector('[data-action="expand"]');
        const canvas = block.querySelector('canvas');
        const zoom = block.querySelector('.icc-zoom');
        const surface = block.querySelector('.icc-comparison-row');
        const scaleFor = (mode) => {
          const slot = comparisonSlot(host);
          const x = slot.width / source.width;
          const y = slot.height / source.height;
          return mode === 'fit' ? Math.min(x, y) : Math.max(x, y, 1.5 * Math.min(x, y));
        };
        const matches = (mode) => canvas.getBoundingClientRect().width
          === Math.floor(source.width * scaleFor(mode));
        for (const width of [375, 768, 1024, 1199, 1200, 1440]) {
          await setViewport({ width, height: 900 });
          for (const expanded of [false, true]) {
            if (expanded) expand.click();
            fill.click();
            await waitFor(() => matches('fill'));
            const scale = scaleFor('fill');
            const toolbar = zoom.getBoundingClientRect();
            const clip = comparison.getBoundingClientRect();
            if (width >= 900) {
              const row = surface.getBoundingClientRect();
              const surfaceStyle = getComputedStyle(surface);
              expect(parseFloat(surfaceStyle.paddingTop)).to.equal(0);
              expect(parseFloat(surfaceStyle.paddingBottom)).to.equal(0);
              expect(clip.top).to.equal(row.top);
              expect(clip.bottom).to.equal(row.bottom);
              expect(getComputedStyle(comparison).borderTopRightRadius)
                .to.equal(surfaceStyle.borderTopRightRadius);
            }
            for (const frame of frames) {
              const image = frame.firstElementChild.getBoundingClientRect();
              expect(image.width).to.equal(Math.floor(source.width * scale));
              expect(image.height).to.equal(Math.floor(source.height * scale));
              expect(image.height).to.be.at.least(comparisonSlot(host).height - 1);
            }
            // Fill sits beside the toolbar with an 8px gap at every breakpoint.
            for (const frame of frames) {
              const image = frame.firstElementChild.getBoundingClientRect();
              expect(Math.max(image.left, clip.left)).to.be.at.least(toolbar.right + 8 - 0.1);
            }
            expect([canvas.width, canvas.height]).to.deep.equal([source.width, source.height]);
            comparison.scrollTo(comparison.scrollWidth, comparison.scrollHeight);
            fit.click();
            await waitFor(() => matches('fit'), () => JSON.stringify({
              width,
              expanded,
              expected: source.width * scaleFor('fit'),
              actual: canvas.getBoundingClientRect().width,
              slot: comparisonSlot(host),
              selected: fit.getAttribute('aria-pressed'),
              gutter: surface.style.paddingInlineStart,
            }));
            await waitFor(() => comparison.scrollTop === 0 && comparison.scrollLeft === 0);
            if (expanded) expand.click();
          }
        }
      } finally {
        await setViewport(viewport);
      }
    });
  });

  [
    { axis: 'vertical', property: 'scrollTop', extent: 'scrollHeight', client: 'clientHeight', edge: 'top', width: 10, height: 100 },
    { axis: 'horizontal', property: 'scrollLeft', extent: 'scrollWidth', client: 'clientWidth', edge: 'left', width: 100, height: 10 },
  ].forEach((scenario) => {
    it(`scrolls both panes ${scenario.axis}ly through one shared scroller across normal and expanded layouts`, async () => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      try {
        await setup();
        await upload(await imageFile(scenario.width, scenario.height));
        const comparison = block.querySelector('.icc-comparison');
        const images = [...block.querySelectorAll('.icc-frame > *')];
        const fit = block.querySelector('[data-action="fit"]');
        const fill = block.querySelector('[data-action="fill"]');
        const expand = block.querySelector('[data-action="expand"]');
        for (const width of [375, 768, 1440]) {
          await setViewport({ width, height: 900 });
          fill.click();
          for (const expanded of [false, true]) {
            if (expanded) expand.click();
            await waitFor(
              () => comparison[scenario.extent] > comparison[scenario.client],
              () => JSON.stringify({
                width,
                expanded,
                extent: comparison[scenario.extent],
                client: comparison[scenario.client],
                image: comparison.closest('.icc-panel').style.cssText,
              }),
            );
            block.querySelectorAll('.icc-frame').forEach((frame) => {
              expect(frame.scrollHeight).to.equal(frame.clientHeight);
              expect(getComputedStyle(frame).overflow).to.equal('visible');
            });
            comparison[scenario.property] = 0;
            const before = images.map((image) => image.getBoundingClientRect()[scenario.edge]);
            const position = Math.round(
              (comparison[scenario.extent] - comparison[scenario.client]) / 2,
            );
            comparison[scenario.property] = position;
            const after = images.map((image) => image.getBoundingClientRect()[scenario.edge]);
            expect(before[0] - after[0]).to.be.closeTo(position, 0.5);
            expect(before[1] - after[1]).to.be.closeTo(position, 0.5);
            if (expanded) expand.click();
          }
          fit.click();
          await waitFor(() => comparison.scrollTop === 0 && comparison.scrollLeft === 0);
        }
      } finally {
        await setViewport(viewport);
      }
    }).timeout(10000);
  });

  it('keeps Fit clear of the toolbar with a start gutter and keeps controls on top when space is too tight', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setup();
      await upload();
      const surface = block.querySelector('.icc-comparison-row');
      const zoom = block.querySelector('.icc-zoom');
      const frame = block.querySelector('.icc-frame');
      const canvas = block.querySelector('canvas');
      const expand = block.querySelector('[data-action="expand"]');
      const host = block;
      let reservations = 0;
      for (const width of [375, 768, 1440]) {
        await setViewport({ width, height: 1000 });
        for (const expanded of [false, true]) {
          if (expanded) expand.click();
          block.querySelector('.icc-comparison').focus();
          for (const mode of ['fit', 'fill']) {
            block.querySelector(`[data-action="${mode}"]`).click();
            await waitFor(() => {
              const slot = comparisonSlot(host);
              const scale = mode === 'fit'
                ? Math.min(slot.width / canvas.width, slot.height / canvas.height)
                : Math.max(
                  slot.width / canvas.width,
                  slot.height / canvas.height,
                  1.5 * Math.min(slot.width / canvas.width, slot.height / canvas.height),
                );
              return canvas.getBoundingClientRect().width === Math.floor(canvas.width * scale);
            });
            // Frames hug the scaled image so the pair can be centered with an 8px gap.
            expect(frame.getBoundingClientRect().width)
              .to.equal(canvas.getBoundingClientRect().width);
            const toolbar = zoom.getBoundingClientRect();
            const clip = frame.parentElement.getBoundingClientRect();
            for (const pane of block.querySelectorAll('.icc-frame')) {
              const image = pane.firstElementChild.getBoundingClientRect();
              const overlaps = Math.max(image.left, clip.left) < toolbar.right
                && Math.min(image.right, clip.right) > toolbar.left
                && Math.max(image.top, clip.top) < toolbar.bottom
                && Math.min(image.bottom, clip.bottom) > toolbar.top;
              expect(overlaps, `${width}px ${expanded ? 'expanded' : 'normal'} ${mode}`)
                .to.equal(false);
              expect(getComputedStyle(pane).overflow).to.equal('visible');
              const reserved = surface.style.paddingInlineStart
                || frame.parentElement.style.paddingInlineStart;
              if (reserved) {
                expect(image.left - toolbar.right).to.be.at.least(8 - 0.1);
                reservations += 1;
              }
            }
            // Fill: the toolbar gutter is scroller padding (not surface padding), the scroller
            // meets every surface edge, and scrolling past the gutter reaches the start edge.
            if (mode === 'fill') {
              const scroller = frame.parentElement;
              expect(surface.style.paddingInlineStart).to.equal('');
              expect(scroller.style.paddingInlineStart).to.not.equal('');
              const edges = surface.getBoundingClientRect();
              expect(clip.left).to.equal(edges.left);
              expect(clip.top).to.equal(edges.top);
              expect(clip.bottom).to.equal(edges.bottom);
              expect(clip.right).to.equal(edges.right);
              const gutter = parseFloat(scroller.style.paddingInlineStart);
              scroller.scrollLeft = gutter;
              expect(frame.getBoundingClientRect().left).to.be.closeTo(edges.left, 1);
              scroller.scrollLeft = 0;
            }
          }
          if (expanded) expand.click();
        }
      }
      expect(reservations).to.be.greaterThan(0);
      expect([canvas.width, canvas.height]).to.deep.equal([13, 9]);
      // Below desktop, so the height-hugging resize does not replace the forced block size.
      await setViewport({ width: 768, height: 1000 });
      surface.style.blockSize = '75px';
      surface.style.aspectRatio = 'auto';
      block.querySelector('[data-action="fill"]').click();
      await waitFor(() => frame.parentElement.style.paddingInlineStart !== '');
      expect(getComputedStyle(zoom).zIndex).to.equal('1');
      expect(getComputedStyle(frame.parentElement).zIndex).to.equal('0');
      zoom.scrollIntoView();
      const button = zoom.firstElementChild.getBoundingClientRect();
      const centerX = button.left + button.width / 2;
      const centerY = button.top + button.height / 2;
      expect(zoom.contains(document.elementFromPoint(centerX, centerY))).to.equal(true);
    } finally {
      await setViewport(viewport);
    }
  });

  it('places the legend below tablet results and top-aligns desktop cards with long authored headings', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    try {
      await setup();
      await upload();
      block.querySelector('.icc-copy :is(h1, h2)').textContent = 'Long localized heading '.repeat(12);
      for (const width of [899, 900, 1024, 1199, 1200, 1440]) {
        await setViewport({ width, height: 1200 });
        const full = block.querySelector('.icc-legend-full');
        const workspace = block.querySelector('.icc-workspace').getBoundingClientRect();
        if (width >= 1200) {
          expect(full.getBoundingClientRect().top).to.equal(workspace.top);
        } else {
          const gap = parseFloat(getComputedStyle(block.querySelector('.icc-panel')).rowGap);
          expect(full.getBoundingClientRect().top).to.be.closeTo(workspace.bottom + gap, 0.1);
          expect(full.getBoundingClientRect().width).to.equal(workspace.width);
        }
        expect(getComputedStyle(full).outlineColor).to.equal('rgb(233, 233, 233)');
        expect(getComputedStyle(full).outlineWidth).to.equal('1px');
        expect(getComputedStyle(full).borderRadius).to.equal('16px');
        expect(full.getBoundingClientRect().top)
          .to.be.at.least(block.querySelector('.icc-copy').getBoundingClientRect().bottom + 24);
      }
    } finally {
      await setViewport(viewport);
    }
  });

  it('builds one full legend with accessible statuses, exact swatches and corrected thresholds', async () => {
    await setup();
    await upload();
    const full = block.querySelector('.icc-legend-full');
    const cards = [...full.querySelectorAll('.icc-legend-card')];
    expect(cards).to.have.length(3);
    expect(block.querySelector('.icc-accuracy').parentElement).to.equal(full.parentElement);
    expect(full.querySelector('.icc-accuracy')).not.to.exist;
    const colors = ['rgb(178, 255, 176)', 'rgb(0, 112, 209)', 'rgb(0, 0, 0)'];
    cards.forEach((card, index) => {
      const swatch = card.querySelector('.icc-swatch');
      const style = getComputedStyle(swatch);
      expect(swatch.getAttribute('aria-hidden')).to.equal('true');
      expect(swatch.getBoundingClientRect().width).to.equal(24);
      expect(swatch.getBoundingClientRect().height).to.equal(24);
      expect(style.borderRadius).to.equal('4px');
      expect(style.backgroundColor).to.equal(colors[index]);
      const badge = card.querySelector('.icc-badge');
      expect(badge.textContent).to.equal(['Passes', 'Partial', 'Fails'][index]);
      expect(getComputedStyle(badge).backgroundColor).to.equal('rgb(233, 233, 233)');
      expect(getComputedStyle(badge).fontSize).to.equal('12px');
      expect(getComputedStyle(badge).borderRadius).to.equal('7px');
      expect(badge.getBoundingClientRect().height).to.equal(24);
      const icon = badge.querySelector('.icon');
      expect(icon.getAttribute('aria-hidden')).to.equal('true');
      expect(icon.getBoundingClientRect().width).to.equal(16);
      expect(icon.getBoundingClientRect().height).to.equal(16);
    });
    expect(cards[0].querySelector('use').getAttribute('href')).to.include('icons.svg#passes');
    expect(cards[1].querySelector('img').src).to.include('S2_Icon_AlertTriangle_20_N.svg');
    expect(cards[2].querySelector('use').getAttribute('href')).to.include('icons.svg#fails');
    expect(cards[0].querySelectorAll('.icc-legend-labels p > span:not(.icc-help)')[0].textContent)
      .to.equal('≥ 4.5:1 (AAA)');
    expect(cards[0].querySelectorAll('.icc-legend-labels p > span:not(.icc-help)')[1].textContent)
      .to.equal('≥ 4.5:1 (AA)');
    expect(cards[1].querySelectorAll('.icc-legend-labels p > span:not(.icc-help)')[0].textContent)
      .to.equal('≥ 3:1 (AA)');
    expect(full.textContent).not.to.include('7:1');
    expect(block.querySelector('.icc-accuracy strong').textContent)
      .to.equal('high-resolution PNG files');
    const info = block.querySelector('.icc-accuracy > .icon');
    expect(info.hasAttribute('aria-hidden')).to.equal(false);
    expect(info.alt || info.getAttribute('aria-label'))
      .to.equal(placeholders['color-image-contrast-checker-information']);
  });

  it('formats legacy comparison operators without changing localized thresholds', async () => {
    window.placeholders['color-image-contrast-checker-green-large'] = '>= 4,5:1 (AAA), grand texte';
    window.placeholders['color-image-contrast-checker-green-small'] = '≥ 4,5:1 (AA), texte courant';
    window.placeholders['color-image-contrast-checker-blue-large'] = '>= 3:1 (AA), grand texte';
    window.placeholders['color-image-contrast-checker-blue-small'] = 'Niveau insuffisant';
    await setup();
    await upload();
    const values = [...block.querySelectorAll('.icc-legend-labels > p > span:not(.icc-help)')]
      .map((value) => value.textContent);
    expect(values).to.deep.equal([
      '≥ 4,5:1 (AAA), grand texte',
      '≥ 4,5:1 (AA), texte courant',
      '≥ 3:1 (AA), grand texte',
      'Niveau insuffisant',
    ]);
    expect(block.querySelector('.icc-legend-full').textContent).not.to.include('>=');
    expect(window.placeholders['color-image-contrast-checker-green-large'])
      .to.equal('>= 4,5:1 (AAA), grand texte');
  });

  it('matches full and mini responsive legend geometry without changing tooltip order', async () => {
    const { innerWidth: width, innerHeight: height } = window;
    try {
      await setup();
      await upload();
      for (const viewportWidth of [375, 700, 768, 899, 900, 1024, 1199, 1200, 1440]) {
        await setViewport({ width: viewportWidth, height: 1000 });
        const full = block.querySelector('.icc-legend-full');
        const cards = [...full.querySelectorAll('.icc-legend-card')];
        const rects = cards.map((card) => card.getBoundingClientRect());
        expect(getComputedStyle(full).padding).to.equal('24px');
        expect(getComputedStyle(full).borderRadius).to.equal('16px');
        expect(getComputedStyle(full.querySelector('h2')).fontSize)
          .to.equal(viewportWidth >= 1200 ? '22px' : '20px');
        expect(getComputedStyle(cards[0].querySelector('h3')).fontSize)
          .to.equal(viewportWidth >= 1200 ? '18px' : '16px');
        if (viewportWidth >= 700 && viewportWidth < 1200) {
          expect(rects[0].top).to.equal(rects[1].top);
          expect(rects[1].top).to.equal(rects[2].top);
          expect(rects[0].right).to.be.at.most(rects[1].left);
          if (viewportWidth === 768) {
            expect(full.getBoundingClientRect().height).to.be.closeTo(178, 0.5);
          }
          expect(cards[0].querySelector('h3').getBoundingClientRect().top)
            .to.equal(cards[1].querySelector('h3').getBoundingClientRect().top);
          const divider = full.querySelector('.icc-legend-divider');
          expect(getComputedStyle(divider, '::after').borderInlineStartWidth).to.equal('1px');
        } else {
          expect(rects[0].bottom).to.equal(rects[1].top);
          expect(rects[1].bottom).to.equal(rects[2].top);
        }
        const rows = [...cards[0].querySelectorAll('.icc-legend-labels p')];
        expect(rows[0].getBoundingClientRect().bottom)
          .to.be.at.most(rows[1].getBoundingClientRect().top);
        rows.forEach((row) => {
          const trigger = row.querySelector('.icc-help').getBoundingClientRect();
          const value = row.querySelector('span:not(.icc-help)').getBoundingClientRect();
          expect(value.left - trigger.right).to.be.closeTo(4, 0.1);
          expect(value.top).to.be.lessThan(trigger.bottom);
          expect(getComputedStyle(row).fontSize).to.equal('14px');
        });
        expect(block.querySelectorAll('.icc-legend button')).to.have.length(0);
        expect(block.querySelectorAll('.icc-legend .icc-help[tabindex="0"]')).to.have.length(4);
        block.querySelector('[data-action="expand"]').click();
        const mini = block.querySelector('.icc-legend-mini');
        expect(mini.getBoundingClientRect().height).to.equal(40);
        expect(getComputedStyle(mini).boxShadow)
          .to.equal('rgb(233, 233, 233) 0px 0px 0px 1px inset');
        // Figma widths are the floor; the bar may grow to fit the font's metrics.
        let miniWidth = 337;
        if (viewportWidth < 900) miniWidth = 341;
        if (viewportWidth === 375) miniWidth = 343;
        expect(mini.getBoundingClientRect().width).to.be.at.least(miniWidth);
        if (viewportWidth === 375) expect(mini.getBoundingClientRect().width).to.equal(343);
        expect(mini.getClientRects()).to.have.length(1);
        expect(full.getClientRects()).to.have.length(0);
        expect(block.querySelector('.icc-accuracy').getClientRects()).to.have.length(0);
        expect(mini.querySelectorAll('.icc-swatch')).to.have.length(3);
        expect(mini.querySelectorAll('.icon,button')).to.have.length(0);
        expect([...mini.querySelectorAll('.icc-badge')].map((badge) => badge.textContent))
          .to.deep.equal(['Passes', 'Partial', 'Fails']);
        expect(getComputedStyle(mini.querySelector('h2')).fontSize).to.equal('14px');
        expect(block.querySelectorAll('aside, [role="complementary"]')).to.have.length(0);
        expect(mini.querySelectorAll('ul > li')).to.have.length(3);
        block.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
      }
    } finally {
      await setViewport({ width, height });
    }
  });

  it('wraps long localized legend copy and uses vertical tablet fallback without 320px overflow', async () => {
    const { innerWidth: width, innerHeight: height } = window;
    try {
      window.placeholders['color-image-contrast-checker-large-text'] = 'Großer Text mit zusätzlicher Erklärung';
      window.placeholders['color-image-contrast-checker-passes'] = 'Entspricht den Anforderungen';
      window.placeholders['color-image-contrast-checker-green-large'] = '>= 4.5:1 (AAA), zusätzliche lokalisierte Erläuterung';
      await setup();
      await upload();
      for (const viewportWidth of [320, 640, 768, 900, 1024, 1199, 1200]) {
        await setViewport({ width: viewportWidth, height: 1200 });
        const full = block.querySelector('.icc-legend-full');
        const cards = [...full.querySelectorAll('.icc-legend-card')];
        expect(full.scrollWidth).to.be.at.most(full.clientWidth);
        expect(full.scrollHeight).to.be.at.most(full.clientHeight);
        expect(full.textContent).to.include('Entspricht den Anforderungen');
        if (viewportWidth === 640) {
          expect(cards[1].getBoundingClientRect().top)
            .to.be.at.least(cards[0].getBoundingClientRect().bottom);
        }
        block.querySelector('[data-action="expand"]').click();
        const mini = block.querySelector('.icc-legend-mini');
        expect(mini.textContent).to.include('Entspricht den Anforderungen');
        expect(mini.scrollWidth).to.be.at.most(mini.clientWidth);
        expect(mini.scrollHeight).to.be.at.most(mini.clientHeight);
        expect(mini.querySelectorAll('button,[tabindex]')).to.have.length(0);
        block.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
      }
    } finally {
      await setViewport({ width, height });
    }
  });

  it('returns to upload on browser Back without losing unrelated history state', async () => {
    await setup();
    window.history.replaceState({ unrelated: 'retained' }, '');
    await upload();
    expect(window.history.state.unrelated).to.equal('retained');
    window.history.back();
    await waitFor(() => !block.classList.contains('has-image'));
    expect(document.querySelector('.color-headline').hidden).to.equal(false);
    expect(window.history.state.unrelated).to.equal('retained');
  });

  it('retains the current image on an invalid replacement and announces failure', async () => {
    await setup();
    await upload();
    const original = block.querySelector('.icc-frame img').src;
    const input = block.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', {
      configurable: true, value: [new File(['wrong'], 'bad.txt', { type: 'text/plain' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(block.querySelector('.icc-frame img').src).to.equal(original);
    expect(block.classList.contains('has-image')).to.equal(true);
  });

  it('names the upload control from its visible copy and announces status changes once', async () => {
    window.placeholders['color-image-contrast-checker-color-space-updated'] = 'Color space changed to {colorSpace}';
    await setup();
    const dropzone = block.querySelector('.image-upload-dropzone');
    expect(dropzone.hasAttribute('aria-label')).to.equal(false);
    const name = dropzone.getAttribute('aria-labelledby').split(' ')
      .map((id) => document.getElementById(id).textContent).join(' ');
    expect(name).to.include(block.querySelector('.image-upload-dropzone-upload-label').textContent);
    expect(document.getElementById(dropzone.getAttribute('aria-describedby'))).to.exist;
    const status = block.querySelector(':scope > [role="status"]');
    const messages = [];
    new MutationObserver(() => { if (status.textContent) messages.push(status.textContent); })
      .observe(status, { childList: true, characterData: true, subtree: true });
    await upload();
    await waitFor(() => messages.length === 1);
    expect(messages).to.deep.equal([placeholders['color-image-contrast-checker-analyzing-image']]);
    const overlay = document.querySelector('.color-extract-loading-overlay');
    expect(overlay.getAttribute('aria-hidden')).to.equal('true');
    expect(overlay.hasAttribute('aria-live')).to.equal(false);
    block.querySelector('[data-action="expand"]').click();
    const dialog = block.querySelector('dialog');
    messages.length = 0;
    await applySpace('display-p3');
    await waitFor(() => messages.length > 0);
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    expect(status.parentElement).to.equal(dialog);
    expect(messages).to.have.length(1);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });

  it('exports a full-resolution side-by-side PNG named for the selected analysis color space', async () => {
    await setup();
    await upload();
    const createUrl = URL.createObjectURL.bind(URL);
    let exported;
    sinon.stub(URL, 'createObjectURL').callsFake((blob) => {
      exported = blob;
      return createUrl(blob);
    });
    const click = sinon.stub(HTMLAnchorElement.prototype, 'click');
    for (const space of ['srgb', 'display-p3', 'adobe-rgb']) {
      await applySpace(space);
      const expectedCalls = click.callCount + 1;
      block.querySelector('[data-action="save"]').click();
      await waitFor(() => click.callCount === expectedCalls);
      const bytes = new Uint8Array(await exported.arrayBuffer());
      expect([...bytes.slice(0, 8)]).to.deep.equal([137, 80, 78, 71, 13, 10, 26, 10]);
      const view = new DataView(bytes.buffer);
      expect([view.getUint32(16), view.getUint32(20)]).to.deep.equal([26, 9]);
      expect(click.lastCall.thisValue.download).to.equal('image-contrast-analysis.png');
    }
  });

  it('ignores retained upload handlers after destruction and restores its headline', async () => {
    await setup();
    await upload();
    const input = block.querySelector('input[type="file"]');
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.querySelector('.color-headline').hidden).to.equal(false);
    expect(document.querySelector('.icc-overlay')).not.to.exist;
  });

  it('does not export a stale PNG after another upload supersedes it', async () => {
    await setup();
    await upload();
    let finish;
    const pending = sinon.stub(HTMLCanvasElement.prototype, 'toBlob').callsFake((callback) => { finish = callback; });
    const click = sinon.stub(HTMLAnchorElement.prototype, 'click');
    block.querySelector('[data-action="save"]').click();
    pending.restore();
    await upload();
    finish(new Blob(['stale output'], { type: 'image/png' }));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(click.called).to.equal(false);
  });

  it('discards a pending export after a color-space change and exports the new analysis', async () => {
    await setup();
    const file = await imageFile();
    await upload(new File([file], 'photograph.v2.PNG', { type: file.type }));
    let finish;
    const pending = sinon.stub(HTMLCanvasElement.prototype, 'toBlob').callsFake((callback) => { finish = callback; });
    const click = sinon.stub(HTMLAnchorElement.prototype, 'click');
    block.querySelector('[data-action="save"]').click();
    chooseSpace('adobe-rgb');
    pending.restore();
    finish(new Blob(['stale output'], { type: 'image/png' }));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(click.called).to.equal(false);
    await applySpace('adobe-rgb');
    block.querySelector('[data-action="save"]').click();
    await waitFor(() => click.called);
    expect(click.firstCall.thisValue.download).to.equal('image-contrast-analysis.png');
  });

  it('supports redecoration and tears down resources when the whole section is removed', async () => {
    await setup();
    await upload();
    await decorate(block);
    expect(block.classList.contains('has-image')).to.equal(false);
    expect(block.querySelector('.icc-upload')).to.exist;
    const revoke = sinon.spy(URL, 'revokeObjectURL');
    await upload();
    block.closest('.section').remove();
    await waitFor(() => !document.querySelector('.icc-overlay'));
    expect(revoke.called).to.equal(true);
  });

  it('ignores a slow earlier upload after a newer upload succeeds', async () => {
    await setup();
    const file = await imageFile();
    const first = new File([await taggedImage(file)], 'earlier-adobe.png', { type: file.type });
    const bytes = await first.arrayBuffer();
    let finish;
    const read = sinon.stub(first, 'arrayBuffer').returns(new Promise((resolve) => { finish = resolve; }));
    const input = block.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { value: [first], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => read.called);
    const ready = sinon.spy();
    block.addEventListener('color-image-contrast-checker:ready', ready);
    await upload();
    const original = block.querySelector('.icc-frame img').src;
    const revoke = sinon.spy(URL, 'revokeObjectURL');
    finish(bytes);
    await waitFor(() => revoke.called);
    expect(revoke.callCount).to.equal(2);
    expect(ready.callCount).to.equal(1);
    expect(block.querySelector('.icc-frame img').src).to.equal(original);
  });

  it('disables export after context loss and reanalyzes after restoration', async () => {
    await setup();
    await upload();
    const canvas = block.querySelector('canvas');
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(true);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    await waitFor(() => !block.querySelector('[data-action="save"]').disabled);
    expect([canvas.width, canvas.height]).to.deep.equal([13, 9]);
  });

  it('recovers the real WebGL context without exporting stale pixels', async () => {
    await setup();
    await upload();
    const canvas = block.querySelector('canvas');
    const extension = canvas.getContext('webgl').getExtension('WEBGL_lose_context');
    expect(extension).to.exist;
    const lost = new Promise((resolve) => {
      canvas.addEventListener('webglcontextlost', resolve, { once: true });
    });
    extension.loseContext();
    await lost;
    expect(block.querySelector('[data-action="save"]').disabled).to.equal(true);
    await new Promise((resolve) => { setTimeout(resolve, 1000); });
    extension.restoreContext();
    await waitFor(() => !block.querySelector('[data-action="save"]').disabled);
    expect([canvas.width, canvas.height]).to.deep.equal([13, 9]);
  }).timeout(8000);

  it('fetches the original sample rather than analyzing its optimized preview', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <a href="/mock/original.png">
          <picture><img src="/nala/assets/test-image.jpg" alt="Authored sample description"></picture>
        </a>
      `);
    });
    expect(block.querySelector('.icc-sample').getAttribute('aria-label'))
      .to.equal(`${placeholders['color-image-contrast-checker-use-this-image']}: Authored sample description`);
    const original = await imageFile();
    const fetchOriginal = sinon.stub(window, 'fetch').resolves(new Response(original, {
      headers: { 'Content-Type': 'image/png; charset=binary' },
    }));
    block.querySelector('.icc-sample').click();
    await waitFor(() => block.classList.contains('has-image')
      && block.getAttribute('aria-busy') === 'false');
    expect(fetchOriginal.firstCall.args[0]).to.equal(new URL('/mock/original.png', window.location).href);
    expect([block.querySelector('canvas').width, block.querySelector('canvas').height])
      .to.deep.equal([13, 9]);
  });

  it('displays scaled-down unlinked authored pictures without requiring alt text', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <picture><img src="/nala/assets/test-image.jpg" alt=""></picture>
        <picture><img src="/nala/assets/test-image.jpg"></picture>
      `);
    });
    const samples = [...block.querySelectorAll('.icc-sample')];
    expect(samples).to.have.length(2);
    for (const sample of samples) {
      expect(sample.getAttribute('aria-label'))
        .to.equal(placeholders['color-image-contrast-checker-use-this-image']);
      expect(sample.textContent).to.equal('');
      const image = sample.querySelector('img');
      expect(image.getAttribute('alt')).to.equal('');
      expect(image.draggable).to.equal(false);
      await image.decode();
      expect(image.getBoundingClientRect().width).to.be.greaterThan(0);
      expect(image.getBoundingClientRect().width).to.be.lessThan(image.naturalWidth);
    }
    const original = await imageFile();
    const fetchOriginal = sinon.stub(window, 'fetch').resolves(new Response(original));
    samples[1].click();
    await waitFor(() => block.classList.contains('has-image')
      && block.getAttribute('aria-busy') === 'false');
    expect(fetchOriginal.firstCall.args[0])
      .to.equal(new URL('/nala/assets/test-image.jpg', document.baseURI).href);
    expect(block.querySelector('canvas').width).to.equal(13);
  });

  it('resolves authored template IDs to samples in authored order, skipping unknown IDs', async () => {
    const rendition = 'https://design-assets.adobeprojectm.com/content/download/express/public/urn:aaid:sc:VA6C2:a/component?assetType=TEMPLATE{&page,size,type,fragment}';
    const template = (id, title) => ({
      id,
      status: 'approved',
      behaviors: ['still'],
      customLinks: { branchUrl: 'https://adobesparkpost.app.link/x' },
      'dc:title': { 'i-default': title },
      pages: [{
        task: { size: { name: '1080x1350px' } },
        rendition: {
          image: {
            thumbnail: { componentId: 't', mediaType: 'image/webp', width: 400, height: 500 },
            preview: { componentId: 'p', mediaType: 'image/webp', width: 800, height: 1000 },
          },
        },
      }],
      _links: {
        'http://ns.adobe.com/adobecloud/rel/rendition': { href: rendition.replace(':a/', `:${id.slice(-1)}/`) },
        'http://ns.adobe.com/adobecloud/rel/component': { href: 'https://example.com/{&revision,component_id}' },
      },
    });
    const original = await imageFile();
    let releaseSearch;
    const fetchStub = sinon.stub(window, 'fetch').callsFake(async (url) => (
      String(url).includes('express-search-api-v3')
        ? new Promise((resolve) => { releaseSearch = resolve; })
        : new Response(original)));
    await setup((checker) => {
      authorSamples(checker, `
        <p>urn:aaid:sc:VA6C2:a</p>
        <a href="/mock/linked.png">Linked sample<picture><img src="/nala/assets/test-image.jpg" alt="Authored"></picture></a>
        <p>urn:aaid:sc:VA6C2:missing, urn:aaid:sc:VA6C2:b</p>
      `);
    });
    // The pending search never blocks decoration: the authored sample is already usable.
    expect(block.querySelector('input[type="file"]')).to.exist;
    expect([...block.querySelectorAll('.icc-sample img')].map((image) => image.alt))
      .to.deep.equal(['Authored']);
    const search = new URL(fetchStub.firstCall.args[0]);
    expect(search.searchParams.get('filters'))
      .to.equal('id==urn:aaid:sc:VA6C2:a,urn:aaid:sc:VA6C2:missing,urn:aaid:sc:VA6C2:b');
    releaseSearch(new Response(JSON.stringify({
      items: [template('urn:aaid:sc:VA6C2:b', 'Second'), template('urn:aaid:sc:VA6C2:a', 'First')],
    })));
    await waitFor(() => block.querySelectorAll('.icc-sample').length === 3);
    const samples = [...block.querySelectorAll('.icc-sample')];
    expect(samples.map((sample) => sample.querySelector('img').alt))
      .to.deep.equal(['First', 'Authored', 'Second']);
    // Buttons use the small thumbnail (webp via the component link), not the full rendition.
    expect(samples[0].querySelector('img').getAttribute('src')).to.include('component_id=t');
    samples[2].click();
    await waitFor(() => block.classList.contains('has-image')
      && block.getAttribute('aria-busy') === 'false');
    expect(fetchStub.lastCall.args[0]).to.include(':b/').and.include('size=1350&type=image/jpeg');
  });

  it('keeps authored samples and logs when the template search fails', async () => {
    window.lana = { log: sinon.spy() };
    sinon.stub(window, 'fetch').callsFake(async (url) => {
      if (String(url).includes('express-search-api-v3')) throw new Error('offline');
      return new Response(await imageFile());
    });
    try {
      await setup((checker) => {
        authorSamples(checker, `
          <p>urn:aaid:sc:VA6C2:a</p>
          <picture><img src="/nala/assets/test-image.jpg" alt="Authored"></picture>
        `);
      });
      await waitFor(() => window.lana.log.called);
      expect(window.lana.log.firstCall.args[0]).to.include('offline');
      expect([...block.querySelectorAll('.icc-sample img')].map((image) => image.alt))
        .to.deep.equal(['Authored']);
      expect(block.querySelector('.icc-sample-list').childNodes).to.have.length(1);
    } finally {
      delete window.lana;
    }
  });

  it('keeps the applied color space when a superseding upload fails', async () => {
    await setup();
    await upload();
    const trigger = block.querySelector('.color-dropdown-trigger');
    const save = block.querySelector('[data-action="save"]');
    expect(trigger.value).to.equal('srgb');
    chooseSpace('display-p3');
    await upload(new File(['not an image'], 'broken.png', { type: 'image/png' }));
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    expect(trigger.value).to.equal('srgb');
    expect(save.disabled).to.equal(false);
  });

  it('matches Figma sample dimensions and crops authored images without stretching', async () => {
    const { innerWidth: width, innerHeight: height } = window;
    try {
      await setViewport({ width: 375, height: 900 });
      await setup((checker) => {
        checker.style.setProperty('--spacing-80', '6px');
        authorSamples(checker, '<picture><img src="/nala/assets/test-image.jpg"></picture>'.repeat(4));
      });
      const images = [...block.querySelectorAll('.icc-sample img')];
      await Promise.all(images.map((image) => image.decode()));
      for (const viewportWidth of [375, 768, 1440]) {
        await setViewport({ width: viewportWidth, height: 900 });
        expect(getComputedStyle(block.querySelector('.icc-suggestions h2')).fontWeight)
          .to.equal('700');
        const list = block.querySelector('.icc-sample-list');
        expect(list.getBoundingClientRect().width).to.equal(343);
        expect(getComputedStyle(list).gap).to.equal('6px');
        images.forEach((image) => {
          const rect = image.getBoundingClientRect();
          expect(rect.width).to.be.closeTo(81.25, 0.05);
          expect(rect.height).to.be.closeTo(113.75, 0.05);
          expect(getComputedStyle(image).objectFit).to.equal('cover');
        });
      }
      await setViewport({ width: 320, height: 900 });
      const listWidth = block.querySelector('.icc-sample-list').getBoundingClientRect().width;
      images.forEach((image) => {
        const rect = image.getBoundingClientRect();
        expect(rect.width).to.be.closeTo((listWidth - 18) / 4, 0.05);
        expect(rect.height / rect.width).to.be.closeTo(7 / 5, 0.01);
      });
    } finally {
      await setViewport({ width, height });
    }
  });

  it('selects only the successfully committed sample before announcing readiness', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <a href="/mock/sample-a.png"><picture><img alt="A"></picture></a>
        <a href="/mock/sample-b.png"><picture><img alt="B"></picture></a>
      `);
    });
    const samples = [...block.querySelectorAll('.icc-sample')];
    const states = () => samples.map((sample) => String(sample.classList.contains('is-selected')));
    const original = await imageFile();
    let release;
    const fetchSample = sinon.stub(window, 'fetch');
    fetchSample.onFirstCall().returns(new Promise((resolve) => { release = resolve; }));
    fetchSample.onSecondCall().resolves(new Response(original));
    const announcements = [];
    block.addEventListener('color-image-contrast-checker:ready', () => {
      announcements.push(states());
    });
    expect(states()).to.deep.equal(['false', 'false']);
    samples[0].click();
    expect(states()).to.deep.equal(['false', 'false']);
    release(new Response(original));
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(states()).to.deep.equal(['true', 'false']);
    expect(samples[0].classList.contains('is-selected')).to.equal(true);
    samples[1].click();
    expect(states()).to.deep.equal(['true', 'false']);
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(states()).to.deep.equal(['false', 'true']);
    expect(samples[0].classList.contains('is-selected')).to.equal(false);
    expect(announcements).to.deep.equal([['true', 'false'], ['false', 'true']]);
  });

  it('retains the committed sample after fetch, decode and rendering failures', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <a href="/mock/sample-a.png"><picture><img alt="A"></picture></a>
        <a href="/mock/sample-b.png"><picture><img alt="B"></picture></a>
      `);
    });
    const samples = [...block.querySelectorAll('.icc-sample')];
    const original = await imageFile();
    const fetchSample = sinon.stub(window, 'fetch');
    fetchSample.onCall(0).resolves(new Response(original));
    fetchSample.onCall(1).resolves(new Response('', { status: 500 }));
    fetchSample.onCall(2).resolves(new Response(new Blob(['invalid'], { type: 'image/png' })));
    const replacement = document.createElement('canvas');
    replacement.width = 23;
    replacement.height = 17;
    const context = replacement.getContext('2d');
    context.fillStyle = '#f0f';
    context.fillRect(0, 0, replacement.width, replacement.height);
    const replacementBlob = await new Promise((resolve) => {
      replacement.toBlob(resolve, 'image/png');
    });
    fetchSample.onCall(3).resolves(new Response(replacementBlob));
    fetchSample.onCall(4).resolves(new Response(original));
    const announcements = sinon.spy();
    block.addEventListener('color-image-contrast-checker:ready', announcements);
    samples[0].click();
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    const originalUrl = block.querySelector('.icc-frame img').src;
    const currentBlock = block;
    const canvas = block.querySelector('canvas');
    const exportPng = sinon.spy(HTMLCanvasElement.prototype, 'toBlob');
    const save = block.querySelector('[data-action="save"]');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let render;
      if (attempt === 2) {
        const gl = canvas.getContext('webgl');
        render = sinon.stub(gl, 'drawArrays').throws(new Error('analysisError'));
      }
      samples[1].click();
      await waitFor(() => currentBlock.getAttribute('aria-busy') === 'false');
      render?.restore();
      expect(samples.map((sample) => String(sample.classList.contains('is-selected'))))
        .to.deep.equal(['true', 'false']);
      expect(block.querySelector('.icc-frame img').src).to.equal(originalUrl);
      expect(save.disabled).to.equal(attempt === 2);
      expect(announcements.callCount).to.equal(1);
    }
    expect([canvas.width, canvas.height]).to.deep.equal([23, 17]);
    save.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(exportPng.called).to.equal(false);
    samples[0].click();
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect([canvas.width, canvas.height]).to.deep.equal([13, 9]);
    expect(save.disabled).to.equal(false);
    expect(announcements.callCount).to.equal(2);
    expect(samples.map((sample) => String(sample.classList.contains('is-selected'))))
      .to.deep.equal(['true', 'false']);
  });

  it('preserves selection when the picker is canceled and clears it on custom upload and drop', async () => {
    await setup((checker) => {
      authorSamples(checker, '<a href="/mock/sample.png"><picture><img alt=""></picture></a>');
    });
    const sample = block.querySelector('.icc-sample');
    const original = await imageFile();
    sinon.stub(window, 'fetch').callsFake(async () => new Response(original));
    sample.click();
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    for (const action of ['fit', 'fill', 'expand', 'expand']) {
      block.querySelector(`[data-action="${action}"]`).click();
      expect(String(sample.classList.contains('is-selected'))).to.equal('true');
    }
    const input = block.querySelector('input[type="file"]');
    sinon.stub(input, 'click');
    block.querySelector('[data-action="replace"]').click();
    input.dispatchEvent(new Event('cancel'));
    expect(String(sample.classList.contains('is-selected'))).to.equal('true');
    await upload();
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    sample.click();
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { files: [original], types: ['Files'] },
    });
    block.querySelector('.image-upload-dropzone').dispatchEvent(drop);
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
  });

  it('ignores superseded sample responses while color-space changes preserve the active load', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <a href="/mock/sample-a.png"><picture><img alt="A"></picture></a>
        <a href="/mock/sample-b.png"><picture><img alt="B"></picture></a>
      `);
    });
    const samples = [...block.querySelectorAll('.icc-sample')];
    const original = await imageFile();
    await upload(original);
    let release;
    const fetchSample = sinon.stub(window, 'fetch');
    fetchSample.onCall(0).returns(new Promise((resolve) => { release = resolve; }));
    fetchSample.onCall(1).resolves(new Response(original));
    samples[0].click();
    samples[1].click();
    // Busy dropdown options must not interrupt the active sample transaction.
    chooseSpace('display-p3');
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    expect(samples.map((sample) => String(sample.classList.contains('is-selected'))))
      .to.deep.equal(['false', 'true']);
    release(new Response(original));
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(samples.map((sample) => String(sample.classList.contains('is-selected'))))
      .to.deep.equal(['false', 'true']);
    expect(block.getAttribute('aria-busy')).to.equal('false');
  });

  it('does not commit a stale sample decode after a custom upload or teardown', async () => {
    await setup((checker) => {
      authorSamples(checker, '<a href="/mock/sample.png"><picture><img alt=""></picture></a>');
    });
    const sample = block.querySelector('.icc-sample');
    const original = await imageFile();
    sinon.stub(window, 'fetch').callsFake(async () => new Response(original));
    const { decode } = HTMLImageElement.prototype;
    let release;
    let pendingUrl;
    sinon.stub(HTMLImageElement.prototype, 'decode').callsFake(async function decodeSample() {
      await decode.call(this);
      if (!pendingUrl && this.src.startsWith('blob:')) {
        pendingUrl = this.src;
        await new Promise((resolve) => { release = resolve; });
      }
    });
    const revoke = sinon.spy(URL, 'revokeObjectURL');
    sample.click();
    await waitFor(() => Boolean(release));
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    await upload(original);
    const originalUrl = block.querySelector('.icc-frame img').src;
    release();
    await waitFor(() => revoke.calledWith(pendingUrl));
    expect(block.querySelector('.icc-frame img').src).to.equal(originalUrl);
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    expect(block.getAttribute('aria-busy')).to.equal('false');
    pendingUrl = undefined;
    release = null;
    sample.click();
    await waitFor(() => Boolean(release));
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    release();
    await waitFor(() => revoke.calledWith(pendingUrl));
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    expect(block.querySelector('.icc-sample')).to.equal(null);
  });

  it('clears committed selection on Back and aborts pending sample work on teardown', async () => {
    await setup((checker) => {
      authorSamples(checker, '<a href="/mock/sample.png"><picture><img alt=""></picture></a>');
    });
    window.history.replaceState({ unrelated: 'retained' }, '');
    const sample = block.querySelector('.icc-sample');
    const original = await imageFile();
    const fetchSample = sinon.stub(window, 'fetch');
    fetchSample.onCall(0).resolves(new Response(original));
    let release;
    fetchSample.onCall(1).returns(new Promise((resolve) => { release = resolve; }));
    let releaseAfterBack;
    fetchSample.onCall(2).returns(new Promise((resolve) => { releaseAfterBack = resolve; }));
    sample.click();
    await waitFor(() => block.getAttribute('aria-busy') === 'false');
    sample.click();
    const pendingSignal = fetchSample.secondCall.args[1].signal;
    window.history.back();
    await waitFor(() => !block.classList.contains('has-image'));
    expect(pendingSignal.aborted).to.equal(true);
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    expect(sample.classList.contains('is-selected')).to.equal(false);
    release(new Response(original));
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(block.classList.contains('has-image')).to.equal(false);
    sample.click();
    const { signal } = fetchSample.thirdCall.args[1];
    block.dispatchEvent(new Event('color-image-contrast-checker:destroy'));
    expect(signal.aborted).to.equal(true);
    releaseAfterBack(new Response(original));
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(String(sample.classList.contains('is-selected'))).to.equal('false');
    expect(block.querySelector('.icc-sample')).to.equal(null);
    expect(block.classList.contains('has-image')).to.equal(false);
  });

  it('draws the selected sample decoration without changing confirmed geometry', async () => {
    await setup((checker) => {
      checker.style.setProperty('--color-gray-250', '#e1e1e1');
      checker.style.setProperty('--color-gray-950', '#131313');
      checker.style.setProperty('--color-white', '#fff');
      checker.style.setProperty('--color-focus-ring-strong', '#4b75ff');
      checker.style.setProperty('--Corner-radius-corner-radius-100', '8px');
      authorSamples(checker, '<picture><img src="/nala/assets/test-image.jpg"></picture>'.repeat(4));
    });
    const sample = block.querySelector('.icc-sample');
    const image = sample.querySelector('img');
    await image.decode();
    const before = image.getBoundingClientRect();
    expect(getComputedStyle(sample, '::after').borderTopColor).to.equal('rgb(225, 225, 225)');
    sample.classList.add('is-selected');
    const after = image.getBoundingClientRect();
    expect([after.width, after.height]).to.deep.equal([before.width, before.height]);
    expect(getComputedStyle(sample).padding).to.equal('0px');
    expect(getComputedStyle(sample).borderTopWidth).to.equal('0px');
    expect(getComputedStyle(sample).borderRadius).to.equal('8px');
    expect(getComputedStyle(sample, '::after').borderTopColor).to.equal('rgb(19, 19, 19)');
    expect(getComputedStyle(sample, '::after').borderTopWidth).to.equal('1px');
    expect(getComputedStyle(sample, '::after').pointerEvents).to.equal('none');
    expect(getComputedStyle(sample, '::after').boxShadow)
      .to.equal('rgb(255, 255, 255) 0px 0px 0px 2px inset');
  });

  it('matches Figma selector widths in results and expanded mobile view', async () => {
    const { innerWidth: width, innerHeight: height } = window;
    try {
      await setup((checker) => {
        checker.style.setProperty('--ax-body-xs-size', '14px');
      });
      await upload();
      const select = block.querySelector('.color-dropdown-trigger');
      for (const [viewportWidth, expectedWidth] of [[375, 224], [768, 208], [1440, 208]]) {
        await setViewport({ width: viewportWidth, height: 900 });
        expect(select.getBoundingClientRect().width).to.equal(expectedWidth);
        expect(select.getBoundingClientRect().height).to.equal(32);
        expect(getComputedStyle(select).fontSize).to.equal('14px');
      }
      await setViewport({ width: 375, height: 900 });
      block.querySelector('[data-action="expand"]').click();
      expect(block.querySelector('dialog').open).to.equal(true);
      expect(select.getBoundingClientRect().width).to.equal(256);
      block.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    } finally {
      await setViewport({ width, height });
    }
  });

  it('fetches original unlinked DA media without resize or format parameters', async () => {
    await setup((checker) => {
      authorSamples(checker, `
        <picture><img data-src="/mock/media_sample.png?width=750&amp;height=600&amp;format=webp&amp;optimize=medium&amp;fit=cover&amp;cache=keep" alt=""></picture>
      `);
    });
    const original = await imageFile();
    const fetchOriginal = sinon.stub(window, 'fetch').resolves(new Response(original));
    block.querySelector('.icc-sample').click();
    await waitFor(() => block.classList.contains('has-image')
      && block.getAttribute('aria-busy') === 'false');
    expect(fetchOriginal.firstCall.args[0])
      .to.equal(new URL('/mock/media_sample.png?cache=keep', document.baseURI).href);
    expect([block.querySelector('canvas').width, block.querySelector('canvas').height])
      .to.deep.equal([13, 9]);
  });
});

describe('Original-file upload opt-in', () => {
  it('receives the same file from direct selection and drop without the legacy decoder', () => {
    const selected = sinon.spy();
    const dropzone = createUploadDropzone({ onFileSelected: selected });
    const file = new File(['wrong'], 'bad.txt', { type: 'text/plain' });
    dropzone.handleFile(file);
    Object.defineProperty(dropzone.input, 'files', { value: [file], configurable: true });
    dropzone.input.dispatchEvent(new Event('change'));
    const transfer = new DataTransfer();
    transfer.items.add(file);
    dropzone.container.querySelector('.image-upload-dropzone').dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer, bubbles: true,
    }));
    expect(selected.callCount).to.equal(3);
    selected.getCalls().forEach((call) => expect(call.args[0]).to.equal(file));
    expect(dropzone.container.classList.contains('is-loading')).to.equal(false);
  });

  it('retains legacy validation when the opt-in callback is absent', () => {
    const decoded = sinon.spy();
    const dropzone = createUploadDropzone({ onImageReady: decoded });
    dropzone.handleFile(new File(['wrong'], 'bad.txt', { type: 'text/plain' }));
    expect(decoded.called).to.equal(false);
    expect(dropzone.container.classList.contains('is-loading')).to.equal(false);
  });
});

describe('Shared page drag lifecycle', () => {
  let detach;
  let selected;
  let dropzone;
  let dragLayer;
  let loadingLayer;
  let transfer;

  beforeEach(() => {
    document.body.replaceChildren();
    block = document.createElement('div');
    selected = sinon.spy();
    dropzone = createUploadDropzone({ onFileSelected: selected });
    block.append(dropzone.container);
    dragLayer = document.createElement('div');
    loadingLayer = document.createElement('div');
    document.body.append(block, dragLayer, loadingLayer);
    sinon.stub(block, 'getBoundingClientRect').returns({ top: 0, bottom: 100 });
    detach = attachDrag(block, dropzone, dragLayer, loadingLayer);
    transfer = new DataTransfer();
    transfer.items.add(new File(['test'], 'test.png', { type: 'image/png' }));
  });

  afterEach(() => {
    detach();
    sinon.restore();
  });

  const dragEvent = (type, dataTransfer) => new DragEvent(type, {
    bubbles: true, cancelable: true, dataTransfer,
  });

  it('processes page drops and direct dropzone drops exactly once each', () => {
    block.dispatchEvent(dragEvent('drop', transfer));
    dropzone.container.querySelector('.image-upload-dropzone')
      .dispatchEvent(dragEvent('drop', transfer));
    expect(selected.callCount).to.equal(2);
  });

  it('synchronizes overlays and clears dragging on blur and cleanup', async () => {
    block.dispatchEvent(dragEvent('dragenter', transfer));
    await waitFor(() => dragLayer.classList.contains('is-dragging'));
    block.classList.add('is-loading');
    await waitFor(() => loadingLayer.classList.contains('is-loading'));
    window.dispatchEvent(new Event('blur'));
    expect(block.classList.contains('is-dragging')).to.equal(false);
    block.dispatchEvent(dragEvent('dragenter', transfer));
    detach();
    expect(block.classList.contains('is-dragging')).to.equal(false);
    expect(dragLayer.isConnected).to.equal(false);
    block.dispatchEvent(dragEvent('drop', transfer));
    expect(selected.called).to.equal(false);
  });

  it('suppresses page drag while the picker is open and outside the viewport', () => {
    dropzone.input.addEventListener('click', (event) => event.preventDefault(), { once: true });
    dropzone.input.dispatchEvent(new MouseEvent('click', { cancelable: true }));
    block.dispatchEvent(dragEvent('dragenter', transfer));
    expect(block.classList.contains('is-dragging')).to.equal(false);
    block.dispatchEvent(dragEvent('drop', transfer));
    expect(selected.called).to.equal(false);
    window.dispatchEvent(new Event('focus'));
    block.getBoundingClientRect.returns({ top: -200, bottom: -100 });
    block.dispatchEvent(dragEvent('drop', transfer));
    expect(selected.called).to.equal(false);
  });

  it('tolerates missing overlays and disabled dropzone markup and cleans up after reparenting', async () => {
    detach();
    const disabledDropzone = createUploadDropzone({ enabled: false, onFileSelected: selected });
    const removed = sinon.spy();
    detach = attachDrag(block, disabledDropzone, null, null, removed);
    block.classList.add('is-dragging', 'is-loading');
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    block.dispatchEvent(dragEvent('drop', transfer));
    expect(selected.callCount).to.equal(1);
    const wrapper = document.createElement('div');
    document.body.append(wrapper);
    wrapper.append(block);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(removed.called).to.equal(false);
    wrapper.remove();
    await waitFor(() => removed.calledOnce);
  });
});
