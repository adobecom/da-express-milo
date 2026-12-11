import { LitElement, html, nothing } from '../../../../libs/deps/lit-all.min.js';
import { style } from './styles.css.js';
import {
  hexToRGB,
  rgbToHSB,
  hsbToRGB,
  hsbToHEX,
} from '../../../../libs/color-components/utils/ColorConversions.js';
import { loadSwatch, loadMenu, loadTextfield } from '../../spectrum/load-spectrum.js';
import { trapFocus, disableBackgroundScroll, restoreBackgroundScroll } from '../../spectrum/utils/a11y.js';
import { DEFAULT_PLACEHOLDERS as COLOR_EDIT_DEFAULTS } from '../../i18n/loadColorEditPlaceholders.js';
import { DEFAULT_PLACEHOLDERS as BASE_COLOR_DEFAULTS } from '../../i18n/loadBaseColorPlaceholders.js';
import { normalizeHex } from '../../utils/utilities.js';
import { pasteHex, HEX_INPUT_PATTERN } from '../../utils/hexInput.js';
import '../base-color/index.js';

const COLOR_MODES = ['HEX', 'RGB', 'HSB', 'Lab'];

class ColorEdit extends LitElement {
  static get styles() {
    return [style];
  }

  static get properties() {
    return {
      palette: { type: Array },
      selectedIndex: { type: Number, attribute: 'selected-index' },
      colorMode: { type: String, attribute: 'color-mode' },
      showPalette: { type: Boolean, attribute: 'show-palette' },
      strings: { type: Object },
      baseColorStrings: { type: Object, attribute: false },
      mobile: { type: Boolean, reflect: true },
      open: { type: Boolean, reflect: true },
      _hue: { type: Number, state: true },
      _saturation: { type: Number, state: true },
      _brightness: { type: Number, state: true },
      _modeMenuOpen: { type: Boolean, state: true },
      _liveRegionText: { type: String, state: true },
      _hexError: { type: Boolean, state: true },
    };
  }

  constructor() {
    super();
    this.palette = [];
    this.selectedIndex = 0;
    this.colorMode = 'HEX';
    this.showPalette = true;
    this.strings = COLOR_EDIT_DEFAULTS;
    this.baseColorStrings = null;
    this.mobile = false;
    this.open = false;
    this._hue = 0;
    this._saturation = 100;
    this._brightness = 100;
    this._modeMenuOpen = false;
    this._liveRegionText = '';
    this._hexError = false;
  }

  get _rgb() {
    return hsbToRGB(this._hue / 360, this._saturation / 100, this._brightness / 100);
  }

  get _hex() {
    return hsbToHEX(this._hue / 360, this._saturation / 100, this._brightness / 100);
  }

  connectedCallback() {
    super.connectedCallback();
    loadSwatch();
    this._menuLoadPromise = loadMenu();
    loadTextfield();
    this._closeMenuOnOutsideClick = (e) => {
      if (this._modeMenuOpen && !e.composedPath().includes(this.shadowRoot.querySelector('.ce-mode-wrap'))) {
        this._modeMenuOpen = false;
      }
    };
    this._closeMenuOnEscape = (e) => {
      if (this._modeMenuOpen && e.key === 'Escape') {
        this._modeMenuOpen = false;
        this.shadowRoot.querySelector('button.ce-mode-trigger')?.focus();
      }
    };
    document.addEventListener('click', this._closeMenuOnOutsideClick);
    document.addEventListener('keydown', this._closeMenuOnEscape);
  }

  disconnectedCallback() {
    if (this.open && this.mobile) restoreBackgroundScroll();
    this._focusTrap?.release();
    this._focusTrap = null;
    clearTimeout(this._hideFallbackTimer);
    this._hideFallbackTimer = null;
    clearTimeout(this._announceTimer);
    this._announceTimer = null;
    this._dragAbortController?.abort();
    this._dragAbortController = null;
    document.removeEventListener('click', this._closeMenuOnOutsideClick);
    document.removeEventListener('keydown', this._closeMenuOnEscape);
    super.disconnectedCallback();
  }

  willUpdate(changed) {
    if (changed.has('palette') || changed.has('selectedIndex')) {
      this._syncFromPalette();
    }
  }

  _syncFromPalette() {
    const hex = this.palette?.[this.selectedIndex];
    if (!hex) return;
    const rgb = hexToRGB(hex);
    if (!rgb) return;
    const hsb = rgbToHSB(rgb.red / 255, rgb.green / 255, rgb.blue / 255);
    this._hue = hsb.hue;
    this._saturation = hsb.saturation;
    this._brightness = hsb.brightness;
  }

