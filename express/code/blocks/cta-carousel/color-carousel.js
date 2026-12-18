import buildGallery from '../../scripts/widgets/gallery/gallery.js';

const EXPLORE_BASE_URL = 'https://color.adobe.com/explore';
const SKELETON_COUNT = 8;
const DEFAULT_API_LIMIT = 12;
const HEX_COLOR_PATTERN = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const GRADIENT_PATTERN = /^linear-gradient\(.+\)$/i;

const PLACEHOLDER_DEFAULTS = Object.freeze({
  browseNow: { key: 'color-explore-carousel-browse-now', fallback: 'Browse now' },
  prev: { key: 'color-explore-carousel-prev', fallback: 'Previous' },
  next: { key: 'color-explore-carousel-next', fallback: 'Next' },
  cardAria: { key: 'color-explore-carousel-card-aria', fallback: 'Browse {name}' },
  loading: { key: 'color-explore-carousel-loading', fallback: 'Loading color themes' },
});

export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = HEX_COLOR_PATTERN.exec(trimmed);
  if (!match) return null;
  return `#${match[1].toUpperCase()}`;
}

export function parseColorsFromText(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (GRADIENT_PATTERN.test(trimmed)) {
    return { colors: [], gradient: trimmed };
  }

  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) return null;

  const normalized = tokens.map(normalizeHex);
  if (normalized.every(Boolean)) {
    return { colors: normalized, gradient: null };
  }

  return null;
}

export function buildGradientCss(colors) {
  if (!Array.isArray(colors) || !colors.length) return null;
  if (colors.length === 1) return colors[0];
  return `linear-gradient(90deg, ${colors.join(', ')})`;
}

export function buildExploreUrl(themeName, { isGradient = false, baseHref = '' } = {}) {
  let url;
  try {
    url = new URL(baseHref || EXPLORE_BASE_URL, window.location.origin);
  } catch (e) {
    url = new URL(EXPLORE_BASE_URL);
  }

  if (themeName && !url.searchParams.has('q')) {
    url.searchParams.set('q', themeName);
  }

  if (!url.searchParams.has('theme')) {
    url.searchParams.set('theme', isGradient ? 'color-gradients' : 'color-palettes');
  }

  return url.toString();
}

async function loadPlaceholders(replaceKey, config) {
  const entries = Object.entries(PLACEHOLDER_DEFAULTS);
  const values = await Promise.all(
    entries.map(async ([, { key, fallback }]) => {
      try {
        const replaced = await replaceKey(key, config);
        if (replaced && replaced !== key && replaced !== key.replaceAll('-', ' ')) {
          return replaced;
        }
      } catch (e) {
        // Fall through to default
      }
      return fallback;
    }),
  );

  return entries.reduce((acc, [name], idx) => {
    acc[name] = values[idx];
    return acc;
  }, {});
}

function isConfigRow(row) {
  const cells = Array.from(row.querySelectorAll(':scope > div'));
  if (cells.length !== 2) return false;
  if (row.querySelector('picture, img, a')) return false;
  const key = cells[0].textContent.trim().toLowerCase();
  return ['source', 'limit', 'type'].includes(key);
}

