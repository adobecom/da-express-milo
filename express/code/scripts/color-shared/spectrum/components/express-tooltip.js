/**
 * Express Tooltip — Wrapper for Spectrum Web Components <sp-tooltip>
 *
 * Attaches an accessible tooltip to a target element using hover + focus
 * triggers, with Express styling and proper ARIA linking.
 *
 * Usage:
 *   import { createExpressTooltip } from '../spectrum/components/express-tooltip.js';
 *
 *   const tip = await createExpressTooltip({
 *     targetEl: myButton,
 *     content: 'Helpful description',
 *     placement: 'top',
 *   });
 *   // tooltip is automatically attached — call tip.destroy() to remove
 */

import { loadTooltip } from '../load-spectrum.js';
import { waitForComponents } from '../registry.js';
import { createThemeWrapper } from '../utils/theme.js';
import { ariaDescribedBy } from '../utils/a11y.js';
import { loadOverrideStyles } from './style-loader.js';

const STYLES_PATH = '/express/code/scripts/color-shared/spectrum/styles/tooltip.css';

/**
 * Create an Express tooltip attached to a target element.
 *
 * @param {Object}      config
 * @param {HTMLElement}  config.targetEl   — element the tooltip describes
 * @param {string}       config.content    — tooltip text
 * @param {'top'|'bottom'|'left'|'right'} [config.placement='top']
 * @param {number}       [config.delay=300] — show delay in ms
 * @param {string}       [config.descriptionPrefix] — screen-reader-only text read before the
 *   tooltip content in the target's description (e.g. "Tooltip")
 * @returns {Promise<{element: HTMLElement, setContent: (s:string)=>void, destroy: ()=>void}>}
 */