  _emitColorChange() {
    const rgb = this._rgb;
    this.dispatchEvent(new CustomEvent('color-change', {
      bubbles: true,
      composed: true,
      detail: {
        hex: this._hex,
        rgb,
        index: this.selectedIndex,
        hue: this._hue,
        saturation: this._saturation,
        brightness: this._brightness,
      },
    }));
  }

  _emitColorChangeEnd() {
    this.dispatchEvent(new CustomEvent('color-change-end', {
      bubbles: true,
      composed: true,
      detail: {
        hex: this._hex,
        index: this.selectedIndex,
        hue: this._hue,
        saturation: this._saturation,
        brightness: this._brightness,
      },
    }));
  }

  _announceColorChange() {
    clearTimeout(this._announceTimer);
    this._announceTimer = setTimeout(() => {
      const rgb = this._rgb;
      const s = this.strings || COLOR_EDIT_DEFAULTS;
      const hexTpl = s.liveAnnouncementHex || COLOR_EDIT_DEFAULTS.liveAnnouncementHex;
      const rgbTpl = s.liveAnnouncementRgb || COLOR_EDIT_DEFAULTS.liveAnnouncementRgb;
      this._liveRegionText = this.colorMode === 'HEX'
        ? hexTpl.replace('{hex}', this._hex)
        : rgbTpl
            .replace('{red}', String(Math.round(rgb.red)))
            .replace('{green}', String(Math.round(rgb.green)))
            .replace('{blue}', String(Math.round(rgb.blue)));
    }, 500);
  }

  _onSwatchClick(index) {
    if (index === this.selectedIndex) return;
    this.selectedIndex = index;
    this._syncFromPalette();
    this.shadowRoot.querySelector('base-color')?.resetOriginalColor();
    this.dispatchEvent(new CustomEvent('swatch-select', {
      bubbles: true,
      composed: true,
      detail: { index },
    }));
  }

  _onModeSelect(mode) {
    this.colorMode = mode;
    this._modeMenuOpen = false;
    this.dispatchEvent(new CustomEvent('mode-change', {
      bubbles: true,
      composed: true,
      detail: { mode },
    }));
  }

  _onModeMenuChange(e) {
    const mode = e.target?.value;
    if (mode && COLOR_MODES.includes(mode)) {
      this._onModeSelect(mode);
    }
  }

  async _toggleModeMenu() {
    this._modeMenuOpen = !this._modeMenuOpen;
    if (this._modeMenuOpen) {
      try {
        await this._menuLoadPromise;
      } catch { /* proceed even if menu components failed to load */ }
      if (!this._modeMenuOpen) return;
      await this.updateComplete;
      this.shadowRoot.querySelector('#ce-mode-menu')?.focus();
    }
  }

