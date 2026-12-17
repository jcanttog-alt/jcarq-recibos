// Guarda o app inteiro no aparelho para funcionar sem sinal.
const VERSAO = 'jcarq-recibos-v5';
const ARQUIVOS = ['./', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/banco.js', 'js/valores.js', 'js/pix.js', 'js/qr.js', 'js/pdf.js', 'js/documento.js', 'js/contrato.js', 'js/app.js',
  'fonts/Ubuntu-Regular.ttf', 'fonts/Ubuntu-Medium.ttf', 'fonts/Ubuntu-Bold.ttf',
  'img/logo.png', 'img/monograma-claro.png', 'img/icon-192.png', 'img/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('jcarq-recibos-') && k !== VERSAO).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
// Responde na hora com a cópia do aparelho e atualiza em segundo plano: a novidade vale na abertura seguinte.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const cache = caches.open(VERSAO);
  const rede = cache.then(c => fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }));
  e.respondWith(cache.then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || rede));
  e.waitUntil(rede.catch(() => { }));
});
