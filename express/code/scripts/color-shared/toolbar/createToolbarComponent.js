import { announceToScreenReader } from '../spectrum/index.js';
import {
  isMobileViewport, buildPaletteEditUrl, createColorPaletteParamApi,
  decorateAnalyticsAttributes, trackColorExport,
} from '../utils/utilities.js';
import { showExpressToast } from '../spectrum/components/express-toast.js';
import { createExpressTooltip } from '../spectrum/components/express-tooltip.js';
import { createIconButton, createSpectrumIcon } from '../utils/icons.js';
import { createEventBus } from '../utils/createEventBus.js';
import { createTag, getLibs, getMetadata } from '../../utils.js';
import { loadButton, loadActionButton, loadTooltip, loadMenu } from '../spectrum/load-spectrum.js';
import { createThemeWrapper } from '../spectrum/utils/theme.js';
import { createLibraryAccessibilityMenu } from '../components/libraries/createLibraryAccessibilityMenu.js';
import { createLibraryDownloadMenu } from '../components/libraries/createLibraryDownloadMenu.js';
import { createLibraryCardActionMenu } from '../components/libraries/createLibraryCardActionMenu.js';
import { isIOSDevice } from '../components/libraries/libraryDownloadUtils.js';
import { createColorStrip } from './colorStrip.js';
import { paletteToThemeData } from '../../../libs/services/providers/transforms.js';
import { serviceManager } from '../../../libs/services/core/ServiceManager.js';
import { triggerSignInFlow, ensureIms, waitForSignedInUser } from '../../../libs/services/middlewares/auth.middleware.js';

function interpolate(tpl, vars) {
  return Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), tpl);
}

const TOOLBAR_DEFAULTS = {
  sharedSuccessfully: 'Shared successfully',
  copiedToClipboard: 'Copied to clipboard',
  downloadStarted: 'Download started',
  edit: 'Edit',
  share: 'Share',
  download: 'Download',
  saveToLibrary: 'Save to library',
  swatchLabel: 'Color {index}: {hex}',
  swatchStripLabel: '{count} colors in {type}',
  gradientLabel: 'Gradient: {stops}',
  editPalette: 'Edit this color palette',
  sharePalette: 'Share this color palette',
  downloadPalette: 'Download this color palette',
  savePalette: 'Save this palette to your Library',
  toolbarLabel: '{type} toolbar',
  paletteName: 'Palette name',
  paletteNamePlaceholder: 'My Color Theme',
  ctaText: 'Create with my color palette',
  ctaBaseUrl: 'https://adobesparkpost.app.link/color-palette',
  shareText: 'Check out this color palette on Adobe.com',
  urlCopiedToClipboard: 'URL copied to clipboard',
  shareFailed: 'Unable to share. Please try again.',
  networkError: 'Network request failed. Check your connection or try again.',
  editTheme: 'Edit theme',
  editThemeAria: 'Edit this color theme',
  saveChanges: 'Save changes',
  saveChangesAria: 'Save changes to this theme',
  deleteTheme: 'Delete',
  deleteThemeAria: 'Delete this theme',
  saveChangesSuccess: 'Changes saved',
  saveChangesFailed: 'Unable to save changes. Please try again.',
  saving: 'Saving\u2026',
  downloadAsFormat: 'Download as {format}',
  downloadFailed: 'Download failed. Please try again.',
};

let toolbarInstanceCounter = 0;

/* ── Default Handlers ────────────────────────────────────────── */

async function handleShare({ name, colors }, t) {
  const url = new URL(window.location.href);
  const { setOnUrl } = createColorPaletteParamApi();
  setOnUrl(url, colors, { name });
  const shareUrl = url.toString();

  try {
    await navigator.share({ title: name, url: shareUrl });
    trackColorExport('share');
    announceToScreenReader(t.sharedSuccessfully);
    showExpressToast({ message: t.sharedSuccessfully, variant: 'positive' });
    return;
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    trackColorExport('share');
    announceToScreenReader(t.urlCopiedToClipboard);
    showExpressToast({ message: t.urlCopiedToClipboard, variant: 'positive' });
  } catch (err) {
    window.lana?.log(`Share/clipboard failed: ${err.message}`, {
      tags: 'color-floating-toolbar,share',
      severity: 'error',
    });
    announceToScreenReader(t.shareFailed);
    showExpressToast({ message: t.shareFailed, variant: 'negative' });
  }
}

// const COLOR_PALETTE_TEMPLATE_ID = 'urn:aaid:sc:VA6C2:60d17865-6817-5343-84db-34219e8ec3a4';

