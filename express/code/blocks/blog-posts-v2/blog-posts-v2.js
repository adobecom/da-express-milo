/* eslint-disable import/named, import/extensions */
import {
  getLibs,
  readBlockConfig,
  addTempWrapperDeprecated,
  toClassName,
  getMetadata,
} from '../../scripts/utils.js';
import { createOptimizedPicture } from '../../scripts/utils/media.js';

let replaceKey; let getConfig;
let createTag; let getLocale;

const blogPosts = [];
let blogResults;
let blogResultsLoaded;
let blogIndex;

export function resetBlogCache() {
  blogResults = null;
  blogResultsLoaded = null;
  blogIndex = null;
  blogPosts.length = 0;
}

async function fetchBlogIndex(locales) {
  const jointData = [];
  const urls = locales.map((l) => `${l}/express/learn/blog/query-index.json`);

  const resp = await Promise.all(urls.map((url) => fetch(url)
    .then((res) => res.ok && res.json())))
    .then((res) => res);
  resp.forEach((item) => jointData.push(...item.data));

  const byPath = {};
  jointData.forEach((post) => {
    if (post.tags) {
      const tags = typeof post.tags === 'string' ? JSON.parse(post.tags) : post.tags;
      tags.push(post.category);
      post.tags = JSON.stringify(tags);
    }

    byPath[post.path.split('.')[0]] = post;
  });

  return {
    data: jointData,
    byPath,
  };
}

function getFeatured(index, urls) {
  const paths = urls.map((url) => {
    try {
      return new URL(url).pathname.split('.')[0];
    } catch {
      return url.split('.')[0];
    }
  });
  const results = [];
  paths.forEach((path) => {
    const post = index.byPath[path];
    if (post) {
      results.push(post);
    }
  });

  return results;
}

function isDuplicate(path) {
  return blogPosts.includes(path);
}

function getFiltersFromConfig(config) {
  const filters = {};
  const filterNames = ['tags', 'author', 'category'];
  for (const name of Object.keys(config)) {
    if (filterNames.includes(name)) {
      const vals = config[name];
      const valuesArray = Array.isArray(vals) ? vals : [vals];
      filters[name] = valuesArray.map((e) => e.toLowerCase().trim());
    }
  }
  return filters;
}

function evaluatePostFilters(post, filters) {
  let matchedAll = true;
  const failedFilters = [];
  Object.keys(filters).forEach((name) => {
    const values = filters[name];
    const postValue = String(post[name] || '').toLowerCase();
    const matched = values.some((val) => postValue.includes(val));
    if (!matched) {
      matchedAll = false;
      failedFilters.push(name);
    }
  });

  return {
    matchedAll,
    failedFilters,
  };
}

function filterBlogPosts(config, index) {
  const result = [];

  if (config.featured) {
    if (!Array.isArray(config.featured)) config.featured = [config.featured];
    const featured = getFeatured(index, config.featured);
    result.push(...featured);
    featured.forEach((post) => {
      if (!isDuplicate(post.path)) blogPosts.push(post.path);
    });
  }

  if (!config.featuredOnly) {
    const filters = getFiltersFromConfig(config);
    const limit = config['page-size'] || 12;
    let numMatched = 0;
    const feed = index.data.filter((post) => {
      let { matchedAll } = evaluatePostFilters(post, filters);
      if (matchedAll && numMatched < limit) {
        if (!isDuplicate(post.path)) {
          blogPosts.push(post.path);
        } else {
          matchedAll = false;
        }
      }
      if (matchedAll) numMatched += 1;
      return (matchedAll);
    });

    result.push(...feed);
  }

  return result;
}

function getSafeHrefFromText(text) {
  const trimmed = text && text.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const url = new URL(trimmed, window.location.href);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.href;
    }
  } catch (error) {
    window.lana?.log(`Failed to get href from text: ${error}`, { tags: 'blog-posts-v2', severity: 'error' });
    return null;
  }
  return null;
}

function normalizeConfigUrls(config) {
  const normalized = { ...config };
  if (normalized.featured) {
    if (Array.isArray(normalized.featured)) {
      normalized.featured = normalized.featured.map((url) => {
        try {
          return new URL(url).pathname;
        } catch {
          return url;
        }
      });
    } else {
      try {
        normalized.featured = new URL(normalized.featured).pathname;
      } catch {
        // Keep as is if not a valid URL
      }
    }
  }
  return normalized;
}

