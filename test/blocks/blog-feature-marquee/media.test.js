/* eslint-env mocha */
import { expect } from '@esm-bundle/chai';
import { setViewport } from '@web/test-runner-commands';

describe('Blog feature marquee image cropping', () => {
  let stylesheet;
  let block;

  before(async () => {
    stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/express/code/blocks/blog-feature-marquee/blog-feature-marquee.css';
    await new Promise((resolve, reject) => {
      stylesheet.onload = resolve;
      stylesheet.onerror = reject;
      document.head.append(stylesheet);
    });
  });

  after(() => stylesheet.remove());

  afterEach(async () => {
    block.remove();
    await setViewport({ width: 800, height: 600 });
  });

  [375, 899, 1440].forEach((width) => {
    it(`preserves the category artwork's upper detail at ${width}px without changing carousel crops`, async () => {
      await setViewport({ width, height: 900 });
      block = document.createElement('div');
      block.className = 'blog-feature-marquee blog-feature-marquee-single';
      const media = document.createElement('div');
      media.className = 'blog-feature-marquee-card-media';
      const image = document.createElement('img');
      image.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="pink"/></svg>')}`;
      media.append(image);
      block.append(media);
      document.body.append(block);
      await image.decode();

      const { width: imageWidth, height: imageHeight } = image.getBoundingClientRect();
      expect(imageWidth / imageHeight).to.be.closeTo(784 / 350, 0.01);
      expect(getComputedStyle(image).objectFit).to.equal('cover');
      expect(getComputedStyle(image).objectPosition).to.equal('50% 20%');

      block.classList.remove('blog-feature-marquee-single');
      expect(getComputedStyle(image).objectPosition).to.equal('50% 50%');
      expect(image.getBoundingClientRect().height).to.equal(imageHeight);
    });
  });
});