function getStageBaseUrl(base) {
  if (!base) return 'https://stage.projectx.corp.adobe.com/new';
  try {
    const { hostname } = new URL(base);
    const isAllowed = hostname === 'stage.projectx.corp.adobe.com'
      || hostname.endsWith('.prenv.projectx.corp.adobe.com');
    return isAllowed ? base : 'https://stage.projectx.corp.adobe.com/new';
  } catch {
    return 'https://stage.projectx.corp.adobe.com/new';
  }
}

async function checkIsSignedIn() {
  try {
    const ims = await ensureIms();
    return ims.isSignedInUser();
  } catch {
    return false;
  }
}

async function buildExpressUrl({ id, name, colors }, prodBaseUrl) {
  const { getTrackingAppendedURL } = await import('../../branchlinks.js');

  const params = new URLSearchParams(window.location.search);
  const baseUrl = params.get('hzenv') === 'stage'
    ? getStageBaseUrl(params.get('base'))
    : prodBaseUrl;
  const url = new URL(await getTrackingAppendedURL(baseUrl, {
    placement: 'color-explorer',
    isSearchOverride: true,
  }));

  const colorPaletteData = { id, colors };
  if (name) colorPaletteData.name = name;

  url.searchParams.set('colorPalette', JSON.stringify(colorPaletteData));
  url.searchParams.set('referrer', 'express-colors');
  url.searchParams.set('entryPoint', 'color-explorer');
  url.searchParams.set('feature-enable', 'colors-product-entry');
  url.searchParams.set('category', 'yourStuff');

  return url.toString();
}

async function openInExpress(palette, prodBaseUrl) {
  window.open(await buildExpressUrl(palette, prodBaseUrl), '_blank', 'noopener noreferrer');
}

async function handleOpenInExpress({ id, name, colors }, prodBaseUrl, inModal) {
  const isSignedIn = await checkIsSignedIn();
  if (!isSignedIn) {
    const { setSusiColorRedirect } = await import('../utils/susiRedirect.js');
    setSusiColorRedirect(await buildExpressUrl({ id, name, colors }, prodBaseUrl));
    const susiTarget = inModal ? null : getMetadata('color-palette-susi-target');
    await triggerSignInFlow(susiTarget ? { susiTarget } : {});
    return;
  }

  await openInExpress({ id, name, colors }, prodBaseUrl);
}

// `format` is the fixed technical acronym shown in the menu (ASE/JPEG/PNG/SVG)
// — not translated. Only the surrounding "Download as {format}" template
// (t.downloadAsFormat) is localized.
const PALETTE_DOWNLOAD_FORMATS = [
  { value: 'ase', method: 'downloadASE', format: 'ASE' },
  { value: 'jpeg', method: 'downloadJPEG', format: 'JPEG' },
];

const GRADIENT_DOWNLOAD_FORMATS = [
  { value: 'jpeg', method: 'downloadJPEG', format: 'JPEG' },
  { value: 'png', method: 'downloadPNG', format: 'PNG' },
  { value: 'svg', method: 'downloadSVG', format: 'SVG' },
];

/** Popover menu exposing every download format the DownloadProvider supports
 * for this content type, replacing the old single-format download button. */
function buildDownloadMenu(type, getPalette, t, onDownloaded) {
  const isGradient = type === 'gradient';
  let formats = isGradient ? GRADIENT_DOWNLOAD_FORMATS : PALETTE_DOWNLOAD_FORMATS;
  if (!isGradient && isIOSDevice()) formats = formats.filter((f) => f.value !== 'ase');

  const menu = createLibraryCardActionMenu({
    triggerIcon: 'sp-icon-download',
    triggerLabel: t.downloadPalette,
    tooltipLabel: t.download,
    items: formats.map((f) => ({
      value: f.value,
      label: interpolate(t.downloadAsFormat, { format: f.format }),
    })),
    onSelect: async (value, { closePopover }) => {
      const entry = formats.find((f) => f.value === value);
      try {
        const palette = getPalette();
        const themeData = {
          ...paletteToThemeData(palette),
          ...(isGradient ? { assetType: 'gradient' } : {}),
        };
        const downloadProvider = await serviceManager.getProvider('download');
        await downloadProvider?.[entry.method]?.(themeData);
        trackColorExport('download');
        announceToScreenReader(t.downloadStarted);
        onDownloaded?.(palette, value);
      } catch (err) {
        window.lana?.log(`Download failed [${value}]: ${err.message}`, {
          tags: 'color-floating-toolbar,download',
          severity: 'error',
        });
        showExpressToast({ message: t.downloadFailed, variant: 'negative', timeout: 2000 });
      } finally {
        closePopover({ focusTrigger: true });
      }
    },
  });
  menu.element.classList.add('ax-download-menu');
  return menu;
}

