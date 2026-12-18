import { getMetadata } from '../../scripts/utils.js';

const STYLE_LOAD_TIMEOUT_MS = 1500;
const REQUIRED_STYLESHEET_PATTERNS = [
  's2a-tokens.css',
  '/styles/styles.css',
  '/blocks/wayfinder/wayfinder.css',
];

function waitForStylesheet(link, timeoutMs = STYLE_LOAD_TIMEOUT_MS) {
  if (!link || link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let timer;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      link.removeEventListener('load', finish);
      link.removeEventListener('error', finish);
      resolve();
    };
    timer = setTimeout(finish, timeoutMs);
    link.addEventListener('load', finish, { once: true });
    link.addEventListener('error', finish, { once: true });
    if (link.sheet) finish();
  });
}

function waitForRequiredStylesheets(timeoutMs = STYLE_LOAD_TIMEOUT_MS) {
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')].filter((link) => {
    const href = link.getAttribute('href') || link.href || '';
    return REQUIRED_STYLESHEET_PATTERNS.some((pattern) => href.includes(pattern));
  });
  return Promise.all(links.map((link) => waitForStylesheet(link, timeoutMs)));
}

function enableTransitionsAfterPaint(el) {
  const markReady = () => el.classList.add('wayfinder-ready');
  if (typeof requestAnimationFrame !== 'function') {
    markReady();
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(markReady);
  });
}

export default async function decorate(el) {
  // metadata-triggered variant: only decorate when the page opts in via the
  // 'enable-wayfinder-promo' metadata; otherwise remove the block entirely.
  if (el.classList.contains('metadata-triggered')) {
    const enabled = ['yes', 'y', 'on', 'true']
      .includes(getMetadata('enable-wayfinder-promo')?.toLowerCase().trim());
    if (!enabled) {
      el.remove();
      return;
    }
  }

  const rows = el.querySelectorAll(':scope > div');
  const firstRowContent = rows[0].textContent.trim();

  const lastRow = rows[rows.length - 1];
  const bgValue = lastRow?.textContent.trim();
  const bgPattern = /^(linear-gradient\(|radial-gradient\(|#[0-9a-fA-F]{3,8}$|rgb\(|rgba\(|hsl\(|hsla\()/;
  if (bgValue && bgPattern.test(bgValue) && !lastRow.querySelector('a')) {
    if (bgValue.startsWith('linear-gradient') || bgValue.startsWith('radial-gradient')) {
      el.style.background = bgValue;
    } else {
      el.style.backgroundColor = bgValue;
    }
    lastRow.remove();
  }

  rows[0].classList.add('text-row');
  rows[1].classList.add('cta-row');
  rows[1].setAttribute('role', 'group');
  rows[1].setAttribute('aria-label', firstRowContent);

  const previousVisibility = el.style.visibility;
  el.style.visibility = 'hidden';

  await waitForRequiredStylesheets();

  rows[1].querySelectorAll('a').forEach((a) => {
    a.classList.add('wayfinder-cta');
    a.setAttribute('role', 'button');
  });

  if (previousVisibility) {
    el.style.visibility = previousVisibility;
  } else {
    el.style.removeProperty('visibility');
  }

  enableTransitionsAfterPaint(el);
}
