// Remove a single hash from pasted HEX fragments without losing the selection.
export function pasteHex(e) {
  const pasted = e.clipboardData?.getData('text') || '';
  const trimmed = pasted.trim();
  if (!/^#[0-9a-f]+$/i.test(trimmed)) return;
  const input = e.composedPath().find((el) => el instanceof HTMLInputElement);
  if (!input) return;
  e.preventDefault();
  const text = trimmed.slice(1);
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.setRangeText(text, start, end, 'end');
  input.dispatchEvent(new InputEvent('input', {
    bubbles: true,
    composed: true,
    inputType: 'insertFromPaste',
    data: text,
  }));
}

export const HEX_INPUT_PATTERN = '\\s*#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\s*';