export function parseColorBlock(block) {
  const rows = Array.from(block.children);
  const headingRow = rows.shift();

  const headingEl = headingRow?.querySelector('h1, h2, h3, h4, h5, h6');
  const subHeadings = headingRow
    ? Array.from(headingRow.querySelectorAll('p:not(.button-container)'))
    : [];
  const viewAllLink = headingRow?.querySelector('a.button, a') || null;

  const config = {
    source: null,
    limit: DEFAULT_API_LIMIT,
    type: null,
  };
  const cards = [];

  rows.forEach((row) => {
    if (isConfigRow(row)) {
      const cells = Array.from(row.querySelectorAll(':scope > div'));
      const key = cells[0].textContent.trim().toLowerCase();
      const val = cells[1].textContent.trim();
      if (key === 'limit') {
        const parsed = parseInt(val, 10);
        if (!Number.isNaN(parsed) && parsed > 0) config.limit = parsed;
      } else if (val) {
        config[key] = val;
      }
      return;
    }

    const cells = Array.from(row.querySelectorAll(':scope > div'));
    if (!cells.length) return;

    const mediaCell = cells[0];
    const contentCell = cells[1] || cells[0];
    const extraColorCell = cells[2];

    const picture = mediaCell?.querySelector('picture') || null;
    const img = !picture ? mediaCell?.querySelector('img') || null : null;
    const link = contentCell?.querySelector('a') || null;

    let parsedColor = extraColorCell ? parseColorsFromText(extraColorCell.textContent) : null;
    let colorParagraph = null;

    if (!parsedColor && contentCell) {
      const paragraphs = Array.from(contentCell.querySelectorAll('p'));
      for (const p of paragraphs) {
        if (!p.querySelector('a')) {
          const candidate = parseColorsFromText(p.textContent);
          if (candidate) {
            parsedColor = candidate;
            colorParagraph = p;
            break;
          }
        }
      }
    }

    let title = '';
    if (contentCell) {
      const titleCandidates = Array.from(contentCell.querySelectorAll('h2, h3, h4, h5, h6, p'));
      const titleEl = titleCandidates.find((el) => (
        el !== colorParagraph
        && !el.querySelector('a')
        && el.textContent.trim()
      ));
      title = titleEl?.textContent.trim() || '';
    }
    if (!title) {
      title = picture?.querySelector('img')?.alt?.trim() || img?.alt?.trim() || '';
    }

    const hasCardData = Boolean(picture || img || title || parsedColor || link);
    if (!hasCardData) return;

    cards.push({
      title,
      picture,
      imageSrc: img?.src || '',
      imageAlt: img?.alt || title,
      colors: parsedColor?.colors || [],
      gradient: parsedColor?.gradient || null,
      href: link?.getAttribute('href') || '',
      ctaLabel: link?.textContent?.trim() || '',
    });
  });

  return {
    heading: headingEl?.textContent?.trim() || '',
    headingTag: headingEl?.tagName?.toLowerCase() || 'h2',
    subHeadings,
    viewAllLink,
    config,
    cards,
  };
}

export function normalizeCuratedItems(
  rawData,
  { isGradient = false, limit = DEFAULT_API_LIMIT } = {},
) {
  const files = Array.isArray(rawData) ? rawData : rawData?.files;
  if (!Array.isArray(files) || !files.length) return [];

  const mapped = files
    .map((item) => {
      const swatches = Array.isArray(item?.swatches) ? item.swatches : [];
      const colors = swatches
        .map((s) => normalizeHex(typeof s === 'string' ? s : s?.hex))
        .filter(Boolean);
      const imageSrc = item?.image?.src || item?.thumbnail_url || '';
      const title = (item?.name || item?.title || '').trim();
      const source = (item?.source || '').toUpperCase();

      return {
        title,
        imageSrc,
        imageAlt: title,
        colors,
        gradient: item?.gradient || null,
        source,
      };
    })
    .filter((item) => item.title && (item.colors.length > 0 || item.gradient || item.imageSrc));

  if (isGradient) {
    const gradientSourceItems = mapped.filter((i) => i.source === 'COLOR_GRADIENTS');
    if (gradientSourceItems.length) return gradientSourceItems.slice(0, limit);
  }

  const withBoth = mapped.filter((i) => i.imageSrc && (i.colors.length > 0 || i.gradient));
  if (withBoth.length) return withBoth.slice(0, limit);

  const withSwatches = mapped.filter((i) => i.colors.length > 0 || i.gradient);
  if (withSwatches.length) return withSwatches.slice(0, limit);

  return mapped.slice(0, limit);
}

async function fetchCuratedThemes({ isGradient, source, limit }) {
  try {
    const { serviceManager } = await import('../../libs/services/index.js');
    const provider = await serviceManager.getProvider('curated');
    if (!provider) return [];
    const data = source
      ? await provider.fetchBySource(source)
      : await provider.fetchCuratedData();
    return normalizeCuratedItems(data, { isGradient, limit });
  } catch (e) {
    return [];
  }
}

