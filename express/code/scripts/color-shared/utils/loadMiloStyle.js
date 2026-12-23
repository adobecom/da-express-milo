import { getLibs } from '../../utils.js';

let miloStyleLoaderPromise = null;
const pendingStyles = new Map();

// Milo's loadStyle invokes its callback immediately when a <link> for the href
// already exists, even if that stylesheet is still downloading. Concurrent
// callers would then render against unstyled markup, so wait for the existing
// link's own load/error event unless its sheet is already available.
function waitForExistingLink(href) {
  const link = document.head.querySelector(`link[rel="stylesheet"][href="${href}"]`);
  if (!link || link.sheet) return null;
  return new Promise((resolve) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
  });
}

export default async function loadMiloStyle(path) {
  if (!miloStyleLoaderPromise) {
    miloStyleLoaderPromise = import(`${getLibs()}/utils/utils.js`)
      .then(({ loadStyle, getConfig }) => ({ loadStyle, getConfig }));
  }

  const { loadStyle, getConfig } = await miloStyleLoaderPromise;
  const codeRoot = getConfig?.()?.codeRoot || '/express/code';
  const href = path.startsWith('/') ? path : `${codeRoot}/${path}`;

  if (!pendingStyles.has(href)) {
    const existing = waitForExistingLink(href);
    const promise = existing ?? new Promise((resolve) => {
      loadStyle(href, () => resolve());
    });
    pendingStyles.set(href, promise);
  }
  return pendingStyles.get(href);
}
