import { readFile } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';

const locales = { '': { ietf: 'en-US', tk: 'hah7vzn.css' } };

const imports = await Promise.all([import('../../express/code/scripts/utils.js'), import('../../express/code/scripts/scripts.js')]);
const { getLibs } = imports[0];

let createTag;
await import(`${getLibs()}/utils/utils.js`).then((mod) => {
  const conf = { locales };
  mod.setConfig(conf);
  createTag = mod.createTag;
});
const {
  appendEventIntent,
  default: trackBranchParameters,
  getTrackingAppendedURL,
} = await import('../../express/code/scripts/branchlinks.js');

document.body.innerHTML = await readFile({ path: './mocks/branchlinks.html' });

describe('branchlinks appendEventIntent', () => {
  const eventPaths = [
    '/express/templates/program/event',
    '/express/create/poster/event',
    '/express/create/flyer/event',
  ];

  eventPaths.forEach((pathname) => {
    it(`adds eventIntent=true on ${pathname}`, () => {
      const url = appendEventIntent('https://example.com/template', pathname);

      expect(new URL(url).searchParams.get('eventIntent')).to.equal('true');
    });
  });

  ['de', 'fr', 'jp', 'ca_fr'].forEach((locale) => {
    eventPaths.forEach((path) => {
      const pathname = `/${locale}${path}`;
      it(`adds eventIntent=true on localized path ${pathname}`, () => {
        const url = appendEventIntent('https://example.com/template?source=listing#preview', pathname);
        const parsedUrl = new URL(url);

        expect(parsedUrl.searchParams.getAll('eventIntent')).to.deep.equal(['true']);
        expect(parsedUrl.searchParams.get('source')).to.equal('listing');
        expect(parsedUrl.hash).to.equal('#preview');
      });
    });
  });

  [
    '/express/templates/invitation',
    '/express/create/poster',
    '/express/create/flyer/event/other',
    '/express/templates/program/event-other',
    '/de/express/templates/invitation',
    '/de/express/create/flyer/event/other',
    '/de/express/templates/program/event-other',
    '/de/express/templates/program/event/',
  ].forEach((pathname) => {
    it(`leaves the destination unchanged on ${pathname}`, () => {
      const destination = 'https://example.com/template?source=listing#preview';

      expect(appendEventIntent(destination, pathname)).to.equal(destination);
    });
  });

  it('uses the current page pathname by default', () => {
    const originalUrl = window.location.href;
    try {
      window.history.replaceState(null, '', `/de${eventPaths[0]}`);
      const url = appendEventIntent('https://example.com/template');
      expect(new URL(url).searchParams.get('eventIntent')).to.equal('true');
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('adds eventIntent=true while preserving existing query parameters and fragments', () => {
    const url = appendEventIntent('https://example.com/template?source=listing#preview', eventPaths[0]);
    const parsedUrl = new URL(url);

    expect(parsedUrl.searchParams.get('source')).to.equal('listing');
    expect(parsedUrl.searchParams.get('eventIntent')).to.equal('true');
    expect(parsedUrl.hash).to.equal('#preview');
  });

  it('sets eventIntent to true when the URL already has the parameter', () => {
    const url = appendEventIntent('https://example.com/template?eventIntent=false', eventPaths[0]);

    expect(new URL(url).searchParams.getAll('eventIntent')).to.deep.equal(['true']);
  });
});

function setMeta(name, content) {
  document.head.append(createTag('meta', { name, content }));
}

describe('branchlinks getTrackingAppendedURL', () => {
  let urls;
  before(() => {
    window.hlx = { experiment: null };
    setMeta('branch-asset-collection', 'test');
    setMeta('branch-newstuff', 'test');
  });
  beforeEach(() => {
    urls = [...document.querySelectorAll('a')].map((a) => a.href);
  });
  after(() => {
    document.querySelector('meta[name="branch-asset-collection"]').remove();
    document.querySelector('meta[name="branch-newstuff"]').remove();
  });
  it('returns a string', () => {
    urls.forEach(async (url) => {
      const trackingURL = await getTrackingAppendedURL(url, window);
      expect(trackingURL).to.be.string;
    });
  });
  it('adds to branch links locale', async () => {
    const appendedUrls = await Promise.all(urls.map((url) => getTrackingAppendedURL(url, window)));
    appendedUrls.forEach((url) => expect(url.includes('locale')).to.be.true);
  });
  it('appends branch tracking parameters to search branch links only', async () => {
    const appendedUrls = await Promise.all(urls.map((url) => getTrackingAppendedURL(url, window)));
    expect(appendedUrls[0].includes('assetCollection')).to.be.false;
    expect(appendedUrls[1].includes('newstuff')).to.be.true;
    expect(appendedUrls[2].includes('assetCollection')).to.be.false;
  });
  it('accepts searchOverride option to allow non search branch links to work like search branch links', async () => {
    const url = await getTrackingAppendedURL(urls[2], { isSearchOverride: true });
    expect(url.includes('assetCollection')).to.be.true;
  });
});

describe('branchlinks trackBranchParameteres', () => {
  let links;
  before(async () => {
    window.placeholders = {
      'search-branch-links':
                'https://adobesparkpost.app.link/c4bWARQhWAb, https://adobesparkpost.app.link/lQEQ4Pi1YHb, https://adobesparkpost.app.link/9tmWXXDAhLb',
    };
    window.hlx = { experiment: null };
    links = [
      ...document.querySelectorAll('a'),
      createTag(
        'a',
        { href: 'https://adobesparkpost.app.link/GJrBPFUWBBb?acomx-dno=y' },
        'normal branch link with no tracking wanted',
      ),
    ];
    await trackBranchParameters(links);
  });
  it('adds rel=nofollow to branch links', () => {
    links.forEach((link) => {
      expect(link.rel === 'nofollow').to.be.true;
    });
  });

  describe('branchlinks event page Create Now links', () => {
    let originalUrl;

    beforeEach(() => {
      originalUrl = window.location.href;
      window.hlx = { experiment: null };
    });

    afterEach(() => {
      window.history.replaceState(null, '', originalUrl);
    });

    ['', '/de', '/ca_fr'].forEach((locale) => {
      ['flyer', 'poster'].forEach((task) => {
        it(`adds event intent to Create Now on ${locale}/express/create/${task}/event`, async () => {
          window.history.replaceState(null, '', `${locale}/express/create/${task}/event`);
          const link = createTag('a', {
            href: `https://adobesparkpost.app.link/test-create?source=hero${task === 'flyer' ? '&eventIntent=false' : ''}#editor`,
          }, 'Create now');
          createTag('div', { class: 'ax-columns marquee' }).append(link);

          await trackBranchParameters([link]);
          const destination = new URL(link.href);

          expect(destination.searchParams.getAll('eventIntent')).to.deep.equal(['true']);
          expect(destination.searchParams.get('source')).to.equal('hero');
          expect(destination.searchParams.get('locale')).to.equal('en-US');
          expect(destination.hash).to.equal('#editor');
        });
      });
    });

    [
      '/express/create/flyer',
      '/express/create/poster/event/other',
      '/de/express/create/flyer/event-other',
    ].forEach((pathname) => {
      it(`does not add event intent on ${pathname}`, async () => {
        window.history.replaceState(null, '', pathname);
        const link = createTag('a', { href: 'https://adobesparkpost.app.link/test-create' });
        createTag('div', { class: 'ax-columns marquee' }).append(link);

        await trackBranchParameters([link]);

        expect(new URL(link.href).searchParams.has('eventIntent')).to.be.false;
      });
    });

    it('preserves tracking opt-outs and non-Branch destinations on event pages', async () => {
      window.history.replaceState(null, '', '/express/create/flyer/event');
      const optedOut = createTag('a', {
        href: 'https://adobesparkpost.app.link/test-create?acomx-dno=y&source=hero',
      });
      const otherLink = createTag('a', { href: 'https://example.com/create?source=hero' });
      const otherHref = otherLink.href;
      createTag('div', { class: 'ax-columns marquee' }).append(optedOut, otherLink);

      await trackBranchParameters([optedOut, otherLink]);

      expect(optedOut.href).to.equal('https://adobesparkpost.app.link/test-create?source=hero');
      expect(otherLink.href).to.equal(otherHref);
    });

    ['flyer', 'poster'].forEach((task) => {
      it(`does not add event intent outside the hero on the ${task} event page`, async () => {
        window.history.replaceState(null, '', `/express/create/${task}/event`);
        const otherLinks = ['banner', 'hover-cards', 'ax-columns', 'ax-marquee'].map((className) => {
          const link = createTag('a', {
            href: 'https://adobesparkpost.app.link/test-create?source=other#editor',
          }, 'Create now');
          createTag('div', { class: className }).append(link);
          return link;
        });
        otherLinks.push(createTag('a', { href: 'https://adobesparkpost.app.link/test-create' }));

        await trackBranchParameters(otherLinks);

        otherLinks.forEach((link) => {
          const destination = new URL(link.href);
          expect(destination.searchParams.has('eventIntent')).to.be.false;
          expect(destination.searchParams.get('locale')).to.equal('en-US');
        });
        expect(new URL(otherLinks[0].href).searchParams.get('source')).to.equal('other');
        expect(new URL(otherLinks[0].href).hash).to.equal('#editor');
        const destination = await getTrackingAppendedURL('https://example.com/create');
        expect(new URL(destination).searchParams.has('eventIntent')).to.be.false;
      });
    });
  });
  it('skips adding params for links with disable flag', () => {
    links.forEach((link, index) => {
      if (index === links.length - 1) {
        expect(link.href.includes('locale')).to.be.false;
      } else {
        expect(link.href.includes('locale')).to.be.true;
      }
    });
  });
});