// filterAllBlogPostsOnPage() computes every block's config up front, in one page-wide
// pass, before each block has necessarily had its own heading row stripped by
// extractHeadingContent(). Deriving config from a heading-stripped clone here makes
// the result identical regardless of when this runs relative to that removal, instead
// of racing it.
function getConfigRowsSource(block) {
  const firstRow = block.children[0];
  if (!firstRow?.querySelector('h1, h2, h3, h4, h5, h6')) return block;
  const clone = block.cloneNode(true);
  clone.children[0].remove();
  return clone;
}

function getBlogPostsConfig(block) {
  let config = {};

  if (block.classList.contains('spreadsheet-powered')) {
    [...block.querySelectorAll('a')].forEach((a) => {
      const safeHref = getSafeHrefFromText(a.innerText);
      if (safeHref) {
        a.href = safeHref;
      } else {
        a.removeAttribute('href');
      }
    });
  }

  const configSource = getConfigRowsSource(block);
  const rows = [...configSource.children];
  const firstRow = rows[0] ? [...rows[0].children] : [];

  if (rows.length === 1 && firstRow.length === 1) {
    const links = [...configSource.querySelectorAll('a')].map((a) => {
      try {
        return new URL(a.href).pathname;
      } catch {
        return a.href;
      }
    });
    config = {
      featured: links,
      featuredOnly: true,
    };
  } else {
    config = readBlockConfig(configSource);
    config = normalizeConfigUrls(config);
  }

  return config;
}

function extractHeadingContent(block) {
  const hasIncludeHeading = block.classList.contains('include-heading');
  if (!hasIncludeHeading) return null;

  const rows = [...block.children];
  if (rows.length === 0) return null;

  const firstRow = rows[0];
  const cells = [...firstRow.children];
  const headingContent = {
    headingElement: null,
    viewAllParagraph: null,
  };
  if (cells[0]) {
    const heading = cells[0].querySelector('h1, h2, h3, h4, h5, h6');
    if (heading) {
      headingContent.headingElement = heading.cloneNode(true);
    }
    const paragraphs = cells[0].querySelectorAll('p');
    paragraphs.forEach((p) => {
      const link = p.querySelector('a');
      if (link && !headingContent.viewAllParagraph) {
        headingContent.viewAllParagraph = p.cloneNode(true);
      }
    });
  }
  if (!headingContent.viewAllParagraph && cells[1]) {
    const link = cells[1].querySelector('a');
    if (link) {
      const p = cells[1].querySelector('p');
      if (p && p.contains(link)) {
        headingContent.viewAllParagraph = p.cloneNode(true);
      } else {
        const newP = document.createElement('p');
        newP.appendChild(link.cloneNode(true));
        headingContent.viewAllParagraph = newP;
      }
    }
  }

  if (headingContent.headingElement) {
    headingContent.headingElement.classList.add('header');
    if (!headingContent.viewAllParagraph) {
      headingContent.headingElement.classList.add('no-view-all');
    }
  }
  firstRow.remove();

  return headingContent;
}

async function filterAllBlogPostsOnPage() {
  if (!blogResultsLoaded) {
    let resolve;
    blogResultsLoaded = new Promise((r) => {
      resolve = r;
    });
    const results = [];
    const blocks = [...document.querySelectorAll('.blog-posts-v2')];

    if (!blogIndex) {
      const locales = [getConfig().locale.prefix];
      const allBlogLinks = document.querySelectorAll('.blog-posts-v2 a');
      allBlogLinks.forEach((l) => {
        try {
          const pathname = l.pathname || new URL(l.href).pathname;
          const blogLocale = getLocale(getConfig().locales, pathname).prefix;
          if (!locales.includes(blogLocale)) {
            locales.push(blogLocale);
          }
        } catch (error) {
          window.lana?.log(`Invalid blog post URL: ${l.href}: ${error}`, { tags: 'blog-posts-v2', severity: 'error' });
        }
      });

      blogIndex = await fetchBlogIndex(locales);
    }

    for (let i = 0; i < blocks.length; i += 1) {
      const block = blocks[i];
      const config = getBlogPostsConfig(block);
      const posts = filterBlogPosts(config, blogIndex);
      results.push({ config, posts });
    }
    blogResults = results;
    resolve();
  } else {
    await blogResultsLoaded;
  }
  return (blogResults);
}

async function getFilteredResults(config) {
  const results = await filterAllBlogPostsOnPage();
  const configStr = JSON.stringify(config);
  let matchingResult = {};
  results.forEach((res) => {
    if (JSON.stringify(res.config) === configStr) {
      matchingResult = res.posts;
    }
  });
  return (matchingResult);
}

