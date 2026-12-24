const CACHE = 'kairos-v124';   // aggiornala insieme ad APP_VERSION in js/core.js
const SHELL = ['./', 'index.html',
  'css/base.css', 'css/layout.css', 'css/face.css', 'css/panels.css', 'css/overlays.css', 'css/symposium.css', 'manifest.webmanifest',
  'js/android.js', 'js/core.js', 'js/emotions.js', 'js/face.js', 'js/actions.js', 'js/render.js', 'js/hands.js', 'js/fx.js', 'js/interaction.js', 'js/llm.js', 'js/voice.js', 'js/mic.js', 'js/tts-cloud.js', 'js/vision.js', 'js/agent.js', 'js/apps.js', 'js/files.js', 'js/phone.js', 'js/spotify.js', 'js/geo.js', 'js/contacts.js', 'js/conversation.js', 'js/dialog.js', 'js/symposium.js', 'js/symreport.js', 'js/symlive.js', 'js/symcards.js', 'js/symlab.js', 'js/props.js', 'js/ui.js', 'js/main.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'kairos-tts').map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;               // chiamate alle API LLM: mai in cache
  const url = new URL(req.url);
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !isFont) return;
  // app shell: rete prima (aggiornamenti), cache come riserva offline. I file dell'app saltano la cache HTTP
  // del browser, così pagina e codice arrivano sempre della stessa versione
  e.respondWith(
    fetch(isFont ? req : new Request(req, { cache: 'no-cache' })).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});

// notifiche di sveglie e promemoria: toccandole si torna su Kairos
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
