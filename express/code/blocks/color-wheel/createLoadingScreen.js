import { createTag } from '../../scripts/utils.js';
import { loadLoadingScreenStyles } from '../../scripts/color-shared/components/createLoadingScreenComponent.js';

function shape(className = '') {
  return createTag('div', {
    class: `color-wheel-loading__shape ax-color-loading-shimmer ${className}`,
  });
}

function controls(className, count) {
  const row = createTag('div', { class: className, 'aria-hidden': 'true' });
  for (let i = 0; i < count; i += 1) row.append(shape());
  return row;
}

export default function createLoadingScreen() {
  loadLoadingScreenStyles();
  const element = createTag('section', { class: 'color-wheel-loading ax-color-loading' });
  const topbar = controls('color-wheel-loading__topbar', 8);
  const sidebar = createTag('div', { class: 'color-wheel-loading__sidebar' });
  const tabs = controls('color-wheel-loading__tabs', 3);
  const wheel = shape('color-wheel-loading__wheel');
  wheel.setAttribute('aria-hidden', 'true');
  const harmonies = controls('color-wheel-loading__harmonies', 9);
  const labels = controls('color-wheel-loading__labels', 2);
  const palette = controls('color-wheel-loading__palette', 5);
  const footer = controls('color-wheel-loading__footer', 7);
  sidebar.append(tabs, wheel, labels, harmonies);
  element.append(topbar, sidebar, palette, footer);
  return { element, sidebar };
}
