import { getIconElementDeprecated } from '../utils.js';

export default function createCategoryListHeading(text) {
  const heading = document.createElement(text ? 'h3' : 'div');
  heading.className = 'category-list-heading';
  const icon = getIconElementDeprecated('template-search');
  icon.setAttribute('aria-hidden', 'true');
  if (icon.tagName === 'IMG') icon.setAttribute('alt', '');
  heading.append(icon);
  if (text) heading.append(text);
  return heading;
}
