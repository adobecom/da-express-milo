/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import { setViewport } from '@web/test-runner-commands';

describe('Entitled video thumbnail sizing', () => {
  let main;
  let marker;
  const stylesheets = [];

  before(async () => {
    await Promise.all(['styles/styles.css', 'blocks/ax-columns/ax-columns.css'].map((path) => new Promise((resolve, reject) => {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = `/express/code/${path}`;
      stylesheet.onload = resolve;
      stylesheet.onerror = reject;
      stylesheets.push(stylesheet);
      document.head.append(stylesheet);
    })));
  });

  after(() => stylesheets.forEach((stylesheet) => stylesheet.remove()));

  beforeEach(async () => {
    main = document.createElement('main');
    marker = document.createElement('div');
    marker.className = 'section ax-max-entitled';
    const section = document.createElement('div');
    section.className = 'section';
    const block = document.createElement('div');
    block.className = 'ax-columns highlight dark width-2-columns';

    [false, true].forEach((reversed) => {
      const row = document.createElement('div');
      row.className = 'columns-video';
      const media = document.createElement('div');
      media.className = 'column column-picture';
      const picture = document.createElement('picture');
      const image = document.createElement('img');
      image.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="712"><rect width="1024" height="712" fill="pink"/><text x="0" y="680">Creator name and title</text></svg>')}`;
      const overlay = document.createElement('div');
      overlay.className = 'column-video-overlay';
      picture.append(image);
      media.append(picture, overlay);
      const text = document.createElement('div');
      text.className = 'column column-video';
      const heading = document.createElement('h4');
      heading.textContent = 'Create a brand with a featured creator.';
      const description = document.createElement('p');
      description.textContent = 'Watch the creator move between creative apps to bring a project to life.';
      text.append(heading, description);
      row.append(...(reversed ? [text, media] : [media, text]));
      block.append(row);
    });

    section.append(block);
    main.append(marker, section);
    document.body.append(main);
    await Promise.all([...main.querySelectorAll('img')].map((image) => image.decode()));
  });

  afterEach(async () => {
    main.remove();
    await setViewport({ width: 800, height: 600 });
  });

  [600, 800, 1024, 1199, 1200, 1440].forEach((width) => {
    it(`shows the complete thumbnail and centers its play overlay at ${width}px`, async () => {
      await setViewport({ width, height: 900 });
      main.querySelectorAll('.columns-video').forEach((row) => {
        const image = row.querySelector('img');
        const imageRect = image.getBoundingClientRect();
        const overlayRect = row.querySelector('.column-video-overlay').getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();

        expect(imageRect.width).to.be.greaterThan(0);
        const aspectRatio = image.naturalWidth / image.naturalHeight;
        expect(imageRect.width / imageRect.height).to.be.closeTo(aspectRatio, 0.001);
        ['left', 'top', 'width', 'height'].forEach((dimension) => {
          expect(overlayRect[dimension]).to.be.closeTo(imageRect[dimension], 1);
        });
        expect(imageRect.top).to.be.at.least(rowRect.top);
        expect(imageRect.bottom).to.be.at.most(rowRect.bottom);
        if (width >= 1200) {
          expect(rowRect.width).to.equal(1024);
          expect(rowRect.height).to.equal(356);
        }
      });
    });
  });

  it('keeps the complete image when wrapping text makes the card taller', async () => {
    await setViewport({ width: 800, height: 900 });
    const row = main.querySelector('.columns-video');
    row.querySelector('p').textContent = 'Authored text can wrap onto additional lines. '.repeat(30);
    const image = row.querySelector('img');
    const imageRect = image.getBoundingClientRect();
    expect(row.getBoundingClientRect().height).to.be.greaterThan(imageRect.height);
    const aspectRatio = image.naturalWidth / image.naturalHeight;
    expect(imageRect.width / imageRect.height).to.be.closeTo(aspectRatio, 0.001);
    expect(row.querySelector('.column-video-overlay').getBoundingClientRect().height)
      .to.be.closeTo(imageRect.height, 1);
  });

  it('reserves the thumbnail space before a lazy image loads', async () => {
    await setViewport({ width: 1024, height: 900 });
    const image = main.querySelector('img');
    const loadedRect = image.getBoundingClientRect();
    image.removeAttribute('src');
    const pendingRect = image.getBoundingClientRect();
    expect(pendingRect.width).to.equal(loadedRect.width);
    expect(pendingRect.height).to.equal(loadedRect.height);
  });

  it('does not change other pages or mobile thumbnail sizing', async () => {
    await setViewport({ width: 375, height: 900 });
    const image = main.querySelector('img');
    const mobileRect = image.getBoundingClientRect();
    marker.classList.remove('ax-max-entitled');
    const unchangedRect = image.getBoundingClientRect();
    expect(unchangedRect.width).to.equal(mobileRect.width);
    expect(unchangedRect.height).to.equal(mobileRect.height);

    await setViewport({ width: 800, height: 900 });
    expect(getComputedStyle(image).position).to.equal('absolute');
    expect(main.querySelector('.columns-video').getBoundingClientRect().height).to.equal(356);
  });
});