function createSkeletonCards(count, createTag) {
  const cards = [];
  for (let i = 0; i < count; i += 1) {
    const card = createTag('div', {
      class: 'color-card color-card--skeleton',
      'aria-hidden': 'true',
    });
    const media = createTag('div', { class: 'color-card-media' });
    const image = createTag('div', { class: 'color-card-image color-skeleton-shimmer' });
    const strip = createTag('div', { class: 'color-card-strip color-skeleton-shimmer' });
    media.append(image, strip);

    const title = createTag('div', { class: 'color-card-title-skeleton color-skeleton-shimmer' });
    card.append(media, title);
    cards.push(card);
  }
  return cards;
}

function createColorCard(item, { createTag, placeholders, isGradientBlock, onToggleExpand }) {
  const isGradient = isGradientBlock || Boolean(item.gradient);
  const hasImage = Boolean(item.picture || item.imageSrc);
  const hasStrip = Boolean(item.gradient || item.colors?.length);

  const cardClasses = ['color-card'];
  if (isGradient) cardClasses.push('color-card--gradient');
  if (!hasImage) cardClasses.push('color-card--no-image');
  if (!hasStrip) cardClasses.push('color-card--no-strip');

  const card = createTag('div', {
    class: cardClasses.join(' '),
    tabindex: '0',
    role: 'group',
    'aria-label': item.title,
  });

  const media = createTag('div', { class: 'color-card-media' });

  if (hasImage) {
    const imageWrap = createTag('div', { class: 'color-card-image' });
    if (item.picture) {
      imageWrap.append(item.picture);
    } else {
      const img = createTag('img', {
        src: item.imageSrc,
        alt: item.imageAlt || item.title,
        loading: 'lazy',
      });
      imageWrap.append(img);
    }
    media.append(imageWrap);
  }

  if (hasStrip) {
    const strip = createTag('div', {
      class: isGradient ? 'color-card-strip color-card-strip--gradient' : 'color-card-strip',
    });

    if (isGradient) {
      const gradientCss = item.gradient || buildGradientCss(item.colors);
      if (gradientCss) {
        strip.style.background = gradientCss;
      }
    } else {
      item.colors.forEach((hex) => {
        const swatch = createTag('span', { class: 'color-card-swatch' });
        swatch.style.backgroundColor = hex;
        strip.append(swatch);
      });
    }

    media.append(strip);
  }

  const exploreHref = buildExploreUrl(item.title, {
    isGradient,
    baseHref: item.href,
  });
  const ctaText = item.ctaLabel || placeholders.browseNow;
  const ctaAria = placeholders.cardAria.replace('{name}', item.title);
  const cta = createTag('a', {
    class: 'color-card-cta',
    href: exploreHref,
    'aria-label': ctaAria,
  });
  cta.textContent = ctaText;
  media.append(cta);

  card.append(media);

  if (item.title) {
    const title = createTag('p', { class: 'color-card-title' });
    title.textContent = item.title;
    card.append(title);
  }

  media.addEventListener('click', (event) => {
    if (event.target.closest('.color-card-cta')) return;
    onToggleExpand(card);
  });

  card.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      card.classList.remove('is-expanded');
    } else if ((event.key === 'Enter' || event.key === ' ') && event.target === card) {
      event.preventDefault();
      onToggleExpand(card);
      if (card.classList.contains('is-expanded')) {
        cta.focus();
      }
    }
  });

  return card;
}

function attachFadeState(trackWrapper) {
  const gallery = trackWrapper.querySelector('.gallery');
  if (!gallery) return;

  const updateFade = () => {
    const atEnd = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 2;
    trackWrapper.classList.toggle('is-at-end', atEnd);
  };

  gallery.addEventListener('scroll', updateFade, { passive: true });
  window.addEventListener('resize', updateFade, { passive: true });
  requestAnimationFrame(updateFade);
}