  _onModeMenuKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      this._modeMenuOpen = false;
      this.shadowRoot.querySelector('.ce-mode-trigger')?.focus();
    }
  }

  // --- Bottom sheet ---

  show() {
    this._previouslyFocused = document.activeElement;
    this.open = true;
    if (this.mobile) disableBackgroundScroll();
    return this.updateComplete.then(() => {
      const container = this.shadowRoot.querySelector('.ce-sheet') || this.shadowRoot.querySelector('.color-edit-panel');
      if (!container) return;
      this._focusTrap = trapFocus(container);
      container.focus();
    });
  }

  async focusInput() {
    await this.updateComplete;
    await customElements.whenDefined('sp-textfield');
    const hexField = this.shadowRoot?.querySelector('.ce-hex-field');
    if (!hexField) return;
    await hexField.updateComplete;
    requestAnimationFrame(() => {
      const input = hexField.focusElement || hexField.shadowRoot?.querySelector('input');
      if (input) {
        input.focus();
        input.select();
      }
    });
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    if (this.mobile) restoreBackgroundScroll();
    this._focusTrap?.release();
    this._focusTrap = null;

    const sheet = this.shadowRoot.querySelector('.ce-sheet');
    let called = false;
    const done = () => {
      if (called) return;
      called = true;
      clearTimeout(this._hideFallbackTimer);
      this._hideFallbackTimer = null;
      this.dispatchEvent(new CustomEvent('panel-close', { bubbles: true, composed: true }));
      if (this._previouslyFocused) {
        this._previouslyFocused.focus();
        this._previouslyFocused = null;
      }
    };

    if (sheet) {
      sheet.addEventListener('transitionend', done, { once: true });
      this._hideFallbackTimer = setTimeout(done, 350);
    } else {
      done();
    }
  }

  _onOverlayClick(e) {
    if (e.target === e.currentTarget) this.hide();
  }

  _onSheetKeyDown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.hide();
    }
  }

  _onSheetDragStart(e) {
    const startY = e.touches?.[0]?.clientY ?? e.clientY;
    const sheet = this.shadowRoot.querySelector('.ce-sheet');
    if (!sheet) return;

    this._dragAbortController?.abort();
    this._dragAbortController = new AbortController();
    const { signal } = this._dragAbortController;

    const move = (ev) => {
      const currentY = ev.touches?.[0]?.clientY ?? ev.clientY;
      const delta = currentY - startY;
      if (delta > 0) sheet.style.transform = `translateY(${delta}px)`;
    };

    const up = (ev) => {
      const endY = ev.changedTouches?.[0]?.clientY ?? ev.clientY;
      sheet.style.transform = '';
      if (endY - startY > 100) this.hide();
      this._dragAbortController?.abort();
      this._dragAbortController = null;
    };

    window.addEventListener('touchmove', move, { passive: true, signal });
    window.addEventListener('touchend', up, { signal });
    window.addEventListener('mousemove', move, { signal });
    window.addEventListener('mouseup', up, { signal });
  }

  // --- Templates ---

  _renderDragHandle() {
    if (!this.mobile) return nothing;
    return html`
      <div
        class="ce-drag-handle"
        aria-hidden="true"
        @touchstart=${this._onSheetDragStart}
        @mousedown=${this._onSheetDragStart}
      >
        <div class="ce-drag-pill"></div>
      </div>
    `;
  }

  _renderHeader() {
    const s = this.strings;
    return html`
      <div class="ce-header">
        <span class="ce-title">${s.title}</span>
        <div class="ce-mode-wrap">
          <button
            type="button"
            class="ce-mode-trigger"
            @click=${this._toggleModeMenu}
            aria-label="${s.modeLabel}, ${this.colorMode}"
            aria-haspopup="listbox"
            aria-expanded=${this._modeMenuOpen}
            aria-controls=${this._modeMenuOpen ? 'ce-mode-menu' : nothing}
          >
            <span class="ce-mode-label">${this.colorMode}</span>
            <span class="ce-mode-chevron"><img src="/express/code/icons/S2_Icon_ChevronDown_20_N.svg" alt="" width="14" height="14" aria-hidden="true" /></span>
          </button>
          ${this._modeMenuOpen ? html`
            <sp-theme system="spectrum-two" color="light" scale="medium">
              <sp-menu
                id="ce-mode-menu"
                role="listbox"
                selects="single"
                size="s"
                label="${s.modeLabel}"
                @change=${this._onModeMenuChange}
                @keydown=${this._onModeMenuKeyDown}
              >
                ${COLOR_MODES.map((m) => html`
                  <sp-menu-item
                    value=${m}
                    ?selected=${m === this.colorMode}
                  >${m}</sp-menu-item>
                `)}
              </sp-menu>
            </sp-theme>
          ` : nothing}
        </div>
      </div>
    `;
  }

  _renderPaletteSwatches() {
    if (!this.showPalette || !this.palette?.length) return nothing;
    const s = this.strings;
    return html`
      <div class="ce-palette-section">
        <span class="ce-palette-label">${s.paletteColors}</span>
        <sp-theme system="spectrum-two" color="light" scale="medium">
          <div
            role="listbox"
            aria-label="${s.paletteColors}"
            @keydown=${this._onSwatchGroupKeyDown}
          >
            <sp-swatch-group
              size="s"
              cornerRadius="partial"
            >
              ${this.palette.map((hex, i) => {
                const validHex = hex.startsWith('#') ? hex : `#${hex}`;
                return html`
                  <sp-swatch
                    role="option"
                    border="light"
                    cornerRounding="partial"
                    color=${validHex}
                    value=${String(i)}
                    ?selected=${i === this.selectedIndex}
                    aria-selected=${i === this.selectedIndex ? 'true' : 'false'}
                    tabindex=${i === this.selectedIndex ? '0' : '-1'}
                    @click=${() => this._onSwatchClick(i)}
                    aria-label=${validHex}
                  ></sp-swatch>
                `;
              })}
            </sp-swatch-group>
          </div>
        </sp-theme>
      </div>
    `;
  }

  _onSwatchGroupKeyDown(e) {
    const swatches = [...this.shadowRoot.querySelectorAll('sp-swatch')];
    if (!swatches.length) return;
    const idx = swatches.indexOf(e.target);
    if (idx === -1) return;

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this._onSwatchClick(idx);
      return;
    }

    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      next = (idx + 1) % swatches.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      next = (idx - 1 + swatches.length) % swatches.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      next = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      next = swatches.length - 1;
    }

    if (next !== -1) {
      swatches[idx].setAttribute('tabindex', '-1');
      swatches[next].setAttribute('tabindex', '0');
      swatches[next].focus();
    }
  }

  _onBaseColorChange(e) {
    e.stopPropagation();
    this._hexDraft = null;
    this._hexError = false;
    const { hue, saturation, brightness } = e.detail;
    this._hue = hue;
    this._saturation = saturation;
    this._brightness = brightness;
    if (this.palette?.length) {
      const newPalette = [...this.palette];
      newPalette[this.selectedIndex] = this._hex;
      this.palette = newPalette;
    }
    this._emitColorChange();
  }

  _onHexInput(e) {
    const field = e.target;
    const value = field.value;

    const hex = normalizeHex(value);
    if (hex) {
      this._hexError = false;
      const rgb = hexToRGB(hex);
      if (!rgb) return;
      const hsb = rgbToHSB(rgb.red / 255, rgb.green / 255, rgb.blue / 255);
      this._hue = hsb.hue;
      this._saturation = hsb.saturation;
      this._brightness = hsb.brightness;
      if (this.palette?.length) {
        const newPalette = [...this.palette];
        newPalette[this.selectedIndex] = this._hex;
        this.palette = newPalette;
      }
    }
    this._hexDraft = { value, hex: this._hex };
    if (hex) {
      this._emitColorChange();
      this._announceColorChange();
    }
    this.requestUpdate();
  }

  _onHexPaste(e) {
    pasteHex(e);
  }

  _onHexKeydown(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    this._onHexCommit(e);
  }

  _onHexCommit(e) {
    const field = e.target;
    if (!this._hexDraft && field.value === this._hex) return;
    const hex = normalizeHex(field.value);
    if (!hex) {
      this._hexError = true;
    } else {
      if (this._hex !== hex) this._onHexInput(e);
      this._hexDraft = null;
      this._hexError = false;
      field.value = hex;
      this._emitColorChangeEnd();
    }
    this.requestUpdate();
  }

  _renderHexInput() {
    const s = this.strings;
    return html`
      <div class="ce-hex-section">
        <span class="ce-hex-label">${s.hexLabel}</span>
        <sp-textfield
          class="ce-hex-field"
          size="m"
          .value=${this._hexDraft?.hex === this._hex ? this._hexDraft.value : this._hex}
          pattern=${HEX_INPUT_PATTERN}
          required
          ?invalid=${this._hexError}
          label="${s.hexFieldLabel}"
          label-visibility="none"
          @input=${this._onHexInput}
          @paste=${this._onHexPaste}
          @change=${this._onHexCommit}
          @focusout=${this._onHexCommit}
          @keydown=${this._onHexKeydown}
        >${this._hexError ? html`<span slot="negative-help-text" role="alert">${this.baseColorStrings?.hexError || BASE_COLOR_DEFAULTS.hexError}</span>` : nothing}</sp-textfield>
      </div>
    `;
  }

  _renderPanel() {
    const isHexMode = this.colorMode === 'HEX';

    return html`
      ${this._renderDragHandle()}
      <div class="color-edit-panel" tabindex="-1">
        <div class="ce-title-dropdown-colors">
          ${this._renderHeader()}
          ${this._renderPaletteSwatches()}
        </div>
        ${isHexMode ? this._renderHexInput() : nothing}
        <base-color
          color=${this._hex}
          color-mode=${this.colorMode}
          .showHeader=${false}
          .showBrightnessControl=${isHexMode}
          .strings=${this.baseColorStrings || nothing}
          @color-change=${this._onBaseColorChange}
        ></base-color>
        <div class="ce-sr-only" role="status" aria-live="polite" aria-atomic="true">${this._liveRegionText}</div>
      </div>
    `;
  }

  render() {
    if (this.mobile) {
      return html`
        <sp-theme system="spectrum-two" color="light" scale="medium">
          <div class="ce-overlay ${this.open ? 'open' : ''}" @click=${this._onOverlayClick}>
            <div
              class="ce-sheet ${this.open ? 'open' : ''}"
              role="dialog"
              aria-modal="true"
              aria-label="${this.strings.dialogAria}"
              tabindex="-1"
              @keydown=${this._onSheetKeyDown}
            >
              ${this._renderPanel()}
            </div>
          </div>
        </sp-theme>
      `;
    }
    return html`
      <sp-theme system="spectrum-two" color="light" scale="medium">
        ${this._renderPanel()}
      </sp-theme>
    `;
  }
}

customElements.define('color-edit', ColorEdit);

export default ColorEdit;