async function getReadMoreString() {
  let readMoreString = await replaceKey('read-more', getConfig());
  if (readMoreString === 'read more') {
    const locale = getConfig().locale.region;
    const readMore = {
      us: 'Read More',
      uk: 'Read More',
      jp: 'もっと見る',
      fr: 'En savoir plus',
      de: 'Mehr dazu',
    };
    readMoreString = readMore[locale] || '&nbsp;&nbsp;&nbsp;&rightarrow;&nbsp;&nbsp;&nbsp;';
  }
  return readMoreString;
}

function sanitizeTag(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'null' || lower === 'undefined') return '';
  return trimmed;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCardParameters(post, dateFormatter) {
  const path = post.path.split('.')[0];
  const { title, teaser, image } = post;
  const normalizedDate = typeof post.date === 'string' ? post.date.trim() : post.date;
  const hasTimestamp = (typeof normalizedDate === 'number' && Number.isFinite(normalizedDate))
    || (typeof normalizedDate === 'string' && /^\d+$/.test(normalizedDate));
  const timestamp = hasTimestamp ? Number(normalizedDate) : NaN;
  let dateString = '';
  if (Number.isFinite(timestamp) && timestamp > 0) {
    const publicationDate = new Date(timestamp * 1000);
    if (!Number.isNaN(publicationDate.getTime())) {
      dateString = dateFormatter.format(publicationDate);
    }
  }
  const filteredTitle = title.replace(/(\s?)(｜|\|)(\s?Adobe\sExpress\s?)$/g, '');
  const imagePath = image.split('?')[0].split('_')[1];
  return {
    path, title, teaser, dateString, filteredTitle, imagePath, category: post.category,
  };
}

async function getHeroCard(post, dateFormatter, blogTagOverride) {
  const readMoreString = await getReadMoreString();
  const {
    path, title, teaser, dateString, filteredTitle, imagePath, category,
  } = getCardParameters(post, dateFormatter);
  const sanitizedCategory = sanitizeTag(category);
  const tagValue = blogTagOverride || sanitizedCategory;
  const heroPicture = createOptimizedPicture(`./media_${imagePath}?format=webply&optimize=medium&width=750`, title, false);

  const card = createTag('a', {
    class: 'blog-hero-card',
    href: path,
  });
  card.dataset.tagCategory = sanitizedCategory;

  const imageWrapper = createTag('div', { class: 'image-wrapper' });
  imageWrapper.appendChild(heroPicture);

  const pictureTag = imageWrapper.outerHTML;
  const dateMarkup = dateString ? `<p class="blog-card-date">${dateString}</p>` : '';
  const tagMarkup = tagValue ? `<span class="blog-tag">${escapeHtml(tagValue)}</span>` : '';
  card.innerHTML = `<div class="blog-card-image">
    ${pictureTag}
    ${tagMarkup}
    </div>
    <div class="blog-hero-card-body">
      <h3 class="blog-card-title">${filteredTitle}</h3>
      <p class="blog-card-teaser">${teaser}</p>
      ${dateMarkup}
      <p class="blog-card-cta button-container">
        <a href="${path}" title="${readMoreString}" class="button accent">${readMoreString}</a></p>
    </div>`;
  return card;
}
function getCard(post, dateFormatter, blogTagOverride) {
  const {
    path, title, teaser, dateString, filteredTitle, imagePath, category,
  } = getCardParameters(post, dateFormatter);
  const sanitizedCategory = sanitizeTag(category);
  const tagValue = blogTagOverride || sanitizedCategory;
  const cardPicture = createOptimizedPicture(`./media_${imagePath}?format=webply&optimize=medium&width=750`, title, false, [{ width: '750' }]);
  const card = createTag('a', {
    class: 'blog-card',
    href: path,
  });
  card.dataset.tagCategory = sanitizedCategory;

  const imageWrapper = createTag('div', { class: 'image-wrapper' });
  imageWrapper.appendChild(cardPicture);

  const pictureTag = imageWrapper.outerHTML;
  const dateMarkup = dateString ? `<p class="blog-card-date">${dateString}</p>` : '';
  const tagMarkup = tagValue ? `<span class="blog-tag">${escapeHtml(tagValue)}</span>` : '';
  card.innerHTML = `<div class="blog-card-image">
        ${pictureTag}
        ${tagMarkup}
        </div>
        <section class="blog-card-body">
        <h3 class="blog-card-title">${filteredTitle}</h3>
        <p class="blog-card-teaser">${teaser}</p>
        ${dateMarkup}
        </section>`;
  return card;
}
let language;
let dateFormatter;

