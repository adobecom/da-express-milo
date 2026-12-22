import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import {
  createColorInput,
  shouldAutoFocusColorEditInput,
} from '../../../../express/code/blocks/color-contrast-checker/renderers/components/createColorInput.js';

function waitForFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
}

async function waitForElement(selector, attempts = 10) {
  for (let index = 0; index < attempts; index += 1) {
    const element = document.body.querySelector(selector);
    if (element) return element;
    await waitForFrame();
  }

  return null;
}

async function waitForCondition(predicate, attempts = 10) {
  for (let index = 0; index < attempts; index += 1) {
    if (predicate()) return true;
    await waitForFrame();
  }

  return false;
}

async function waitFrames(count = 1) {
  for (let index = 0; index < count; index += 1) {
    await waitForFrame();
  }
}

function stubViewport(matchMediaStub, { mobile = false, tablet = false } = {}) {
  matchMediaStub.callsFake((query) => ({
    matches: (query === '(max-width: 599px)' && mobile)
      || (query === '(min-width: 600px) and (max-width: 1199px)' && tablet),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

function dispatchPointerClick(element) {
  element.dispatchEvent(new PointerEvent('pointerdown', {
    bubbles: true,
    composed: true,
  }));
  element.dispatchEvent(new PointerEvent('pointerup', {
    bubbles: true,
    composed: true,
  }));
  element.dispatchEvent(new MouseEvent('click', {
    bubbles: true,
    composed: true,
  }));
}

describe('createColorInput', () => {
  let matchMediaStub;
  const inputs = [];

  function mountInput(config = {}) {
    const colorInput = createColorInput({ label: 'Foreground color', value: '#FFFFFF', ...config });
    inputs.push(colorInput);
    document.body.appendChild(colorInput.element);
    return colorInput;
  }

  beforeEach(() => {
    matchMediaStub = sinon.stub(window, 'matchMedia');
    stubViewport(matchMediaStub, { mobile: true });
  });

  afterEach(() => {
    inputs.splice(0).forEach((input) => input.destroy());
    sinon.restore();
    document.body.replaceChildren();
  });

  it('lets the text field receive focus without opening the picker', async () => {
    const colorInput = mountInput();
    const input = colorInput.element.querySelector('input');
    input.focus();
    dispatchPointerClick(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await waitForFrame();

    expect(input.readOnly).to.be.false;
    expect(document.activeElement).to.equal(input);
    expect(document.querySelector('color-edit')).to.not.exist;
  });

  it('gives the swatch button a distinct localized aria-label from the HEX input', () => {
    const colorInput = mountInput({
      label: 'Foreground color',
      colorEditStrings: { editColorAria: 'Modifier la couleur' },
    });
    const labelEl = colorInput.element.querySelector('label');
    const swatch = colorInput.element.querySelector('button');
    const input = colorInput.element.querySelector('input');

    expect(labelEl.getAttribute('for')).to.equal(input.id);
    expect(labelEl.textContent).to.equal('Foreground color');
    expect(swatch.getAttribute('aria-label')).to.equal('Modifier la couleur: Foreground color');
    expect(swatch.getAttribute('aria-label')).to.not.equal(labelEl.textContent);
  });

  [
    ['abc', '#AABBCC'],
    ['#AbC', '#AABBCC'],
    ['abcdef', '#ABCDEF'],
    ['  #12ab34  ', '#12AB34'],
  ].forEach(([value, expected]) => {
    it(`commits ${JSON.stringify(value)} as ${expected} on Enter, only once`, () => {
      const onInput = sinon.spy();
      const onColorChangeEnd = sinon.spy();
      const colorInput = mountInput({ onInput, onColorChangeEnd });
      const input = colorInput.element.querySelector('input');
      input.value = value;
      input.dispatchEvent(new Event('input'));

      expect(onInput.called).to.be.false;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input.dispatchEvent(new Event('blur'));

      expect(input.value).to.equal(expected);
      expect(colorInput.element.querySelector('button').style.backgroundColor)
        .to.equal(`rgb(${expected.slice(1).match(/../g).map((hex) => parseInt(hex, 16)).join(', ')})`);
      expect(onInput.calledOnceWithExactly({ value: expected })).to.be.true;
      expect(onColorChangeEnd.calledOnceWithExactly({ value: expected })).to.be.true;
      expect(document.querySelector('color-edit')).to.not.exist;
    });
  });

  it('commits valid text on blur and cancels uncommitted text with Escape', () => {
    const onChange = sinon.spy();
    const colorInput = mountInput({ onChange });
    const input = colorInput.element.querySelector('input');
    input.value = '#123456';
    input.dispatchEvent(new Event('blur'));
    expect(onChange.calledOnceWithExactly({ value: '#123456' })).to.be.true;
    input.value = 'abc';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(input.value).to.equal('#123456');
    expect(onChange.calledOnce).to.be.true;
  });

  ['', '#12', '#1234', '#12345', '##123456', '#1234567', '#12gh56'].forEach((value) => {
    it(`marks ${JSON.stringify(value)} invalid on Enter and reverts on blur without native reportValidity`, () => {
      const onInput = sinon.spy();
      const onChange = sinon.spy();
      const colorInput = mountInput({ onInput, onChange });
      const input = colorInput.element.querySelector('input');
      const reportValiditySpy = sinon.spy(input, 'reportValidity');
      input.value = value;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      expect(input.getAttribute('aria-invalid')).to.equal('true');
      expect(reportValiditySpy.called).to.be.false;
      expect(colorInput.element.querySelector('button').style.backgroundColor).to.equal('rgb(255, 255, 255)');
      expect(onInput.called || onChange.called).to.be.false;

      input.dispatchEvent(new Event('blur'));
      expect(input.value).to.equal('#FFFFFF');
      expect(input.hasAttribute('aria-invalid')).to.be.false;

      input.value = value;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(input.getAttribute('aria-invalid')).to.equal('true');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(input.value).to.equal('#FFFFFF');
      expect(input.hasAttribute('aria-invalid')).to.be.false;
    });
  });

  it('closes the picker when focusing the text field and restores focus to the swatch on close', async () => {
    const colorInput = mountInput();
    const swatch = colorInput.element.querySelector('button');
    const input = colorInput.element.querySelector('input');
    swatch.click();
    await waitForElement('color-edit');
    input.focus();
    expect(document.querySelector('color-edit')).to.not.exist;
    expect(swatch.getAttribute('aria-expanded')).to.equal('false');

    swatch.click();
    const editor = await waitForElement('color-edit');
    expect(swatch.getAttribute('aria-expanded')).to.equal('true');
    editor.dispatchEvent(new CustomEvent('panel-close'));
    expect(document.activeElement).to.equal(swatch);
  });

  it('anchors the desktop picker below the swatch and text field', async () => {
    stubViewport(matchMediaStub);
    const colorInput = mountInput();
    const field = colorInput.element.querySelector('.ax-color-input__field');
    const input = colorInput.element.querySelector('input');
    input.focus();
    dispatchPointerClick(input);
    expect(document.querySelector('sp-overlay')).to.not.exist;

    dispatchPointerClick(colorInput.element.querySelector('button'));
    const overlay = await waitForElement('sp-overlay', 30);
    expect(overlay).to.exist;
    expect(overlay.triggerElement).to.equal(field);
    expect(overlay.placement).to.equal('bottom-start');
    expect(Number(overlay.getAttribute('offset'))).to.be.greaterThan(0);
    expect(overlay.open).to.be.true;
  });

  it('treats color-edit changes as live input and commits once on close', async () => {
    const onInput = sinon.spy();
    const onChange = sinon.spy();
    const input = createColorInput({
      label: 'Foreground color',
      value: '#FFFFFF',
      onInput,
      onChange,
    });

    document.body.appendChild(input.element);
    input.element.querySelector('.ax-color-input__swatch').click();

    const editor = await waitForElement('color-edit');
    expect(editor).to.exist;

    editor.dispatchEvent(new CustomEvent('color-change', {
      detail: { hex: '#111111' },
      bubbles: true,
      composed: true,
    }));
    editor.dispatchEvent(new CustomEvent('color-change', {
      detail: { hex: '#222222' },
      bubbles: true,
      composed: true,
    }));

    expect(onInput.callCount).to.equal(2);
    expect(onChange.callCount).to.equal(0);

    editor.dispatchEvent(new CustomEvent('panel-close', {
      bubbles: true,
      composed: true,
    }));

    expect(onChange.callCount).to.equal(1);
    expect(onChange.firstCall.args[0]).to.deep.equal({ value: '#222222' });
    expect(input.getValue()).to.equal('#222222');
    expect(matchMediaStub.called).to.be.true;
  });

  it('auto-focuses the color-edit hex input on desktop only', () => {
    stubViewport(matchMediaStub, { mobile: false, tablet: false });
    expect(shouldAutoFocusColorEditInput()).to.be.true;
  });

  it('does not auto-focus the color-edit hex input on mobile', async () => {
    stubViewport(matchMediaStub, { mobile: true, tablet: false });
    await import('../../../../express/code/scripts/color-shared/components/color-edit/index.js');
    const ColorEdit = customElements.get('color-edit');
    const focusInputStub = sinon.stub(ColorEdit.prototype, 'focusInput').resolves();

    const input = createColorInput({
      label: 'Foreground color',
      value: '#FFFFFF',
    });

    document.body.appendChild(input.element);
    input.element.querySelector('.ax-color-input__swatch').click();

    await waitForElement('color-edit');
    await waitFrames(3);

    expect(focusInputStub.called).to.be.false;
    expect(shouldAutoFocusColorEditInput()).to.be.false;
  });

  it('does not auto-focus the color-edit hex input on tablet', async () => {
    stubViewport(matchMediaStub, { mobile: false, tablet: true });
    await import('../../../../express/code/scripts/color-shared/components/color-edit/index.js');
    const ColorEdit = customElements.get('color-edit');
    const focusInputStub = sinon.stub(ColorEdit.prototype, 'focusInput').resolves();

    const input = createColorInput({
      label: 'Foreground color',
      value: '#FFFFFF',
    });

    document.body.appendChild(input.element);
    input.element.querySelector('.ax-color-input__swatch').click();

    await waitForElement('color-edit');
    await waitFrames(3);

    expect(focusInputStub.called).to.be.false;
    expect(shouldAutoFocusColorEditInput()).to.be.false;
  });

  it('switches from one desktop color input to the other without immediately closing', async () => {
    stubViewport(matchMediaStub, { mobile: false, tablet: false });

    const foregroundInput = createColorInput({
      label: 'Foreground color',
      value: '#FFFFFF',
    });
    const backgroundInput = createColorInput({
      label: 'Background color',
      value: '#000000',
    });

    document.body.appendChild(foregroundInput.element);
    document.body.appendChild(backgroundInput.element);

    const foregroundField = foregroundInput.element.querySelector('.ax-color-input__field');
    const backgroundField = backgroundInput.element.querySelector('.ax-color-input__field');
    const backgroundSwatch = backgroundInput.element.querySelector('.ax-color-input__swatch');

    dispatchPointerClick(foregroundInput.element.querySelector('.ax-color-input__swatch'));

    const foregroundOpened = await waitForCondition(
      () => foregroundField.nextElementSibling?.localName === 'sp-overlay',
      30,
    );
    expect(foregroundOpened).to.be.true;

    dispatchPointerClick(backgroundSwatch);

    const backgroundOpened = await waitForCondition(
      () => backgroundField.nextElementSibling?.localName === 'sp-overlay',
      30,
    );
    expect(backgroundOpened).to.be.true;

    await waitFrames(3);

    expect(foregroundField.nextElementSibling?.localName).to.not.equal('sp-overlay');
    expect(backgroundField.nextElementSibling?.localName).to.equal('sp-overlay');
    expect(document.body.querySelectorAll('color-edit')).to.have.lengthOf(1);
  });

  it('opens the mobile bottom sheet on the first tap even when color-edit upgrades asynchronously', async () => {
    stubViewport(matchMediaStub, { mobile: true, tablet: false });

    let resolveDefined;
    const whenDefinedPromise = new Promise((resolve) => {
      resolveDefined = resolve;
    });
    const originalWhenDefined = customElements.whenDefined.bind(customElements);
    sinon.stub(customElements, 'whenDefined').callsFake((name) => (
      name === 'color-edit' ? whenDefinedPromise : originalWhenDefined(name)
    ));

    const originalCreateElement = document.createElement.bind(document);
    let createdEditor = null;
    sinon.stub(document, 'createElement').callsFake((tagName, options) => {
      const el = originalCreateElement(tagName, options);
      if (tagName === 'color-edit') {
        createdEditor = el;
        Object.defineProperty(el, 'show', {
          value: undefined,
          configurable: true,
          writable: true,
        });
      }
      return el;
    });

    const colorInput = mountInput();
    const swatch = colorInput.element.querySelector('.ax-color-input__swatch');
    swatch.click();

    await waitFrames(2);
    expect(createdEditor).to.exist;
    expect(createdEditor.open).to.not.be.true;

    // A second tap while color-edit is still upgrading must not cancel the open
    swatch.click();

    delete createdEditor.show;
    resolveDefined(customElements.get('color-edit'));

    const opened = await waitForCondition(() => createdEditor.open === true, 15);
    expect(opened).to.be.true;
  });
});
