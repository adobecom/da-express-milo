import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { setLibs } from '../../express/code/scripts/utils.js';
import { fetchTemplates } from '../../express/code/scripts/template-search-api-v3.js';
import { getNextTemplateStart } from '../../express/code/scripts/template-utils.js';
import getColorTemplateSearchOptions from '../../express/code/scripts/color-shared/utils/colorTemplateSearch.js';

describe('Color template search', () => {
  let fetchStub;
  let props;
  let sequence = 0;
  let originalBody;

  beforeEach(() => {
    setLibs('/test/mocks/libs', { hostname: 'www.adobe.com' });
    originalBody = [...document.body.childNodes];
    const hero = document.createElement('div');
    hero.className = 'color-seo-hero';
    hero.dataset.colorName = 'Dark Red';
    hero.dataset.colorHex = '#8B0000';
    document.body.replaceChildren(hero);
    sequence += 1;
    props = {
      q: 'Dark Red',
      color: '8b0000',
      limit: 30,
      start: String(sequence),
      collectionId: 'mock-template-collection',
      toolBar: false,
      filters: { premium: 'false', locales: 'en' },
    };
    fetchStub = sinon.stub(window, 'fetch').resolves({
      ok: true,
      json: async () => ({ items: [], metadata: { totalHits: 0 } }),
    });
  });

  afterEach(() => {
    sinon.restore();
    document.body.replaceChildren(...originalBody);
  });

  it('normalizes the decorated hero hex by default without a feature flag', () => {
    expect(getColorTemplateSearchOptions('Dark Red')).to.deep.equal({ color: '8b0000' });
  });

  it('reads the authored hex before the hero is decorated', () => {
    const hero = document.querySelector('.color-seo-hero');
    delete hero.dataset.colorName;
    delete hero.dataset.colorHex;
    const content = document.createElement('div');
    const colorRow = document.createElement('div');
    ['Dark Red', '#8B0000'].forEach((value) => {
      const cell = document.createElement('div');
      cell.textContent = value;
      colorRow.append(cell);
    });
    hero.append(content, colorRow);
    expect(getColorTemplateSearchOptions('Dark Red')).to.deep.equal({ color: '8b0000' });
  });

  it('does not apply the color to unrelated queries or pages', () => {
    expect(getColorTemplateSearchOptions('Blue')).to.deep.equal({});
    expect(getColorTemplateSearchOptions(undefined)).to.deep.equal({});
    document.querySelector('.color-seo-hero').remove();
    expect(getColorTemplateSearchOptions('Dark Red')).to.deep.equal({});
  });

  it('preserves the query, limit and eligibility filters', async () => {
    Object.assign(props, getColorTemplateSearchOptions(props.q));
    await fetchTemplates(props);
    const url = new URL(fetchStub.firstCall.args[0]);
    expect(url.origin).to.equal('https://www.adobe.com');
    expect(url.pathname).to.equal('/express-search-api-v3');
    const params = url.searchParams;
    expect(params.get('ax-env')).to.equal('stage');
    expect(params.get('color')).to.equal('8b0000');
    expect(params.get('q')).to.equal('Dark Red');
    expect(params.get('queryType')).to.equal('search');
    expect(params.get('collectionId')).to.equal(props.collectionId);
    expect(params.get('limit')).to.equal('30');
    expect(params.getAll('filters')).to.deep.equal([
      'licensingCategory==free', 'language==en-US',
    ]);
    expect(params.has('colorTolerance')).to.be.false;
    expect(fetchStub.firstCall.args[1].signal).to.be.instanceOf(AbortSignal);
  });

  it('leaves the keyword request unchanged without a Color hero', async () => {
    document.querySelector('.color-seo-hero').remove();
    props.color = getColorTemplateSearchOptions(props.q).color;
    await fetchTemplates(props);
    const url = new URL(fetchStub.firstCall.args[0]);
    expect(url.pathname).to.equal('/express-search-api-v3');
    const params = url.searchParams;
    expect(params.has('color')).to.be.false;
    expect(params.get('q')).to.equal('Dark Red');
    expect(fetchStub.firstCall.args[1].signal).to.be.undefined;
  });

  it('rejects a numeric color at the request boundary', async () => {
    props.color = 123456;
    await fetchTemplates(props);
    expect(new URL(fetchStub.firstCall.args[0]).searchParams.has('color')).to.be.false;
  });

  [null, '', '#abc', '1234567', 'orange', 'gg0000', '8b0000&limit=1', '##8b0000']
    .forEach((color) => {
      it(`never sends invalid color ${JSON.stringify(color)}`, async () => {
        document.querySelector('.color-seo-hero').dataset.colorHex = String(color);
        expect(getColorTemplateSearchOptions('Dark Red')).to.deep.equal({});
        props.color = color;
        await fetchTemplates(props);
        expect(new URL(fetchStub.firstCall.args[0]).searchParams.has('color')).to.be.false;
      });
    });

  [false, true].forEach((hasNext) => {
    it(`returns ${hasNext ? 'keyword fallback' : 'color-matched'} items unchanged`, async () => {
      const response = {
        items: [{ id: 'template-2' }, { id: 'template-1' }],
        metadata: { totalHits: 2 },
        queryStats: {},
        _links: hasNext ? { next: { href: '?start=30' } } : {},
      };
      fetchStub.resolves({ ok: true, json: async () => response });
      const result = await fetchTemplates(props);
      expect(result.response).to.equal(response);
      expect(result.response.items.map((item) => item.id)).to.deep.equal(['template-2', 'template-1']);
      expect(getNextTemplateStart(result.response)).to.equal(hasNext ? '30' : '');
    });
  });

  [undefined, {}, { _links: {} }, { _links: { next: {} } }, { _links: { next: { href: '?q=Red' } } }]
    .forEach((response, index) => {
      it(`ends pagination when there is no next cursor (${index})`, () => {
        expect(getNextTemplateStart(response)).to.equal('');
      });
    });

  ['?start=30,60', 'start=30,60', '/search?start=30,60'].forEach((href) => {
    it(`preserves keyword pagination from ${href}`, () => {
      expect(getNextTemplateStart({ _links: { next: { href } } })).to.equal('30,60');
    });
  });

  it('keeps the request pending and aborts after fifteen seconds', async () => {
    const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let signal;
    let settled = false;
    fetchStub.callsFake((url, options) => {
      ({ signal } = options);
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('Timed out', 'AbortError'));
        });
      });
    });
    const pending = fetchTemplates(props).then((result) => {
      settled = true;
      return result;
    });
    await clock.tickAsync(10000);
    expect(settled).to.be.false;
    expect(signal.aborted).to.be.false;
    await clock.tickAsync(5000);
    expect((await pending).response).to.be.null;
    expect(signal.aborted).to.be.true;
  });
});
