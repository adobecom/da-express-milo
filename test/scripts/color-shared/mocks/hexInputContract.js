import { expect } from '@esm-bundle/chai';
import { executeServerCommand, sendKeys } from '@web/test-runner-commands';

export default function hexInputContract({ createElement, selector, appliedColor, props }) {
  describe('rendered HEX input', () => {
    let el;
    let field;
    let input;
    let changes;
    let commits;

    async function settle() {
      await el.updateComplete;
      await field.updateComplete;
      await new Promise((resolve) => { requestAnimationFrame(resolve); });
      await field.updateComplete;
    }

    async function type(value) {
      input.focus();
      input.select();
      await sendKeys({ type: value });
      await settle();
    }

    async function paste(value, start = 0, end = input.value.length) {
      input.focus();
      input.setSelectionRange(start, end);
      const clipboardData = new DataTransfer();
      clipboardData.setData('text', value);
      const event = new ClipboardEvent('paste', {
        clipboardData, bubbles: true, composed: true, cancelable: true,
      });
      input.dispatchEvent(event);
      // Synthetic paste has no browser default. Use native editing for that
      // branch so selection replacement and maxlength still behave normally.
      if (!event.defaultPrevented) document.execCommand('insertText', false, value);
      await settle();
    }

    async function blur() {
      input.blur();
      await settle();
    }

    beforeEach(async () => {
      await executeServerCommand('bring-to-front');
      el = await createElement(props);
      await customElements.whenDefined('sp-textfield');
      field = el.shadowRoot.querySelector(selector);
      await field.updateComplete;
      input = field.shadowRoot.querySelector('input');
      changes = [];
      commits = [];
      el.addEventListener('color-change', (event) => changes.push(event.detail.hex));
      el.addEventListener('color-change-end', (event) => commits.push(event.detail.hex));
    });

    it('does not commit an untouched field on blur', async () => {
      input.focus();
      await blur();
      expect(commits).to.deep.equal([]);
    });

    it('keeps the typed draft and caret through short and long live changes', async () => {
      input.focus();
      input.select();
      for (const [index, char] of [...'aBcDeF'].entries()) {
        await sendKeys({ type: char });
        await settle();
        expect(input.value).to.equal('aBcDeF'.slice(0, index + 1));
        expect(input.selectionStart).to.equal(index + 1);
      }
      expect(changes).to.deep.equal(['#AABBCC', '#ABCDEF']);
      expect(appliedColor(el)).to.equal('#ABCDEF');
      expect(commits).to.deep.equal([]);
      input.setSelectionRange(2, 3);
      await sendKeys({ type: '0' });
      await settle();
      expect(input.value).to.equal('aB0DeF');
      expect(input.selectionStart).to.equal(3);
      await sendKeys({ press: 'Enter' });
      await settle();
      expect(input.value).to.equal('#AB0DEF');
      expect(appliedColor(el)).to.equal('#AB0DEF');
      await blur();
      expect(commits).to.deep.equal(['#AB0DEF']);
    });

    [
      ['abc', '#AABBCC'],
      ['#aBc', '#AABBCC'],
      ['  aBc  ', '#AABBCC'],
      [' #aBcDeF ', '#ABCDEF'],
      ['abcdef', '#ABCDEF'],
    ].forEach(([draft, hex]) => {
      ['Enter', 'blur'].forEach((action) => {
        it(`applies and canonicalizes "${draft}" on ${action} once`, async () => {
          await type(draft);
          expect(input.value).to.equal(draft);
          expect(appliedColor(el)).to.equal(hex);
          if (action === 'Enter') {
            await sendKeys({ press: 'Enter' });
            await settle();
          }
          await blur();
          expect(input.value).to.equal(hex);
          expect(appliedColor(el)).to.equal(hex);
          expect(commits).to.deep.equal([hex]);
        });
      });
    });

    ['abc', '#aBc', ' abcdef ', ' #aBcDeF '].forEach((draft) => {
      it(`pastes "${draft}" over the complete value without truncation`, async () => {
        await paste(draft);
        const hex = draft.trim().length <= 4 ? '#AABBCC' : '#ABCDEF';
        expect(appliedColor(el)).to.equal(hex);
        await blur();
        expect(input.value).to.equal(hex);
        expect(commits).to.deep.equal([hex]);
      });
    });

    [false, true].forEach((hash) => {
      it(`pastes ${hash ? 'hash-prefixed' : 'plain'} fragments over partial selections`, async () => {
        await paste(`${hash ? '#' : ''}aBc`, 1, 4);
        expect(input.value).to.equal('#aBc000');
        expect(input.selectionStart).to.equal(4);
        expect(appliedColor(el)).to.equal('#ABC000');
        await blur();
        expect(input.value).to.equal('#ABC000');
        expect(commits).to.deep.equal(['#ABC000']);
      });
    });

    ['', 'ab', 'abcd', 'abcde', 'abcdef0', 'abcdef00', '#ggg', '##abc'].forEach((draft) => {
      ['Enter', 'blur'].forEach((action) => {
        it(`retains the last valid color and exposes localized errors for "${draft}" on ${action}`, async () => {
          if (draft) await type(draft);
          else {
            input.focus();
            input.select();
            await sendKeys({ press: 'Backspace' });
            await settle();
          }
          const previous = appliedColor(el);
          if (action === 'Enter') {
            await sendKeys({ press: 'Enter' });
            await settle();
          }
          await blur();
          expect(input.value).to.equal(draft);
          expect(appliedColor(el)).to.equal(previous);
          expect(commits).to.deep.equal([]);
          expect(input.getAttribute('aria-invalid')).to.equal('true');
          const error = field.querySelector('[role="alert"]');
          expect(error?.textContent).to.equal('Localized HEX error');
          expect(error.slot).to.equal('negative-help-text');
          expect(input.getAttribute('aria-describedby')).to.be.a('string').and.not.equal('');
          await type('0f0');
          await sendKeys({ press: 'Enter' });
          await settle();
          await blur();
          expect(input.value).to.equal('#00FF00');
          expect(appliedColor(el)).to.equal('#00FF00');
          expect(input.getAttribute('aria-invalid')).to.not.equal('true');
          expect(field.querySelector('[role="alert"]')).to.equal(null);
          expect(commits).to.deep.equal(['#00FF00']);
        });
      });
    });

    ['abcdef00', '#abcdef00'].forEach((draft) => {
      it(`does not truncate an unsupported alpha paste (${draft}) into a valid color`, async () => {
        const previous = appliedColor(el);
        await paste(draft);
        expect(input.value.replace(/^#/, '')).to.equal(draft.replace(/^#/, ''));
        await blur();
        expect(appliedColor(el)).to.equal(previous);
        expect(commits).to.deep.equal([]);
        expect(input.getAttribute('aria-invalid')).to.equal('true');
      });
    });
  });
}
