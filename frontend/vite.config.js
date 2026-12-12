import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Generates sw.js at build time so app assets and viewed map tiles work offline
const offlinePlugin = () => ({
  name: 'offline-sw',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = [
      '/',
      ...Object.keys(bundle)
        .filter((f) => f !== 'index.html')
        .map((f) => '/' + f),
    ];
    const source = `const CACHE = 'survimap-v1-${Date.now()}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request.mode === 'navigate' ? '/' : e.request, { ignoreVary: true }))
    );
    return;
  }
  if (url.hostname.endsWith('openstreetmap.org') || url.hostname.endsWith('opentopomap.org')) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request))
    );
  }
});`;
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), offlinePlugin()],
  server: {
    port: 5173,
  },
});