let activeDrawer = null;
let drawerOpening = false;

async function handleSave(
  palette,
  type,
  container,
  libraries,
  ccLibraryProvider,
  libCtxCache,
  drawerI18n,
  { autoSave = false } = {},
) {
  // A drawer is only marked open once open() resolves; ignore repeat clicks
  // until then so a second, competing drawer is never created.
  if (drawerOpening) return;
  try {
    if (activeDrawer?.isOpen) {
      activeDrawer.close();
      activeDrawer = null;
      return;
    }

    drawerOpening = true;
    const { createDrawer } = await import('./createDrawerComponent.js');
    const drawerOpts = {
      paletteData: palette,
      type,
      anchorElement: container,
      onSave: () => {
        trackColorExport('save-to-library');
        activeDrawer = null;
      },
      onClose: () => { activeDrawer = null; },
      ccLibraryProvider,
      onLibraryCreated: (newLib) => {
        if (libCtxCache) libCtxCache.libraries.push(newLib);
      },
      autoSave,
      i18n: drawerI18n,
    };
    if (libraries?.length) drawerOpts.libraries = libraries;
    activeDrawer = await createDrawer(drawerOpts);
    const opening = activeDrawer.open();
    opening.catch((err) => {
      window.lana?.log(`Save drawer open failed: ${err.message}`, {
        tags: 'color-floating-toolbar,save',
        severity: 'error',
      });
    }).finally(() => { drawerOpening = false; });
  } catch (err) {
    drawerOpening = false;
    window.lana?.log(`Save drawer failed: ${err.message}`, {
      tags: 'color-floating-toolbar,save',
      severity: 'error',
    });
  }
}

/* ── Tooltip Helper ──────────────────────────────────────────── */

function attachTooltip(actionBtn, text, { dismissOnActivate = false } = {}) {
  createExpressTooltip({
    targetEl: actionBtn,
    content: text,
    placement: 'top',
    dismissOnActivate,
  }).catch(() => {});
}

// createLibraryCardActionMenu's own trigger button (Codes/Download/etc.) is
// nested inside a theme-wrapper div, not returned directly, so its tooltip has
// to be attached to the actual trigger found inside the menu's element rather
// than the menu wrapper itself.
function attachMenuTooltip(menuEl) {
  const trigger = menuEl?.querySelector('.ax-lib-card__action');
  if (trigger) {
    attachTooltip(trigger, trigger.getAttribute('data-tooltip-content'), { dismissOnActivate: true });
  }
}

/* ── DOM Builders ────────────────────────────────────────────── */

function createSwatchBand(colors, type, angle) {
  if (type === 'gradient') {
    const stops = colors ?? [];
    const css = `linear-gradient(${angle ?? 135}deg, ${stops.join(', ')})`;
    return createTag('div', {
      class: 'ax-swatch-band',
      style: `background: ${css}`,
      'aria-hidden': 'true',
    });
  }
  const safeColors = colors ?? [];
  const swatches = safeColors.slice(0, 10).map((hex) => createTag('div', {
    class: 'ax-swatch',
    style: `background-color:${hex}`,
  }));
  return createTag('div', { class: 'ax-swatch-band', 'aria-hidden': 'true' }, swatches);
}

/* ── Toolbar Builders ────────────────────────────────────────── */

function buildPaletteSummary(colors, type, angle, showEdit, onEditClick, t, editOptions = {}) {
  const { showEditLabel = false } = editOptions;
  const paletteSummary = createTag('div', { class: 'ax-palette-summary' });
  paletteSummary.appendChild(createColorStrip(colors, type, angle, t));
  if (showEdit) {
    const editBtn = createIconButton({
      icon: 'Edit',
      label: t.editPalette,
      size: 'm',
      onClick: onEditClick,
    });
    editBtn.classList.add('ax-edit-btn');
    decorateAnalyticsAttributes(editBtn, { linkLabel: 'Edit palette' });
    if (showEditLabel) {
      editBtn.classList.add('ax-edit-btn--labeled');
      editBtn.appendChild(createTag('span', { class: 'ax-edit-btn-label' }, t.edit));
    } else {
      attachTooltip(editBtn, t.edit, { dismissOnActivate: true });
    }
    paletteSummary.appendChild(editBtn);
  }
  return paletteSummary;
}

