// Service worker mínimo: permite instalar o comando como app no Android (PWA).
const C = 'risca-ctrl-v8';
const FILES = ['./', 'index.html', 'comando.css', 'comando.js', 'manifest.webmanifest', 'icon.svg', '../config.js', '../../shared/config.js', '../quadro.js', '../palavras.js', '../i18n.js', '../anfitriao.js', '../../shared/online.js', '../../shared/sair.js', '../../vendor/peerjs.min.js', '../palavras/pt.js', '../palavras/pt-BR.js', '../palavras/en.js', '../palavras/es.js', '../palavras/fr.js', '../palavras/de.js', '../palavras/zh.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // pergunta sempre ao servidor se há versão nova (sem isto o Chrome usava a cópia guardada até 1 hora)
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => caches.match(e.request)));
});
