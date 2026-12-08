import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const ENDPOINT = 'https://spark-search-ephemeral-784.corp.ethos506-stage-va6.ethos.adobe.net/v3/content';
const COLLECTION = 'urn:aaid:sc:VA6C2:3bd511d8-708b-47ed-99dc-4714ecdb80db';
const LOCAL_ENDPOINT = 'http://127.0.0.1:8080/v3/content';

export default function createColorSearchProxy(apiKey, fetchRequest = fetch, gatewayToken = '') {
  if (!apiKey) throw new Error('Set XCS_API_KEY before starting the local Color search proxy.');

  return createServer(async (request, response) => {
    const { origin } = request.headers;
    if (origin && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) {
      response.writeHead(403).end();
      return;
    }
    if (origin) response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'x-express-pref-lang, x-express-pref-region-code');
    response.setHeader('Access-Control-Expose-Headers', 'X-Color-Search, X-Request-Id');

    const incoming = new URL(request.url, 'http://localhost');
    if (incoming.pathname !== '/v3/content') {
      response.writeHead(404).end();
      return;
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET, OPTIONS' }).end();
      return;
    }

    const upstream = new URL(gatewayToken ? LOCAL_ENDPOINT : ENDPOINT);
    upstream.search = incoming.search;
    upstream.searchParams.set('collectionId', COLLECTION);
    upstream.searchParams.delete('ax-env');
    const headers = { 'x-api-key': apiKey };
    if (gatewayToken) {
      headers['x-gw-ims-authorization'] = `Bearer ${gatewayToken}`;
      if (!upstream.searchParams.has('colorTolerance')) {
        upstream.searchParams.set('colorTolerance', 'balanced');
      }
    }
    ['x-express-pref-lang', 'x-express-pref-region-code'].forEach((name) => {
      if (request.headers[name]) headers[name] = request.headers[name];
    });

    try {
      const result = await fetchRequest(upstream, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(14000),
      });
      const body = Buffer.from(await result.arrayBuffer());
      ['content-type', 'x-color-search', 'x-request-id'].forEach((name) => {
        const value = result.headers.get(name);
        if (value) response.setHeader(name, value);
      });
      response.writeHead(result.status).end(body);
    } catch (error) {
      const statusCode = error.name === 'TimeoutError' ? 504 : 502;
      response.writeHead(statusCode, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: 'XCS request failed. Check the upstream service and network access.' }));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gatewayToken = process.env.XCS_GATEWAY_TOKEN;
  createColorSearchProxy(process.env.XCS_API_KEY, fetch, gatewayToken).listen(3002, '127.0.0.1', () => {
    process.stdout.write('Local Color search proxy: http://127.0.0.1:3002/v3/content\n');
    process.stdout.write(`Upstream: ${gatewayToken ? LOCAL_ENDPOINT : ENDPOINT}\n`);
  });
}
