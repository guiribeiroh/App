// Service worker: deixa o app abrir rápido e funcionar com sinal fraco no mercado.
// Os dados NÃO passam por aqui: a lista vem do Firestore (nuvem) com cache próprio.
const VERSAO = 'lm-v1';
const ARQUIVOS = [
  './', 'index.html', 'css/app.css', 'js/app.js', 'js/nuvem.js', 'js/categorias.js', 'js/ocr.js',
  'js/graficos.js', 'js/config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // nunca intercepta o banco de dados
  if (url.hostname.endsWith('googleapis.com') || url.hostname.includes('firebase')) return;
  const mesmo = url.origin === self.location.origin;
  const cdn = /gstatic\.com|jsdelivr\.net|fonts\.googleapis|tessdata|projectnaptha/.test(url.hostname);
  if (mesmo) {
    // rede primeiro (pega atualizações), cache se estiver sem sinal
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) { const cp = r.clone(); caches.open(VERSAO).then((c) => c.put(req, cp)); }
          return r;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./'))),
    );
  } else if (cdn) {
    // bibliotecas versionadas: cache primeiro
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((r) => {
        if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VERSAO + '-cdn').then((c) => c.put(req, cp)); }
        return r;
      })),
    );
  }
});
