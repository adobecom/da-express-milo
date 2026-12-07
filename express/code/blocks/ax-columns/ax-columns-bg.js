export function getOptimalImageSize() {
  if (window.innerWidth <= 600) return 400; // Mobile (covers ~350px column + 170% scaling)
  if (window.innerWidth <= 900) return 600; // Tablet (covers ~520px column)
  return 900; // Desktop+ (covers 884px background area at 170% scaling)
}

// Add preconnect hints for faster CDN connections
export function addImagePreconnects(imageUrl) {
  if (!imageUrl) return;

  try {
    const url = new URL(imageUrl, window.location.href);
    // Only add preconnect if image is served from different origin
    if (url.origin !== window.location.origin) {
      const existingPreconnect = document.querySelector(`link[rel="preconnect"][href="${url.origin}"]`);
      if (!existingPreconnect) {
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.fetchPriority = 'high';
        link.href = url.origin;
        link.crossOrigin = 'anonymous';
        document.head.appendChild(link);
      }
    }
  } catch (e) {
    // Invalid URL, ignore
  }
}

// A CSS background is only discovered after style recalc, so the browser fetches it late
// and at low priority. For the marquee variants that background is the LCP element, so
// preload it explicitly. Same shape as banner-bg.js and search-marquee.js.
export function preloadBackgroundImage(imageUrl) {
  if (!imageUrl || document.head.querySelector(`link[rel="preload"][href="${imageUrl}"]`)) return;

  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.href = imageUrl;
  link.fetchPriority = 'high';
  document.head.appendChild(link);
}

// Moves the first row's image into the --bg-image CSS variable and removes the row.
// Returns true when a background image was applied (and preloaded).
export function applyBackgroundRow(block, background) {
  const bgImg = background?.querySelector('img');
  block.firstElementChild?.remove();
  if (!bgImg) return false;

  const { pathname } = new URL(bgImg.src, window.location.href);
  const optimizedImageUrl = `${pathname}?width=${getOptimalImageSize()}&format=webply&optimize=medium`;
  block.style.setProperty('--bg-image', `url("${optimizedImageUrl}")`);
  // This background is the LCP element - give it a high priority preload
  preloadBackgroundImage(optimizedImageUrl);
  addImagePreconnects(bgImg.src);
  return true;
}