function getDateFormatter(newLanguage) {
  language = newLanguage;
  dateFormatter = Intl.DateTimeFormat(language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function addRightChevronToViewAll(blockElement) {
  const link = blockElement.parentElement.parentElement.querySelector('.content a');
  if (!link) return;

  const rightChevronSVGHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="16" viewBox="0 0 15 16" fill="none">
      <path fill-rule="evenodd" clip-rule="evenodd" d="M5.46967 2.86029C5.76256 2.5674 6.23744 2.5674 6.53033 2.86029L11.0303 7.3603C11.3232 7.65319 11.3232 8.12806 11.0303 8.42095L6.53033 
      12.921C6.23744 13.2138 5.76256 13.2138 5.46967 12.921C5.17678 12.6281 5.17678 12.1532 5.46967 11.8603L9.43934 7.89062L5.46967 3.92096C5.17678 3.62806 5.17678 3.15319 5.46967 2.86029Z" fill="currentColor"/>
    </svg>`;

  link.innerHTML = `${link.innerHTML} ${rightChevronSVGHTML}`;
}

function getBlogTagOverride(block) {
  const activeSection = block.closest('.section.content-toggle-active');
  return sanitizeTag(activeSection?.dataset.toggle);
}

function titleCase(value) {
  return value.replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

// A post's own category can differ from the tag a section is filtered by (e.g. a
// "Featured" post can still carry a "design" tag), so the badge must reflect the
// filter, not the post's unrelated category. Only safe for a single configured tag.
async function getConfigTagOverride(config) {
  if (!config.tags || Array.isArray(config.tags)) return '';
  const tag = sanitizeTag(config.tags);
  if (!tag) return '';
  const key = `blog-tag-${toClassName(tag)}`;
  const metadataLabel = sanitizeTag(getMetadata(key));
  if (metadataLabel) return metadataLabel;
  const label = sanitizeTag(await replaceKey(key, getConfig()));
  return label && label !== key && label !== key.replaceAll('-', ' ') ? label : titleCase(tag);
}

function updateBlogTags(block, tagValue) {
  const cards = block.querySelectorAll('.blog-card, .blog-hero-card');
  cards.forEach((card) => {
    const imageContainer = card.querySelector('.blog-card-image');
    if (!imageContainer) return;
    const value = tagValue || card.dataset.tagCategory || '';
    let tag = imageContainer.querySelector('.blog-tag');
    if (!value) {
      tag?.remove();
      return;
    }
    if (!tag) {
      tag = createTag('span', { class: 'blog-tag' });
      imageContainer.appendChild(tag);
    }
    tag.textContent = value;
  });
}

function observeContentToggleChanges(block) {
  const section = block.closest('.section[data-toggle]');
  if (!section) return;

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
        if (section.classList.contains('content-toggle-active')) {
          updateBlogTags(block, sanitizeTag(section.dataset.toggle));
        }
      }
    });
  });

  observer.observe(section, { attributes: true, attributeFilter: ['class'] });
}

let createLoadMoreElement;

async function decorateBlogPosts(blogPostsElements, config, offset = 0, gridModule = null) {
  const posts = await getFilteredResults(config);
  posts.sort((a, b) => new Date(b.date) - new Date(a.date));
  const isHero = config.featured && config.featured.length === 1;
  const isGrid = blogPostsElements.classList.contains('grid');

  const limit = isGrid ? gridModule.GRID_PAGE_SIZE : (config['page-size'] || 12);

  let cards = blogPostsElements.querySelector('.blog-cards');
  if (!cards) {
    blogPostsElements.innerHTML = '';
    cards = createTag('div', { class: 'blog-cards' });
    blogPostsElements.appendChild(cards);
  }

  const pageEnd = offset + limit;
  let count = 0;
  const images = [];

  const newLanguage = getConfig().locale.ietf;
  if (!dateFormatter || newLanguage !== language) {
    getDateFormatter(newLanguage);
  }

  const blogTagOverride = getBlogTagOverride(blogPostsElements)
    || await getConfigTagOverride(config);

  if (isHero) {
    const card = await getHeroCard(posts[0], dateFormatter, blogTagOverride);
    blogPostsElements.prepend(card);
    images.push(card.querySelector('img'));
    count = 1;
  } else {
    for (let i = offset; i < posts.length && count < limit; i += 1) {
      const post = posts[i];
      const card = getCard(post, dateFormatter, blogTagOverride);
      cards.append(card);
      images.push(card.querySelector('img'));
      count += 1;
    }
  }

  if (posts.length > pageEnd) {
    const loadMore = await createLoadMoreElement({
      isGrid,
      gridModule,
      config,
      blogPostsElements,
      pageEnd,
    });

    if (loadMore) {
      blogPostsElements.append(loadMore);
    }
  }

  return posts.length > 0;
}

createLoadMoreElement = async ({
  isGrid,
  gridModule,
  config,
  blogPostsElements,
  pageEnd,
}) => {
  if (isGrid && gridModule) {
    return gridModule.createGridLoadMore({
      createTag,
      replaceKey,
      getConfig,
      onLoadMore: () => decorateBlogPosts(blogPostsElements, config, pageEnd, gridModule),
    });
  }

  if (!config['load-more']) {
    return null;
  }

  const loadMore = createTag('a', { class: 'load-more button secondary', href: '#' });
  loadMore.innerHTML = config['load-more'];
  loadMore.addEventListener('click', (event) => {
    event.preventDefault();
    loadMore.remove();
    decorateBlogPosts(blogPostsElements, config, pageEnd);
  });

  return loadMore;
};

function checkStructure(element, querySelectors) {
  let matched = false;
  querySelectors.forEach((querySelector) => {
    if (element.querySelector(`:scope > ${querySelector}`)) matched = true;
  });
  return matched;
}

export default async function decorate(block) {
  block.parentElement.classList.add('ax-blog-posts-container');
  await Promise.all([import(`${getLibs()}/utils/utils.js`), import(`${getLibs()}/features/placeholders.js`)]).then(([utils, placeholders]) => {
    ({ getConfig, createTag, getLocale } = utils);
    ({ replaceKey } = placeholders);
  });

  const headingContent = extractHeadingContent(block);
  const viewAllLink = block?.parentElement?.querySelector('.content a');

  if (viewAllLink) {
    const linkText = viewAllLink.textContent;
    const placeholderMatch = linkText.match(/\(\((.*?)\)\)/);

    if (placeholderMatch) {
      const placeholderKey = placeholderMatch[1];
      const translation = await replaceKey(placeholderKey, getConfig());

      if (translation) {
        viewAllLink.textContent = `${translation.charAt(0).toUpperCase()}${translation.slice(1)}`;
      }
    } else if (linkText.toLowerCase().includes('view')) {
      const viewAll = await replaceKey('view all', getConfig());

      if (viewAll) {
        viewAllLink.textContent = `${viewAll.charAt(0).toUpperCase()}${viewAll.slice(1)}`;
      }
    }
  }

  addTempWrapperDeprecated(block, 'blog-posts');

  const isGrid = block.classList.contains('grid');
  let gridModule;
  if (isGrid) {
    gridModule = await import('./blog-posts-v2-grid.js');
    await gridModule.loadGridStyles();
  }

  const config = getBlogPostsConfig(block);

  if (checkStructure(block.parentNode, ['h2 + p + p + div.blog-posts', 'h2 + p + div.blog-posts', 'h2 + div.blog-posts'])) {
    const wrapper = createTag('div', { class: 'blog-posts-decoration' });
    block.parentNode.insertBefore(wrapper, block);
    const allP = block.parentNode.querySelectorAll(':scope > p');
    allP.forEach((p) => {
      wrapper.appendChild(p);
    });
  }

  addRightChevronToViewAll(block);

  const hasPosts = await decorateBlogPosts(block, config, 0, gridModule);

  if (headingContent) {
    if (!hasPosts) {
      const section = block.closest('.section');
      if (section) {
        section.style.display = 'none';
      }
    } else {
      const headerWrapper = createTag('div', { class: 'blog-posts-header' });

      if (headingContent.headingElement) {
        headerWrapper.appendChild(headingContent.headingElement);
      }

      if (headingContent.viewAllParagraph) {
        const link = headingContent.viewAllParagraph.querySelector('a');
        if (link) {
          const rightChevronSVGHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="16" viewBox="0 0 15 16" fill="none">
            <path fill-rule="evenodd" clip-rule="evenodd" d="M5.46967 2.86029C5.76256 2.5674 6.23744 2.5674 6.53033 2.86029L11.0303 7.3603C11.3232 7.65319 11.3232 8.12806 11.0303 8.42095L6.53033 
            12.921C6.23744 13.2138 5.76256 13.2138 5.46967 12.921C5.17678 12.6281 5.17678 12.1532 5.46967 11.8603L9.43934 7.89062L5.46967 3.92096C5.17678 3.62806 5.17678 3.15319 5.46967 2.86029Z" fill="currentColor"/>
          </svg>`;
          link.innerHTML = `${link.innerHTML} ${rightChevronSVGHTML}`;
        }
        headerWrapper.appendChild(headingContent.viewAllParagraph);
      }

      block.prepend(headerWrapper);
    }
  }

  observeContentToggleChanges(block);
}
