import { createTag, createSecureUid } from '../../scripts/utils.js';
import { createColorStrip } from '../../scripts/color-shared/toolbar/colorStrip.js';
import loadMiloStyle from '../../scripts/color-shared/utils/loadMiloStyle.js';

const STRIP_DEFAULTS = {
  swatchLabel: 'Color {index}: {hex}',
  swatchStripLabel: '{count} colors in {type}',
};

const NAVIGATION_KEYS = new Set(['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

// Modal styles live in their own sheet so the block only pays for them once the
// user actually opens the modal (see SHARED-COMPONENT-GUIDANCE.md, loadStyle pattern).
const STYLE_PATH = 'blocks/color-wheel/color-harmony-modal.css';
let stylesLoadPromise = null;

export function ensureHarmonyModalStyles() {
  if (!stylesLoadPromise) {
    stylesLoadPromise = loadMiloStyle(STYLE_PATH).catch((error) => {
      stylesLoadPromise = null;
      window.lana?.log(`Failed to load color harmony modal styles: ${error?.message}`, {
        tags: 'color-wheel,harmony-modal',
        severity: 'error',
      });
    });
  }
  return stylesLoadPromise;
}

// Always English (from the rule value, not the localized label): apply-harmony:split-complementary
function getApplyHarmonyLinkName(value) {
  const name = String(value ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return `apply-harmony:${name}`;
}

function createPaletteSummary(colors = []) {
  const palette = createTag('span', {
    class: 'color-harmony-card-palette',
    'aria-hidden': 'true',
  });
  colors.forEach((color) => {
    const swatch = createTag('span', { class: 'color-harmony-card-palette-swatch' });
    swatch.style.backgroundColor = color;
    palette.appendChild(swatch);
  });
  return palette;
}

function createHarmonyModalContent({
  rules = [],
  selectedValue,
  paletteColors = [],
  strings = {},
  onConfirm = () => {},
} = {}) {
  const title = strings.title || 'Learn about color harmonies';
  const confirmLabel = strings.confirm || 'Apply harmony';
  const uid = createSecureUid('color-harmony-modal');
  const titleId = `${uid}-title`;
  const element = createTag('div', { class: 'color-harmony-modal' });
  const header = createTag('header', { class: 'color-harmony-modal-header' });
  const heading = createTag('h2', { id: titleId, class: 'color-harmony-modal-title' });
  heading.textContent = title;
  header.appendChild(heading);

  const cardsGrid = createTag('div', {
    class: 'color-harmony-modal-cards',
    role: 'radiogroup',
    'aria-labelledby': titleId,
  });
  const cards = [];
  const confirmButton = createTag('button', {
    type: 'button',
    class: 'color-harmony-modal-confirm',
  });
  let pendingValue = rules.some((rule) => rule.value === selectedValue)
    ? selectedValue
    : rules[0]?.value;

  const summary = createTag('div', {
    class: 'color-harmony-modal-summary',
    'aria-live': 'polite',
    'aria-atomic': 'true',
  });
  const summaryImage = createTag('img', {
    class: 'color-harmony-modal-summary-image',
    alt: '',
    width: '32',
    height: '32',
  });
  const summaryName = createTag('strong', { class: 'color-harmony-modal-summary-name' });
  const paletteStrip = createTag('div', { class: 'color-harmony-modal-palette-strip' });
  paletteStrip.appendChild(createColorStrip(
    paletteColors,
    'palette',
    null,
    STRIP_DEFAULTS,
  ));
  summary.append(summaryImage, summaryName);

  function updateSummary(rule) {
    if (!rule) return;
    summaryImage.src = rule.summaryImageSrc || rule.imageSrc;
    summaryName.textContent = rule.label;
  }

  function updateConfiguredPalette(colors) {
    if (!Array.isArray(colors) || !colors.length) return;
    paletteStrip.replaceChildren(createColorStrip(
      colors,
      'palette',
      null,
      STRIP_DEFAULTS,
    ));
  }

  function selectRule(value, { focus = false } = {}) {
    const selectedRule = rules.find((rule) => rule.value === value);
    if (!selectedRule) return;
    pendingValue = value;
    confirmButton.setAttribute('daa-ll', getApplyHarmonyLinkName(value));
    cards.forEach((card) => {
      const selected = card.dataset.harmonyValue === value;
      card.setAttribute('aria-checked', String(selected));
      // Roving tabindex: only the selected card is in the tab sequence;
      // arrow keys move selection (and focus) between cards.
      card.setAttribute('tabindex', selected ? '0' : '-1');
    });
    updateSummary(selectedRule);
    updateConfiguredPalette(selectedRule.previewColors);
    if (focus) cards.find((card) => card.dataset.harmonyValue === value)?.focus();
  }

  rules.forEach((rule) => {
    const card = createTag('button', {
      type: 'button',
      class: 'color-harmony-card',
      role: 'radio',
      'aria-checked': 'false',
      'data-harmony-value': rule.value,
      tabindex: '-1',
    });
    const image = createTag('img', {
      class: 'color-harmony-card-image',
      src: rule.imageSrc,
      alt: '',
      width: '120',
      height: '120',
      loading: 'lazy',
      decoding: 'async',
    });
    const content = createTag('span', { class: 'color-harmony-card-content' });
    const text = createTag('span', { class: 'color-harmony-card-text' });
    const name = createTag('strong', { class: 'color-harmony-card-title' });
    const description = createTag('span', { class: 'color-harmony-card-description' });
    name.textContent = rule.label;
    description.textContent = rule.description;
    text.append(name, description);
    content.append(text, createPaletteSummary(rule.previewColors));
    card.append(image, content);

    card.addEventListener('click', () => selectRule(rule.value));
    card.addEventListener('keydown', (event) => {
      if (!NAVIGATION_KEYS.has(event.key)) return;
      event.preventDefault();
      const index = cards.indexOf(card);
      let nextIndex = index;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (index + 1) % cards.length;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (index - 1 + cards.length) % cards.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = cards.length - 1;
      }
      selectRule(cards[nextIndex].dataset.harmonyValue, { focus: true });
    });

    cards.push(card);
    cardsGrid.appendChild(card);
  });

  const footer = createTag('footer', { class: 'color-harmony-modal-footer' });
  const footerContent = createTag('div', { class: 'color-harmony-modal-footer-content' });
  confirmButton.textContent = confirmLabel;
  confirmButton.setAttribute('daa-ll', getApplyHarmonyLinkName(pendingValue));
  confirmButton.addEventListener('click', () => {
    if (pendingValue) onConfirm(pendingValue);
  });
  footerContent.append(summary, confirmButton);
  footer.append(paletteStrip, footerContent);
  element.append(header, cardsGrid, footer);
  selectRule(pendingValue);

  return {
    element,
    getSelectedValue: () => pendingValue,
  };
}

export default createHarmonyModalContent;
