export default function getColorTemplateSearchOptions(query) {
  const hero = document.querySelector('.color-seo-hero');
  const cells = hero?.querySelectorAll(':scope > div:nth-child(2) > div');
  const name = hero?.dataset.colorName || cells?.[0]?.textContent.trim();
  const hex = hero?.dataset.colorHex || cells?.[1]?.textContent.trim();
  if (typeof query !== 'string' || !name || name.toLowerCase() !== query.trim().toLowerCase()) return {};
  if (!/^#?[0-9a-f]{6}$/i.test(hex || '')) return {};

  return { color: hex.replace(/^#/, '').toLowerCase() };
}