function buildCustomActionButtons(actionButtons) {
  const actions = createTag('div', { class: 'ax-toolbar-actions' });
  actionButtons.forEach((entry) => {
    // A pre-built element (e.g. a dropdown menu action) is appended as-is.
    if (entry.element) {
      actions.appendChild(entry.element);
      return;
    }
    const {
      icon, label, tooltip, onClick, analyticsLabel, dismissOnActivate = false,
    } = entry;
    const btn = createIconButton({ icon, label, size: 'm', onClick });
    if (analyticsLabel) decorateAnalyticsAttributes(btn, { linkLabel: analyticsLabel });
    if (tooltip) attachTooltip(btn, tooltip, { dismissOnActivate });
    actions.appendChild(btn);
  });
  return { actions, ccLibBtn: null, downloadMenu: null };
}

function buildActionButtons(handlers, t, type, getPalette) {
  const actions = createTag('div', { class: 'ax-toolbar-actions' });

  const shareBtn = createIconButton({
    icon: 'ShareAndroid',
    label: t.sharePalette,
    size: 'm',
    onClick: handlers.onShare,
  });
  decorateAnalyticsAttributes(shareBtn, { linkLabel: 'Share' });
  attachTooltip(shareBtn, t.share);
  actions.appendChild(shareBtn);

  const downloadMenu = buildDownloadMenu(type, getPalette, t, handlers.onDownloaded);
  actions.appendChild(downloadMenu.element);
  attachMenuTooltip(downloadMenu.element);

  const ccLibBtn = createIconButton({
    icon: 'CCLibrary',
    label: t.savePalette,
    size: 'm',
    onClick: handlers.onSave,
  });
  decorateAnalyticsAttributes(ccLibBtn, { linkLabel: 'Save to library' });
  attachTooltip(ccLibBtn, t.saveToLibrary, { dismissOnActivate: true });
  actions.appendChild(ccLibBtn);

  return { actions, ccLibBtn, downloadMenu };
}

function buildCTAButton(getCTAText, onClick) {
  const ctaBtn = document.createElement('sp-button');
  ctaBtn.setAttribute('variant', 'accent');
  ctaBtn.setAttribute('size', 'l');
  ctaBtn.textContent = getCTAText();
  ctaBtn.addEventListener('click', onClick);
  decorateAnalyticsAttributes(ctaBtn, { linkLabel: 'Create-with-palette-CTA' });
  return ctaBtn;
}

function buildPaletteNameField(name, editPaletteName, t, inputId, labelText) {
  const nameField = createTag('div', { class: 'ax-palette-name' });
  const nameLabel = createTag('label', {
    class: 'ax-palette-name-label',
    for: inputId,
  }, labelText || t.paletteName);
  const inputAttrs = {
    type: 'text',
    id: inputId,
    class: 'ax-palette-name-input',
    value: name,
    placeholder: t.paletteNamePlaceholder,
  };
  if (!editPaletteName) {
    inputAttrs.readonly = '';
    inputAttrs.tabindex = '-1';
  }
  const nameInput = createTag('input', inputAttrs);
  nameField.appendChild(nameLabel);
  nameField.appendChild(nameInput);
  return { nameField, nameInput };
}

function setupResponsiveLayout(nameField, ctaBtn, paletteSummary) {
  const desktopMql = window.matchMedia('(min-width: 1200px)');

  const repositionNameField = () => {
    if (desktopMql.matches) {
      ctaBtn.before(nameField);
    } else {
      paletteSummary.insertBefore(nameField, paletteSummary.firstChild);
    }
  };

  repositionNameField();
  desktopMql.addEventListener('change', repositionNameField);
  return { desktopMql, repositionNameField };
}

function loadSpectrumDeps() {
  Promise.all([loadButton(), loadActionButton(), loadTooltip(), loadMenu()]).catch((err) => {
    window.lana?.log(`Spectrum load failed: ${err.message}`, {
      tags: 'color-floating-toolbar,spectrum',
      severity: 'error',
    });
  });
}

async function applyLinkParamOverride(link) {
  const { getConfig } = await import(`${getLibs()}/utils/utils.js`);
  const { env } = getConfig();
  if (env.name === 'prod') return link;
  const params = new URLSearchParams(window.location.search);
  const override = params.get('palette-link');
  return override || link;
}

/* ── Library toolbar variant ─────────────────────────────────── */

