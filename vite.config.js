import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const shellAssets = ['index.html', 'manifest.webmanifest', 'icons/favicon.ico', 'icons/apple-touch-icon.png', 'icons/pwa-192.png', 'icons/pwa-512.png', 'icons/pwa-maskable-512.png'];

export default defineConfig(({ command, isPreview }) => ({
  // Keep the live Vite page away from the offline worker's cached root navigation.
  base: command === 'serve' && !isPreview ? '/dev/' : './',
  worker: { format: 'es' },
  plugins: [{
    name: 'locker-offline-shell',
    apply: 'build',
    transformIndexHtml() {
      const policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'";
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    },
    generateBundle(_, bundle) {
      const files = [...new Set([...shellAssets, ...Object.keys(bundle)])].filter(name => !name.endsWith('.map')).sort();
      const hash = createHash('sha256');
      for (const name of files) {
        const item = bundle[name];
        const contents = item ? (item.type === 'chunk' ? item.code : item.source) : readFileSync(new URL(name === 'index.html' ? './index.html' : `./public/${name}`, import.meta.url));
        hash.update(`${name}\n`).update(contents);
      }
      const version = hash.digest('hex').slice(0, 16);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const version = ${JSON.stringify(version)};
const paths = ${JSON.stringify(files)};
const scope = new URL(self.registration.scope);
const cachePrefix = 'locker-shell-' + encodeURIComponent(scope.pathname) + ':';
const cacheName = cachePrefix + version;
const appUrl = new URL('./index.html', self.registration.scope).href;
const allowed = new Set(paths.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...allowed].map(url => new Request(url, {cache:'reload'}))))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  url.search = '';
  const key = request.mode === 'navigate' && url.href === scope.href ? appUrl : url.href;
  if (allowed.has(key)) {
    // Only known static app assets are cached. They are independent of request headers.
    event.respondWith(caches.open(cacheName).then(cache => cache.match(key, {ignoreVary:true})).then(hit => hit || fetch(request)));
  }
});
`.trim() });
    },
  }],
}));
