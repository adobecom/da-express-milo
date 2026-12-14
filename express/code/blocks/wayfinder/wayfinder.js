import { getMetadata } from '../../scripts/utils.js';

const STYLES_TIMEOUT_MS = 2000;

function waitForBlockStyles() {
  const link = document.head?.querySelector('link[rel="stylesheet"][href*="/blocks/wayfinder/wayfinder.css"]');
  if (!link || link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let timer;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      link.removeEventListener('load', done);
      link.removeEventListener('error', done);
      resolve();
    };
    timer = setTimeout(done, STYLES_TIMEOUT_MS);
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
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
  // adding .button before block CSS applies flashes the global (blue) button style
  await waitForBlockStyles();
  rows[1].querySelectorAll('a').forEach((a) => {
    a.classList.add('button');
    a.setAttribute('role', 'button');
  });
}