function buildLibraryButtonGroup(t, emit, getPalette, { showEdit = true } = {}) {
  const group = createTag('div', { class: 'ax-toolbar-lib-buttons' });
  let editBtn = null;

  if (showEdit) {
    editBtn = document.createElement('sp-button');
    editBtn.setAttribute('variant', 'secondary');
    editBtn.setAttribute('treatment', 'fill');
    editBtn.setAttribute('size', 'l');
    editBtn.classList.add('ax-toolbar-lib-edit');
    const editIcon = createSpectrumIcon('Edit');
    editIcon.setAttribute('slot', 'icon');
    editBtn.append(editIcon, document.createTextNode(t.editTheme));
    editBtn.setAttribute('aria-label', t.editThemeAria);
    decorateAnalyticsAttributes(editBtn, { linkLabel: 'Edit theme' });
    editBtn.addEventListener('click', () => emit('edit-theme', { palette: getPalette() }));
    group.appendChild(editBtn);
  }

  const saveBtn = document.createElement('sp-button');
  saveBtn.setAttribute('variant', 'accent');
  saveBtn.setAttribute('treatment', 'fill');
  saveBtn.setAttribute('size', 'l');
  saveBtn.classList.add('ax-toolbar-lib-save');
  saveBtn.textContent = t.saveChanges;
  saveBtn.setAttribute('aria-label', t.saveChangesAria);
  // Starts disabled: enabled only once the name or tags become dirty.
  saveBtn.setAttribute('disabled', '');
  decorateAnalyticsAttributes(saveBtn, { linkLabel: 'Save changes' });
  saveBtn.addEventListener('click', () => emit('save-changes', { palette: getPalette() }));

  group.appendChild(saveBtn);
  return {
    group, saveBtn, editBtn,
  };
}

// Predicting overflow from width math (equal 1fr share, gap, sp-button's own
// padding/min-width) proved fragile. Directly observing rendered height instead
// (current vs natural) is more robust, but the *live* button's internal label
// layout turns out to lock in from its first render — verified that neither
// large explicit widths nor several animation frames of waiting ever unstick
// an already-wrapped label in place. A fresh, temporarily-detached clone
// renders its own first layout correctly, so measure natural height that way
// on every check — caching it per-element was tried but a measurement taken
// mid-transition (e.g. right as the panel crosses a width breakpoint) could
// bake in a wrong value forever, causing stacking to silently stop updating
// on later resizes.
async function measureNaturalGridItemHeight(el) {
  const clone = el.cloneNode(true);
  clone.style.position = 'fixed';
  clone.style.visibility = 'hidden';
  clone.style.insetInlineStart = '-9999px';
  clone.style.insetBlockStart = '0';
  clone.style.inlineSize = 'max-content';
  // Appended within the same ancestor (not document.body) so it inherits the
  // sp-theme/panel's CSS custom properties — measuring detached from that
  // context yields a slightly different (smaller) height than the real
  // in-context single-line height, enough to false-trigger stacking.
  // position:fixed keeps it out of the group's own grid layout regardless.
  el.parentElement.appendChild(clone);
  // A freshly-connected custom element needs at least one frame before its
  // shadow DOM reflects final content/sizing.
  await new Promise((resolve) => { requestAnimationFrame(resolve); });
  const { height } = clone.getBoundingClientRect();
  clone.remove();
  return height;
}

export async function refreshLibraryButtonsStacking(group, btnA, btnB) {
  if (!group || !btnA || !btnB) return;
  const [naturalHeightA, naturalHeightB] = await Promise.all([
    measureNaturalGridItemHeight(btnA),
    measureNaturalGridItemHeight(btnB),
  ]);
  // Deciding from whatever layout is currently applied is unreliable: once
  // stacked, buttons get the full grid-row width and may no longer wrap,
  // which would read as "fits" and unstack them — but unstacking narrows
  // each button back to a 1fr share, re-wrapping the label with nothing
  // left to catch it. Force the equal-share layout before measuring so the
  // decision reflects the width the buttons will actually have.
  group.classList.remove('ax-toolbar-lib-buttons--stacked');
  // Compare against the larger of the two natural heights, not each button's
  // own — the grid row equalizes both buttons to the taller one's height, so
  // a shorter-natural sibling (e.g. a variant with slightly less intrinsic
  // height) would otherwise always look "wrapped" once stretched to match.
  const naturalHeight = Math.max(naturalHeightA, naturalHeightB);
  const shouldStack = btnA.getBoundingClientRect().height > naturalHeight + 1
    || btnB.getBoundingClientRect().height > naturalHeight + 1;

  group.classList.toggle('ax-toolbar-lib-buttons--stacked', shouldStack);
}

