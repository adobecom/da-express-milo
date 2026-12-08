import assert from 'node:assert/strict';
import test from 'node:test';
import createColorSearchProxy from '../color-search-proxy.js';

test('routes gateway-authenticated requests only to local XCS', async (context) => {
  let recorded;
  const server = createColorSearchProxy('mock-key', async (url, options) => {
    recorded = { url, options };
    return new Response(JSON.stringify({ error: 'ErrInvalidOauthToken' }), { status: 401 });
  }, 'mock-gateway-token');
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  context.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
  });
  const base = `http://127.0.0.1:${server.address().port}/v3/content`;
  const response = await fetch(`${base}?color=a020f0&limit=30&filters=language%3D%3Den-US`);
  assert.equal(recorded.url.origin, 'http://127.0.0.1:8080');
  assert.equal(recorded.url.searchParams.get('collectionId'), 'urn:aaid:sc:VA6C2:3bd511d8-708b-47ed-99dc-4714ecdb80db');
  assert.equal(recorded.url.searchParams.get('colorTolerance'), 'balanced');
  assert.equal(recorded.url.searchParams.get('limit'), '30');
  assert.deepEqual(recorded.url.searchParams.getAll('filters'), ['language==en-US']);
  assert.equal(recorded.options.headers['x-gw-ims-authorization'], 'Bearer mock-gateway-token');
  assert.equal(response.status, 401);
  assert.equal((await response.text()).includes('mock-gateway-token'), false);
  await fetch(`${base}?color=a020f0&colorTolerance=strict`);
  assert.equal(recorded.url.searchParams.get('colorTolerance'), 'strict');
});

test('local Color search proxy', async (context) => {
  let recorded;
  let failUpstream = false;
  const server = createColorSearchProxy('mock-key', async (url, options) => {
    recorded = { url, options };
    if (failUpstream) throw new Error('Unavailable');
    return new Response(JSON.stringify({ items: [] }), {
      status: url.searchParams.get('color') === 'invalid' ? 400 : 200,
      headers: { 'X-Color-Search': 'fallback;reason=no-eligible' },
    });
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  context.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
  });

  await context.test('requires a server-side key', () => {
    assert.throws(() => createColorSearchProxy(), /XCS_API_KEY/);
  });

  await context.test('forwards search with stage collection and exposes diagnostics', async () => {
    const params = new URLSearchParams({
      collectionId: 'mock-prod-collection',
      queryType: 'search',
      q: 'Purple',
      color: 'a020f0',
      limit: '30',
      'ax-env': 'stage',
    });
    params.append('filters', 'licensingCategory==free');
    params.append('filters', 'language==en-US');
    const response = await fetch(`${base}/v3/content?${params}`, {
      headers: { Origin: 'http://localhost:3001', 'x-express-pref-lang': 'en-US' },
    });
    assert.equal(response.status, 200);
    assert.equal(recorded.url.pathname, '/v3/content');
    assert.equal(recorded.url.searchParams.get('collectionId'), 'urn:aaid:sc:VA6C2:3bd511d8-708b-47ed-99dc-4714ecdb80db');
    assert.equal(recorded.url.searchParams.get('q'), 'Purple');
    assert.equal(recorded.url.searchParams.get('color'), 'a020f0');
    assert.equal(recorded.url.searchParams.get('limit'), '30');
    assert.deepEqual(recorded.url.searchParams.getAll('filters'), [
      'licensingCategory==free', 'language==en-US',
    ]);
    assert.equal(recorded.url.searchParams.has('ax-env'), false);
    assert.equal(recorded.options.headers['x-api-key'], 'mock-key');
    assert.equal(recorded.options.headers['x-express-pref-lang'], 'en-US');
    assert.equal(recorded.options.redirect, 'error');
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:3001');
    assert.equal(response.headers.get('x-color-search'), 'fallback;reason=no-eligible');
    assert.match(response.headers.get('access-control-expose-headers'), /X-Color-Search/);
    assert.deepEqual(await response.json(), { items: [] });
  });

  await context.test('accepts local preflight without calling XCS', async () => {
    recorded = null;
    const response = await fetch(`${base}/v3/content`, {
      method: 'OPTIONS', headers: { Origin: 'http://localhost:3001' },
    });
    assert.equal(response.status, 204);
    assert.equal(recorded, null);
  });

  await context.test('rejects remote origins, unsupported paths and write methods', async () => {
    recorded = null;
    const forbidden = await fetch(`${base}/v3/content`, { headers: { Origin: 'https://example.invalid' } });
    const missing = await fetch(`${base}/other`);
    const write = await fetch(`${base}/v3/content`, { method: 'POST' });
    assert.equal(forbidden.status, 403);
    assert.equal(missing.status, 404);
    assert.equal(write.status, 405);
    assert.equal(recorded, null);
  });

  await context.test('preserves upstream validation errors', async () => {
    const response = await fetch(`${base}/v3/content?color=invalid`);
    assert.equal(response.status, 400);
  });

  await context.test('reports upstream network failures without leaking the key', async () => {
    failUpstream = true;
    const response = await fetch(`${base}/v3/content?color=a020f0`);
    assert.equal(response.status, 502);
    assert.equal((await response.text()).includes('mock-key'), false);
  });
});
