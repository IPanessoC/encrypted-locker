import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const base = process.argv[2] ?? '/';
assert.match(base, /^\/([^/?#]+\/)*$/, 'Usa una ruta base como / o /repositorio/.');
const site = new URL(base, 'https://pages-test.github.io');
const dist = new URL('../dist/', import.meta.url);
const file = name => readFileSync(new URL(name, dist), 'utf8');
const html = file('index.html');
const manifest = JSON.parse(file('manifest.webmanifest'));

function appResource(href, origin = site) {
  const url = new URL(href, origin);
  assert.equal(url.origin, site.origin, `Recurso externo: ${href}`);
  assert.ok(url.pathname.startsWith(base), `El recurso ${href} queda fuera de ${base}.`);
  const filename = url.pathname.slice(base.length);
  assert.ok(statSync(new URL(filename, dist)).isFile(), `Falta ${filename}.`);
  return url.href;
}

for (const match of html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) appResource(match[1]);
const manifestUrl = new URL('manifest.webmanifest', site);
assert.equal(new URL(manifest.start_url, manifestUrl).href, site.href);
assert.equal(new URL(manifest.scope, manifestUrl).href, site.href);
for (const icon of manifest.icons) appResource(icon.src, manifestUrl);

const handlers = new Map();
const cachePrefix = `locker-shell-${encodeURIComponent(site.pathname)}:`;
const previous = `${cachePrefix}previous`;
const otherScope = new URL('__other-project__/', site);
const other = `locker-shell-${encodeURIComponent(otherScope.pathname)}:active`;
const deleted = [];
const installed = [];
let foundCache;
const cache = {
  async addAll(requests) { installed.push(...requests.map(request => appResource(request.url))); },
  async match(url) { return installed.includes(url) ? { url } : undefined; },
};
runInNewContext(file('sw.js'), {
  URL,
  Request,
  self: { registration: { scope: site.href }, clients: { async claim() {} }, addEventListener: (event, handler) => handlers.set(event, handler) },
  caches: {
    async open(name) { foundCache = name; return cache; },
    async keys() { return [foundCache, previous, other]; },
    async delete(name) { deleted.push(name); },
  },
  fetch() { throw new Error('La prueba se ejecuta sin red.'); },
});

function dispatch(event, fields = {}) {
  let result;
  const capture = promise => { result = promise; };
  handlers.get(event)({ ...fields, waitUntil: capture, respondWith: capture });
  return result;
}

await dispatch('install');
assert.ok(foundCache.startsWith(cachePrefix));
assert.ok(installed.some(url => /\/assets\/vault-worker-/.test(url)), 'Falta el worker de cifrado en la caché.');
assert.ok(installed.some(url => /\/assets\/main-/.test(url)), 'Falta el módulo de la bóveda en la caché.');
await dispatch('activate');
assert.deepEqual(deleted, [previous], 'La activación solo debe limpiar cachés de este sitio.');
const request = (url, mode) => ({ request: { method: 'GET', mode, url } });
assert.equal((await dispatch('fetch', request(site.href, 'navigate'))).url, new URL('index.html', site).href);
for (const url of installed) assert.equal((await dispatch('fetch', request(url, 'cors'))).url, url);
assert.equal(dispatch('fetch', request(otherScope.href, 'navigate')), undefined);

console.log(`GitHub Pages ${base} · recursos, iconos, inicio y caché sin conexión verificados.`);