function buildLibraryToolbar(options) {
  const {
    palette = {},
    type = 'palette',
    i18n = {},
    item = {},
    toolHrefs = {},
    librariesStrings = {},
    showEdit = true,
    nameLabel = '',
    libraryId,
    deps = {},
  } = options;

  const t = { ...TOOLBAR_DEFAULTS, ...i18n };
  const { name = '' } = palette;
  const nameInputId = `ax-palette-name-input-${toolbarInstanceCounter += 1}`;

  const toolbar = createTag('div', {
    class: 'ax-toolbar ax-toolbar-library',
    role: 'toolbar',
    'aria-label': interpolate(t.toolbarLabel, { type }),
  });

  const { on, emit } = createEventBus(toolbar, 'color-floating-toolbar');

  const { nameField, nameInput } = buildPaletteNameField(name, true, t, nameInputId, nameLabel);

  const getPaletteWithName = () => ({
    ...palette,
    name: nameInput?.value || palette.name || t.paletteNamePlaceholder,
  });

  const handleNameInput = () => {
    palette.name = nameInput.value;
    emit('namechange', { name: nameInput.value, palette: getPaletteWithName() });
  };
  nameInput.addEventListener('input', handleNameInput);

  const nameAndActions = createTag('div', { class: 'ax-toolbar-lib-name-actions' });
  const actions = createTag('div', { class: 'ax-toolbar-actions ax-toolbar-lib-actions' });

  const shareBtn = createIconButton({
    icon: 'ShareAndroid',
    label: t.sharePalette,
    size: 'm',
    onClick: async () => {
      const currentPalette = getPaletteWithName();
      await handleShare({ name: currentPalette.name, colors: currentPalette.colors }, t);
      emit('share', { palette: currentPalette });
    },
  });
  decorateAnalyticsAttributes(shareBtn, { linkLabel: 'Share' });
  attachTooltip(shareBtn, t.share);
  actions.appendChild(shareBtn);

  // Reuse the library card menus so download (ASE/JPEG) and accessibility
  // (contrast / color-blindness) behave identically to the libraries grid.
  const downloadMenu = createLibraryDownloadMenu({ item, strings: librariesStrings });
  actions.appendChild(downloadMenu.element);
  attachMenuTooltip(downloadMenu.element);

  let accessMenu = null;
  if (item.type !== 'gradient') {
    accessMenu = createLibraryAccessibilityMenu({
      item, strings: librariesStrings, toolHrefs, libraryId,
    });
    actions.appendChild(accessMenu.element);
    attachMenuTooltip(accessMenu.element);
  }

  const deleteBtn = createIconButton({
    icon: 'Delete',
    label: t.deleteThemeAria,
    size: 'm',
    onClick: () => emit('delete', { palette: getPaletteWithName() }),
  });
  decorateAnalyticsAttributes(deleteBtn, { linkLabel: 'Delete' });
  attachTooltip(deleteBtn, t.deleteTheme, { dismissOnActivate: true });
  actions.appendChild(deleteBtn);

  nameAndActions.append(nameField, actions);

  const { group: buttonGroup, saveBtn, editBtn } = buildLibraryButtonGroup(
    t,
    emit,
    getPaletteWithName,
    { showEdit },
  );

  let removeButtonsStackingListener = null;
  if (editBtn) {
    const runStackingCheck = () => refreshLibraryButtonsStacking(buttonGroup, editBtn, saveBtn);
    requestAnimationFrame(runStackingCheck);
    window.addEventListener('resize', runStackingCheck);
    removeButtonsStackingListener = () => window.removeEventListener('resize', runStackingCheck);
  }

  const main = createTag('div', { class: 'ax-toolbar-lib-main' });
  main.append(nameAndActions, buttonGroup);
  toolbar.appendChild(main);

  const theme = createThemeWrapper();
  theme.appendChild(toolbar);

  const { loadDeps = () => {
    Promise.all([loadButton(), loadActionButton(), loadTooltip(), loadMenu()]).catch((err) => {
      window.lana?.log(`Spectrum load failed: ${err.message}`, {
        tags: 'color-floating-toolbar,spectrum',
        severity: 'error',
      });
    });
  } } = deps;
  loadDeps();

  const api = {
    element: theme,
    on,
    emit,
    sticky: false,
    getState: () => ({ palette: getPaletteWithName() }),
    setSaveEnabled(enabled) {
      if (enabled) saveBtn.removeAttribute('disabled');
      else saveBtn.setAttribute('disabled', '');
    },
    setSaving(saving) {
      if (saving) {
        saveBtn.setAttribute('disabled', '');
        saveBtn.textContent = t.saving;
      } else {
        saveBtn.textContent = t.saveChanges;
      }
    },
    updateName(newName) {
      palette.name = newName;
      if (nameInput && nameInput.value !== newName) nameInput.value = newName;
    },
    updateSwatches(newColors) {
      palette.colors = newColors;
    },
    setVariant() {},
    closeDrawer() {},
    destroy() {
      nameInput?.removeEventListener('input', handleNameInput);
      downloadMenu?.destroy?.();
      accessMenu?.destroy?.();
      removeButtonsStackingListener?.();
      theme.remove();
    },
  };

  return api;
}

