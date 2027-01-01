const CACHE_NAME = 'trono-de-sangue-v48';
const CORE = ['./', './index.html', './style.css', './game.js', './extras.js', './loja-extra.js', './reino-expansao.js', './cronicas-pack.js', './salvage-system.js', './speedups.js', './world-rpg-systems.js', './daily-missions.js', './daily-login-streak.js', './addictive-trio.js', './heroes-gacha.js', './world-map-data.js', './world-expeditions.js', './salvage-combat.js', './online-client.js', './ui-hud-layout.js', './player-profile.js', './citadel-live.js', './citadel-systems.js', './castle-skins.js', './citadel-quick-dock.js', './citadel-3d.js', './manifest.json'];
const OPTIONAL = [
  './assets/castle-classic.png',
  './assets/castle-glacial.png?v=48',
  './assets/castle-elf.png',
  './assets/castle-desert.png',
  './assets/castle-obsidian.png',
  './assets/castle-celestial.png',
  './assets/world/1798574600033.png',
  './assets/world/caravana_dourada.png',
  './assets/world/javali-selvagem.png',
  './assets/world/urso-das-cavernas.png',
  './assets/world/serpente-gigante.png',
  './assets/world/aguia-gigante.png',
  './assets/world/grifo-das-montanhas.png',
  './assets/world/hidra-do-pantano.png',
  './assets/hero_sheet.webp?v=48',
  './assets/heroes/alaric.png',
  './assets/heroes/lyra.png',
  './assets/heroes/kael.png',
  './assets/heroes/bram.png',
  './assets/heroes/cedric.png',
  './assets/heroes/helena.png',
  './assets/heroes/isolde.png',
  './assets/heroes/thrain.png',
  './assets/heroes/valerius.png',
  './assets/heroes/nyx.png',
  './assets/heroes/aurelion.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE).catch(() => {});
      await Promise.allSettled(OPTIONAL.map((url) =>
        fetch(url).then((res) => (res && res.ok ? cache.put(url, res) : null)).catch(() => null)
      ));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
  );
});