function localizeGalleryControls(container, placeholders) {
  const prevBtn = container.querySelector('.gallery-control .prev');
  const nextBtn = container.querySelector('.gallery-control .next');
  if (prevBtn) prevBtn.setAttribute('aria-label', placeholders.prev);
  if (nextBtn) nextBtn.setAttribute('aria-label', placeholders.next);
}

async function mountGallery(cards, trackWrapper, createTag, placeholders) {
  const track = createTag('div', { class: 'color-carousel-track' });
  track.append(...cards);
  trackWrapper.replaceChildren(track);
  const { control } = await buildGallery(cards, track);
  trackWrapper.append(control);
  localizeGalleryControls(trackWrapper, placeholders);
  attachFadeState(trackWrapper);
}

export default async function decorateColorCarousel(block, { createTag, getConfig, replaceKey }) {
  const config = getConfig();
  const payload = parseColorBlock(block);
  const isGradientBlock = block.classList.contains('gradients')
    || payload.config.type?.toLowerCase() === 'gradients';

  block.replaceChildren();

  const inner = createTag('div', { class: 'color-carousel-inner' });

  if (payload.heading || payload.subHeadings.length || payload.viewAllLink) {
    const headingSection = createTag('div', { class: 'cta-carousel-heading-section' });
    const textWrap = createTag('div', { class: 'heading-text-wrapper' });

    if (payload.heading) {
      const heading = createTag(payload.headingTag, { class: 'cta-carousel-heading' });
      heading.textContent = payload.heading;
      textWrap.append(heading);
    }

    payload.subHeadings.forEach((p) => {
      p.classList.add('cta-carousel-sub-heading');
      textWrap.append(p);
    });

    headingSection.append(textWrap);

    if (payload.viewAllLink) {
      payload.viewAllLink.classList.add('cta-carousel-link');
      headingSection.append(payload.viewAllLink);
    }

    inner.append(headingSection);
  }

  const trackWrapper = createTag('div', { class: 'color-carousel-track-wrapper' });
  inner.append(trackWrapper);
  block.append(inner);

  const handleToggleExpand = (targetCard) => {
    const wasExpanded = targetCard.classList.contains('is-expanded');
    block.querySelectorAll('.color-card.is-expanded').forEach((el) => {
      el.classList.remove('is-expanded');
    });
    if (!wasExpanded) {
      targetCard.classList.add('is-expanded');
    }
  };

  const items = payload.cards;

  if (!items.length) {
    const defaultPlaceholders = {
      prev: PLACEHOLDER_DEFAULTS.prev.fallback,
      next: PLACEHOLDER_DEFAULTS.next.fallback,
      loading: PLACEHOLDER_DEFAULTS.loading.fallback,
    };
    block.setAttribute('aria-busy', 'true');
    trackWrapper.setAttribute('aria-label', defaultPlaceholders.loading);

    const skeletonCards = createSkeletonCards(SKELETON_COUNT, createTag);
    await mountGallery(skeletonCards, trackWrapper, createTag, defaultPlaceholders);

    // Fetch curated themes without blocking block decoration so Milo reveals
    // the skeleton loading state immediately while the API call is in flight.
    Promise.all([
      loadPlaceholders(replaceKey, config),
      fetchCuratedThemes({
        isGradient: isGradientBlock,
        source: payload.config.source,
        limit: payload.config.limit,
      }),
    ]).then(async ([placeholders, fetchedItems]) => {
      block.removeAttribute('aria-busy');
      trackWrapper.removeAttribute('aria-label');
      trackWrapper.replaceChildren();

      if (!fetchedItems.length) return;

      const cardElements = fetchedItems.map((item) => createColorCard(item, {
        createTag,
        placeholders,
        isGradientBlock,
        onToggleExpand: handleToggleExpand,
      }));

      await mountGallery(cardElements, trackWrapper, createTag, placeholders);
    });

    return;
  }

  const placeholders = await loadPlaceholders(replaceKey, config);

  const cardElements = items.map((item) => createColorCard(item, {
    createTag,
    placeholders,
    isGradientBlock,
    onToggleExpand: handleToggleExpand,
  }));

  await mountGallery(cardElements, trackWrapper, createTag, placeholders);
}