/* ── Main Export ──────────────────────────────────────────────── */

// eslint-disable-next-line import/prefer-default-export
export function createToolbar(options) {
  if (options?.contentVariant === 'library') {
    return buildLibraryToolbar(options);
  }

  const {
    palette = {},
    type = 'palette',
    variant = 'standalone',
    ctaText,
    mobileCTAText,
    showEdit = true,
    showPalette = true,
    showPaletteName = true,
    editPaletteName = false,
    editPaletteLink = null,
    getLibraryContext,
    onCTA,
    inModal = false,
    onEditClick: customOnEditClick,
    showEditLabel = false,
    actionButtons: customActionButtons,
    i18n = {},
    drawerI18n = {},
    deps = {},
  } = options;

  const t = { ...TOOLBAR_DEFAULTS, ...i18n };
  let currentVariant = variant;

  const effectiveShowEdit = showPalette && showEdit;

  let libCtxCache = null;
  let saveInProgress = false;
  async function fetchLibCtxOnce() {
    if (!libCtxCache && getLibraryContext) {
      const ctx = await getLibraryContext();
      if (ctx?.provider) libCtxCache = ctx;
      return ctx ?? { libraries: [], provider: null };
    }
    return libCtxCache ?? { libraries: [], provider: null };
  }

  const { name = '', colors = [] } = palette;
  const nameInputId = `ax-palette-name-input-${toolbarInstanceCounter += 1}`;
  let nameInput = null;
  let handleNameInput = null;

  const toolbar = createTag('div', {
    class: `ax-toolbar ax-toolbar-${variant}`,
    role: 'toolbar',
    'aria-label': interpolate(t.toolbarLabel, { type }),
  });

  if (variant === 'sticky') {
    toolbar.classList.add('ax-toolbar-sticky');
  }

  if (!showPalette) {
    toolbar.classList.add('ax-toolbar-no-palette');
  }

  const { on, emit } = createEventBus(toolbar, 'color-floating-toolbar');

  const getPaletteWithName = () => ({
    ...palette,
    name: nameInput?.value || t.paletteNamePlaceholder,
  });

  const getCTAText = () => (isMobileViewport()
    ? (mobileCTAText || t.ctaText)
    : (ctaText || t.ctaText));

  /* ── Build DOM ── */

  const paletteSlot = createTag('div', { class: 'ax-palette-slot' });
  const swatchBand = createSwatchBand(colors, type, palette.angle);
  paletteSlot.appendChild(swatchBand);
  toolbar.appendChild(paletteSlot);

  const main = createTag('div', { class: 'ax-toolbar-main' });

  const paletteSummary = buildPaletteSummary(
    colors,
    type,
    palette.angle,
    effectiveShowEdit,
    async () => {
      const currentPalette = getPaletteWithName();
      emit('edit', { palette: currentPalette });
      if (customOnEditClick) {
        customOnEditClick(currentPalette);
        return;
      }
      if (window.isTestEnv) return;
      if (editPaletteLink) {
        window.location.href = editPaletteLink;
      } else {
        const { getConfig } = await import(`${getLibs()}/utils/utils.js`);
        const { locale } = getConfig();
        const processedLink = await applyLinkParamOverride(`${locale.contentRoot}/create/color-wheel`);
        const editUrl = buildPaletteEditUrl(
          processedLink,
          currentPalette.colors,
          currentPalette.name,
        );
        window.location.href = editUrl;
      }
    },
    t,
    { showEditLabel },
  );

  const { actions, ccLibBtn, downloadMenu } = customActionButtons
    ? buildCustomActionButtons(customActionButtons)
    : buildActionButtons({
      onShare: async () => {
        const currentPalette = getPaletteWithName();
        await handleShare({ name: currentPalette.name, colors: currentPalette.colors }, t);
        emit('share', { palette: currentPalette });
      },
      onDownloaded: (currentPalette, format) => {
        emit('download', { palette: currentPalette, format });
      },
      onSave: async () => {
        // Libraries are fetched on first click, which can lag; ignore repeat
        // clicks meanwhile so they don't open (or immediately toggle) a drawer.
        if (saveInProgress) return;
        saveInProgress = true;
        try {
          const ctx = await fetchLibCtxOnce();
          const { libraries, provider: ccLibraryProvider } = ctx;
          await handleSave(
            getPaletteWithName(),
            type,
            ccLibBtn,
            libraries,
            ccLibraryProvider,
            libCtxCache,
            drawerI18n,
          );
        } finally {
          saveInProgress = false;
        }
        emit('save', { palette: getPaletteWithName() });
      },
    }, t, type, getPaletteWithName);

  const actionContainer = createTag('div', { class: 'ax-action-container' });
  actionContainer.appendChild(paletteSummary);
  actionContainer.appendChild(actions);
  main.appendChild(actionContainer);

  const ctaBtn = buildCTAButton(getCTAText, () => {
    (onCTA ?? ((p) => handleOpenInExpress(p, t.ctaBaseUrl, inModal)))(getPaletteWithName());
    emit('cta', { palette: getPaletteWithName() });
  });
  main.appendChild(ctaBtn);

  let desktopMql = null;
  let repositionNameField = null;

  if (showPaletteName) {
    let nameField;
    ({ nameField, nameInput } = buildPaletteNameField(name, editPaletteName, t, nameInputId));
    ({ desktopMql, repositionNameField } = setupResponsiveLayout(
      nameField,
      ctaBtn,
      paletteSummary,
    ));

    handleNameInput = () => {
      palette.name = nameInput.value;
      emit('namechange', { name: nameInput.value, palette: getPaletteWithName() });
    };
    nameInput.addEventListener('input', handleNameInput);
  }

  toolbar.appendChild(main);

  const theme = createThemeWrapper();
  theme.appendChild(toolbar);

  const { loadDeps = loadSpectrumDeps } = deps;
  loadDeps();

  const mql = window.matchMedia('(max-width: 599px)');
  const mqlHandler = () => { ctaBtn.textContent = getCTAText(); };
  mql.addEventListener('change', mqlHandler);

  if (new URLSearchParams(window.location.search).get('pendingSave') === '1') {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('pendingSave');
    window.history.replaceState({}, '', cleanUrl.toString());

    (async () => {
      try {
        await waitForSignedInUser();
        if (!getLibraryContext) return;
        const ctx = await getLibraryContext();
        if (!ctx?.provider) return;
        libCtxCache = ctx;
        await handleSave(
          getPaletteWithName(),
          type,
          ccLibBtn || actions,
          ctx.libraries,
          ctx.provider,
          libCtxCache,
          drawerI18n,
          { autoSave: true },
        );
      } catch (err) {
        window.lana?.log(`Auto-save after sign-in failed: ${err.message}`, {
          tags: 'color-floating-toolbar,auto-save',
          severity: 'error',
        });
      }
    })();
  }

  const api = {
    element: theme,
    paletteSlot,
    on,
    emit,
    sticky: variant === 'sticky',
    getState: () => ({ palette: getPaletteWithName() }),
    updateSwatches(newColors, paletteData) {
      const oldStrip = paletteSummary.querySelector('.ax-swatch-strip');
      if (oldStrip) {
        oldStrip.replaceWith(createColorStrip(newColors, type, palette.angle, t));
      }
      const oldBand = toolbar.querySelector('.ax-swatch-band');
      if (oldBand) {
        oldBand.replaceWith(createSwatchBand(newColors, type, palette.angle));
      }
      palette.colors = newColors;
      if (paletteData?.accessibilityData) {
        palette.accessibilityData = paletteData.accessibilityData;
      }
    },
    updateName(newName) {
      palette.name = newName;
      if (nameInput && nameInput.value !== newName) {
        nameInput.value = newName;
      }
    },
    closeDrawer() {
      if (activeDrawer?.isOpen) {
        activeDrawer.close();
        activeDrawer = null;
      }
    },
    setVariant(nextVariant = 'standalone') {
      const resolvedVariant = nextVariant === 'sticky' ? 'sticky' : 'standalone';
      if (resolvedVariant === currentVariant) return;

      toolbar.classList.remove(`ax-toolbar-${currentVariant}`);
      toolbar.classList.add(`ax-toolbar-${resolvedVariant}`);
      toolbar.classList.toggle('ax-toolbar-sticky', resolvedVariant === 'sticky');

      currentVariant = resolvedVariant;
      api.sticky = resolvedVariant === 'sticky';
    },
    destroy: () => {
      mql.removeEventListener('change', mqlHandler);
      if (nameInput && handleNameInput) {
        nameInput.removeEventListener('input', handleNameInput);
      }
      if (desktopMql && repositionNameField) {
        desktopMql.removeEventListener('change', repositionNameField);
      }
      downloadMenu?.destroy?.();
      theme.remove();
    },
  };

  return api;
}
