// Service worker mínimo: permite instalar o comando como app no Android (PWA).
const C = 'luz-ctrl-v7';
const FILES = ['./', 'index.html', 'comando.css', 'comando.js', 'minijogos.js', 'manifest.webmanifest', 'icon.svg', '../config.js', '../../shared/config.js', '../mapa.js', '../i18n.js', '../bone.js', '../anfitriao.js', '../../shared/online.js', '../../shared/sair.js', '../../vendor/peerjs.min.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
