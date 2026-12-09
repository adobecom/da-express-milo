import {
  createTag,
  getMetadata,
  getIconElementDeprecated,
  getBrandingLogoElement,
  getLibs,
  decorateButtonLinksDeprecated,
} from '../../../scripts/utils.js';
import {
  addAnimationToggle,
  linkImage,
  transformLinkToAnimation,
} from '../../../scripts/utils/media.js';
import { addHeaderSizing } from '../../../scripts/utils/location-utils.js';
import { splitAndAddVariantsWithDash } from '../../../scripts/utils/decorate.js';
import { isVideoLink } from '../../../scripts/widgets/video.js';
import {
  addImagePreconnects,
  applyBackgroundRow,
  getOptimalImageSize,
} from '../ax-columns-bg.js';

const CSS_HREF = new URL('./ax-columns-marquee.css', import.meta.url).href;
const LOGO = 'adobe-express-logo';
const LOGO_WHITE = 'adobe-express-logo-white';
const HEADING_SIZE_CLASSES = ['long', 'very-long', 'x-long'].map((s) => `columns-heading-${s}`);

function loadCss(href) {
  return new Promise((resolve) => {
    let link = document.head.querySelector(`link[rel="stylesheet"][href="${href}"]`);
    if (link?.sheet) {
      resolve();
      return;
    }
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
    }
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
}

function isOn(name) {
  return ['on', 'yes'].includes(getMetadata(name)?.toLowerCase());
}

function injectLogo(block) {
  if (!isOn('marquee-inject-logo') && !isOn('marquee-inject-photo-logo')
    && !isOn('marquee-inject-acrobat-logo') && !isOn('marquee-inject-real-madrid-logo')) return null;

  let logo;
  if (isOn('marquee-inject-photo-logo')) {
    logo = getIconElementDeprecated('adobe-express-photos-logo');
  } else if (isOn('marquee-inject-acrobat-logo')) {
    logo = getIconElementDeprecated('cobrand-lockup-acrobat-express', '22px', 'Adobe Acrobat X Adobe Express co-brand logo', 'marquee-eyebrow-logo-wide');
  } else if (isOn('marquee-inject-real-madrid-logo')) {
    logo = getIconElementDeprecated('cobrand-lockup-real-madrid-logo', '40px', 'Adobe X Real Madrid logo', 'marquee-eyebrow-logo-large');
  } else {
    const mediaQuery = window.matchMedia('(min-width: 900px)');
    logo = getBrandingLogoElement(block.classList.contains('dark') && mediaQuery.matches ? LOGO_WHITE : LOGO);
    mediaQuery.addEventListener('change', (e) => {
      if (!block.classList.contains('dark')) return;
      const nextLogo = getBrandingLogoElement(e.matches ? LOGO_WHITE : LOGO);
      logo.src = nextLogo.src;
      logo.alt = nextLogo.alt;
    });
  }
  logo.classList.add('express-logo');
  return logo;
}

function decorateLogo(block) {
  let shouldInject = document.querySelector('main > div > div') === block;
  if (document.querySelector('main .ribbon-banner')) {
    block.classList.add('has-ribbon-banner');
    const secondSection = document.querySelectorAll('main > div')[1];
    if (secondSection?.querySelector('.ax-columns') === block) shouldInject = true;
  }
  if (!shouldInject) return;
  const logo = injectLogo(block);
  if (logo) block.querySelector('.column')?.prepend(logo);
}

function optimizeCellImages(cell) {
  cell.querySelectorAll('img').forEach((img) => {
    img.setAttribute('loading', 'eager');
    img.setAttribute('fetchpriority', 'high');
    const { pathname } = new URL(img.src, window.location.href);
    const width = getOptimalImageSize();
    const newSrc = `${pathname}?width=${width}&format=webply&optimize=medium`;
    if (img.src !== newSrc) img.src = newSrc;
    img.setAttribute('width', width);
    img.setAttribute('height', Math.round(width * (352 / 600))); // Maintain aspect ratio
  });
  const firstImg = cell.querySelector('img');
  if (firstImg) addImagePreconnects(firstImg.src);
}

function markVideoToGifImagesDecorative(scope) {
  scope.querySelectorAll('img[alt]').forEach((img) => {
    if (img.getAttribute('alt')?.trim().toLowerCase() === 'video to gif') {
      img.setAttribute('alt', '');
      img.removeAttribute('title');
      img.removeAttribute('aria-hidden');
      img.removeAttribute('role');
    }
  });
}

// Hosted video links (e.g. /media_*.mp4) turn the cell into a video column; the spacing
// and button styling in the CSS key off these classes.
function markVideoColumn(cell, aTag) {
  cell.querySelectorAll(':scope a.button, :scope a.con-button').forEach((button) => {
    if (button === aTag) return;
    (button.closest('.button-container') || button).remove();
  });
  aTag.setAttribute('rel', 'nofollow');
  cell.classList.add('column-video');
  cell.parentElement.classList.add('columns-video');
}

/**
 * Synchronous first paint of the marquee: no Milo, no placeholders, no fetch.
 * Safe to call before Milo's setConfig. Returns false when the structure is not the
 * expected bg + content rows. Called early by scripts.js when the page opts in with
 * `hero-fast`, otherwise by init.
 */
export function renderCritical(block) {
  if (block.dataset.heroFast === 'rendered') return true;
  const rows = [...block.children];
  if (!rows.length) return false;

  if (document.body.dataset.device === 'mobile') {
    block.querySelectorAll('h1, h2, h3, h4, h5, h6')
      .forEach((h) => { h.textContent = h.textContent.replace(/-/g, '\u2011'); });
  }
  splitAndAddVariantsWithDash(block);
  decorateButtonLinksDeprecated(block);

  const background = rows.shift();
  const bgPreloaded = applyBackgroundRow(block, background);

  if (rows[0]) block.classList.add(`width-${rows[0].children.length}-columns`);

  let pictureCellCount = 0;
  rows.forEach((row) => {
    [...row.children].forEach((cell) => {
      const aTag = cell.querySelector('a');
      const pics = cell.querySelectorAll(':scope picture');

      if (pics.length === 1 && pics[0].parentElement.tagName === 'P') {
        // unwrap single picture if wrapped in p tag, see https://github.com/adobe/helix-word2md/issues/662
        pics[0].closest('div').insertBefore(pics[0], pics[0].parentNode);
      }

      if (isVideoLink(aTag?.href)) markVideoColumn(cell, aTag);

      if (aTag?.textContent.trim().startsWith('https://')) {
        if (aTag.href.endsWith('.mp4')) transformLinkToAnimation(aTag);
        else if (pics[0]) linkImage(cell);
      }

      if (aTag?.classList.contains('button') || aTag?.classList.contains('con-button')) {
        if (aTag.classList.contains('light')) aTag.classList.replace('accent', 'primary');
        if (!aTag.getAttribute('aria-label')) {
          const header = cell.querySelector('h1, h2, h3, h4, h5, h6');
          if (header) aTag.setAttribute('aria-label', `${aTag.textContent.trim()} ${header.textContent.trim()}`);
        }
      }

      cell.querySelectorAll(':scope p:empty').forEach((p) => p.remove());
      cell.classList.add('column');

      const childEls = [...cell.children];
      if (childEls.length && childEls.every((el) => ['BR', 'PICTURE'].includes(el.tagName))) {
        pictureCellCount += 1;
        cell.classList.add('column-picture');
        if (pictureCellCount === 2) cell.classList.add('column-picture-mobile');
        // Marquees are always above the fold
        optimizeCellImages(cell);
        // With a background image, that is the LCP and is already preloaded.
        const img = cell.querySelector('img');
        if (pictureCellCount === 1 && !bgPreloaded && img?.src
          && !document.querySelector(`link[href="${img.src}"]`)) {
          const link = createTag('link', {
            rel: 'preload', fetchpriority: 'high', as: 'image', href: img.src,
          });
          document.head.append(link);
        }
      }
    });
  });

  markVideoToGifImagesDecorative(block);
  addAnimationToggle(block);
  // The real config is not available yet; only the JP region changes the thresholds.
  addHeaderSizing(block, () => ({ locale: { region: /^\/jp(\/|$)/.test(window.location.pathname) ? 'jp' : '' } }), 'columns-heading');
  decorateLogo(block);

  block.dataset.heroFast = 'rendered';
  return true;
}

function createCornerOverlays(cell) {
  const base = new URL('../img/', import.meta.url).pathname;
  [
    { src: 'resize-button.png', class: 'top-left' },
    { src: 'users.png', class: 'top-right' },
    { src: 'ai-image-edit.png', class: 'bottom-left', width: 47, height: 104 },
    { src: 'gen-ai-panel.png', class: 'bottom-right' },
    { src: 'cursor-small.svg', class: 'bottom-center', width: 26, height: 26 },
  ].forEach((overlay) => {
    cell.append(createTag('img', {
      class: `corner-overlay ${overlay.class}`,
      src: `${base}${overlay.src}`,
      alt: '',
      fetchpriority: 'low',
      loading: 'lazy',
      ...(overlay.width && { width: overlay.width }),
      ...(overlay.height && { height: overlay.height }),
    }));
  });

  cell.addEventListener('mouseleave', () => {
    cell.classList.add('animating-out');
    setTimeout(() => {
      cell.classList.remove('animating-out');
      cell.classList.add('reset-position');
    }, 250);
  });
}

// Decorative overlays are delayed until the main image loads to prioritize LCP.
function scheduleCornerOverlays(block) {
  block.querySelectorAll('.column-picture').forEach((cell) => {
    let created = false;
    const create = () => {
      if (created) return;
      created = true;
      createCornerOverlays(cell);
    };
    const mainImg = cell.querySelector('img');
    if (!mainImg) create();
    else if (mainImg.complete) setTimeout(create, 100);
    else {
      mainImg.addEventListener('load', create, { once: true });
      setTimeout(create, 2000); // Fallback in case the load event doesn't fire
    }
  });
}

async function trackVideoColumns(block) {
  if (!block.querySelector('.column-video')) return;
  const { appendLinkText, getExpressLandingPageType, sendEventToAnalytics } = await import('../../../scripts/instrument.js');
  const eventName = appendLinkText(`adobe.com:express:cta:learn:columns:${getExpressLandingPageType()}:`, block.querySelector('a'));
  block.addEventListener('click', (e) => {
    e.stopPropagation();
    sendEventToAnalytics(eventName);
  });
}

export default async function init(block) {
  await loadCss(CSS_HREF);

  const preRendered = block.dataset.heroFast === 'rendered';
  if (!renderCritical(block)) return;

  const { getConfig } = await import(`${getLibs()}/utils/utils.js`);

  if (preRendered) {
    // The early render ran before Milo set <html dir> and the config; both affect these.
    const logo = block.querySelector('.express-logo');
    if (logo && isOn('marquee-inject-logo')
      && !isOn('marquee-inject-photo-logo') && !isOn('marquee-inject-acrobat-logo')
      && !isOn('marquee-inject-real-madrid-logo')) {
      const fresh = getBrandingLogoElement(
        block.classList.contains('dark') && window.matchMedia('(min-width: 900px)').matches ? LOGO_WHITE : LOGO,
      );
      if (logo.getAttribute('src') !== fresh.getAttribute('src')) logo.src = fresh.src;
    }
    block.querySelectorAll('h1, h2').forEach((h) => h.classList.remove(...HEADING_SIZE_CLASSES));
    addHeaderSizing(block, getConfig, 'columns-heading');
  }

  scheduleCornerOverlays(block);
  trackVideoColumns(block);

  // add free plan widget to first marquee on every page except blog
  if (document.querySelector('main .ax-columns.marquee') === block && isOn('marquee-inject-logo')) {
    const { addFreePlanWidget } = await import('../../../scripts/widgets/free-plan.js');
    addFreePlanWidget(
      block.querySelector('.button-container')
        || block.querySelector('.con-button')?.parentElement
        || block.querySelector(':scope .column:not(.hero-animation-overlay,.columns-picture)'),
    );
  }
}