export async function createExpressTooltip(config) {
  const {
    targetEl,
    content,
    placement = 'top',
    delay = 300,
    disableAria = false,
    preserveLineBreaks = false,
    dismissOnActivate = false,
    descriptionPrefix = '',
  } = config;

  await loadTooltip();
  await loadOverrideStyles('tooltip', STYLES_PATH);
  await waitForComponents(['sp-tooltip', 'sp-overlay']);

  const isTouchDevice = window.matchMedia?.('(hover: none)')?.matches ?? false;

  const theme = createThemeWrapper();
  const tooltip = document.createElement('sp-tooltip');
  tooltip.setAttribute('placement', placement);
  tooltip.setAttribute('self-managed', '');
  let preserveLineBreaksNode = null;
  if (preserveLineBreaks) {
    preserveLineBreaksNode = document.createElement('span');
    preserveLineBreaksNode.style.whiteSpace = 'pre-line';
    preserveLineBreaksNode.textContent = content;
    tooltip.replaceChildren(preserveLineBreaksNode);
  } else {
    tooltip.textContent = content;
  }
  if (preserveLineBreaks) {
    tooltip.setAttribute('data-preserve-line-breaks', 'true');
  }

  theme.appendChild(tooltip);

  Object.assign(theme.style, {
    position: 'absolute',
    width: '0',
    height: '0',
    overflow: 'hidden',
  });

  document.body.appendChild(theme);
  await tooltip.updateComplete;
  const overlay = tooltip.shadowRoot?.querySelector('sp-overlay');
  if (!overlay) {
    theme.remove();
    throw new Error('Unable to initialize Spectrum tooltip overlay');
  }
  // The wrapper owns hover/focus timing; Spectrum only positions the overlay.
  overlay.triggerInteraction = undefined;
  overlay.triggerElement = targetEl;

  let prefixLink = null;
  if (!disableAria && descriptionPrefix) {
    const prefix = document.createElement('span');
    prefix.hidden = true;
    prefix.textContent = descriptionPrefix;
    theme.appendChild(prefix);
    prefixLink = ariaDescribedBy(targetEl, prefix);
  }
  const ariaLink = disableAria ? null : ariaDescribedBy(targetEl, tooltip);

  const controller = new AbortController();
  const { signal } = controller;
  let showTimer = null;
  let visible = false;
  let removeOutsideClickHandler = null;
  let guardObserver = null;

  function clearGuard() {
    if (guardObserver) {
      guardObserver.disconnect();
      guardObserver = null;
    }
  }

  function hide() {
    clearTimeout(showTimer);
    clearGuard();
    tooltip.removeAttribute('open');
    visible = false;
    removeOutsideClickHandler?.();
    removeOutsideClickHandler = null;
  }

  // Don't show while the trigger's popover is open so the tooltip never
  // overlaps the menu it just launched.
  const popoverOpen = () => targetEl.getAttribute('aria-expanded') === 'true';

  function open() {
    // Spectrum re-infers its trigger when the theme is reparented.
    overlay.triggerElement = targetEl;
    tooltip.setAttribute('open', '');
    visible = true;
    // A quick reopen can retain coordinates from the previous closing transition.
    overlay.placementController.resetOverlayPosition();
  }

  function show() {
    if (popoverOpen()) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      if (popoverOpen()) return;
      open();
    }, delay);
  }

  if (isTouchDevice && !dismissOnActivate) {
    const blockTouchPointer = (e) => {
      if (e.pointerType === 'touch') e.stopImmediatePropagation();
    };
    targetEl.addEventListener('pointerenter', blockTouchPointer, { capture: true, signal });
    targetEl.addEventListener('pointerleave', blockTouchPointer, { capture: true, signal });

    const toggleTouch = () => {
      if (visible) {
        hide();
        return;
      }
      clearGuard();
      open();

      // Spectrum's self-managed sp-overlay responds to the iOS-synthesized
      // pointerleave/focus events that trail a tap and removes `open` before
      // the user can read the tooltip. Guard against this for a short window:
      // any external removal of `open` within GUARD_MS is immediately reversed.
      // The guard is cleared by hide() so intentional closes are unaffected.
      const GUARD_MS = 400;
      const guardedAt = Date.now();
      guardObserver = new MutationObserver(() => {
        if (!visible || Date.now() - guardedAt >= GUARD_MS) {
          clearGuard();
          return;
        }
        tooltip.setAttribute('open', '');
      });
      guardObserver.observe(tooltip, { attributes: true, attributeFilter: ['open'] });
      setTimeout(clearGuard, GUARD_MS);

      setTimeout(() => {
        const outsideHandler = (evt) => {
          const path = evt.composedPath?.() || [];
          if (!path.includes(targetEl) && !path.includes(theme)) {
            hide();
          }
        };
        document.addEventListener('click', outsideHandler, true);
        removeOutsideClickHandler = () => document.removeEventListener('click', outsideHandler, true);
      }, 0);
    };
    targetEl.addEventListener('click', toggleTouch, { signal });
  } else if (!isTouchDevice) {
    targetEl.addEventListener('pointerenter', show, { signal });
    targetEl.addEventListener('pointerleave', hide, { signal });
  }

  // Action triggers (buttons that run a command or open a popover) hide the
  // tooltip on activation: on touch this prevents the tap-shown tooltip from
  // lingering, and everywhere it clears the tooltip before its popover appears.
  if (dismissOnActivate) {
    targetEl.addEventListener('click', hide, { signal });
  }

  // Touch devices can also have keyboards; pointer focus must not preempt tap toggling.
  targetEl.addEventListener('focusin', () => {
    if (targetEl.matches(':focus-visible')) show();
  }, { signal });
  targetEl.addEventListener('focusout', hide, { signal });

  targetEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && visible) hide();
  }, { signal });

  return {
    element: theme,

    hide,

    setContent(text) {
      if (preserveLineBreaksNode) {
        preserveLineBreaksNode.textContent = text;
      } else {
        tooltip.textContent = text;
      }
    },

    destroy() {
      controller.abort();
      clearTimeout(showTimer);
      clearGuard();
      removeOutsideClickHandler?.();
      ariaLink?.release();
      prefixLink?.release();
      theme.remove();
    },
  };
}
