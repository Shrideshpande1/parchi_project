/**
 * `vite preview` for the browser suites, pointed at the test API.
 *
 * The suites run against the disposable chitti_e2e database on :4100, while
 * .env points the proxy at whatever API you develop against. Relying on .env
 * means a stale value silently sends the tests at the wrong database, so this
 * sets the target explicitly.
 */
process.env.API_PROXY_TARGET = process.env.E2E_API_TARGET || 'http://localhost:4100';

const { preview } = await import('vite');
const server = await preview({ preview: { port: 4173, strictPort: true } });

console.log(`preview on http://localhost:4173 -> ${process.env.API_PROXY_TARGET}`);
server.printUrls();
