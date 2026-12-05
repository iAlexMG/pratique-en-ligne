'use strict';
// Le service de hors-ligne. La construction y écrit le préfixe de l'application, sa version et la
// liste de ses fichiers : chaque publication change ce fichier, le navigateur installe la nouvelle
// version au retour en ligne, et l'ancienne sert jusque-là. Il ne touche qu'aux caches qui portent
// le préfixe de l'application, jamais à ceux d'une voisine servie par la même origine.
const PREFIXE = 'pratique-en-ligne';
const VERSION = '2026-12-04.75dc34f297';
const CACHE_SITE = PREFIXE + '-site-' + VERSION;
const CACHE_MODULES = PREFIXE + '-modules';
const FICHIERS = ["./", "./index.html", "./contenu.bin", "./manifest.webmanifest", "./icones/icone_192.png", "./icones/icone_512.png", "./icones/icone_masquable_512.png", "./icones/icone_apple_180.png"];

self.addEventListener('install', (evenement) => {
  evenement.waitUntil((async () => {
    const cache = await caches.open(CACHE_SITE);
    await cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil((async () => {
    for (const nom of await caches.keys()) {
      if (nom.startsWith(PREFIXE + '-site-') && nom !== CACHE_SITE) await caches.delete(nom);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evenement) => {
  const demande = evenement.request;
  if (demande.method !== 'GET') return;
  const url = new URL(demande.url);

  // Le site : la version en cache d'abord, le réseau pour le reste.
  if (url.origin === self.location.origin) {
    evenement.respondWith((async () => {
      const cache = await caches.open(CACHE_SITE);
      const trouve = await cache.match(demande, { ignoreSearch: true });
      if (trouve) return trouve;
      if (demande.mode === 'navigate') {
        const accueil = await cache.match('./');
        if (accueil) return accueil;
      }
      return fetch(demande);
    })());
    return;
  }

  // Le moteur SQL, chez jsDelivr, à version épinglée donc immuable : son propre cache d'abord. Les
  // modules (+esm) se gardent ici ; le moteur lui-même, l'application le garde dans le sien.
  if (url.hostname === 'cdn.jsdelivr.net') {
    evenement.respondWith((async () => {
      const cache = await caches.open(CACHE_MODULES);
      const trouve = await cache.match(demande);
      if (trouve) return trouve;
      const reponse = await fetch(demande);
      if (reponse.ok && url.pathname.endsWith('/+esm')) await cache.put(demande, reponse.clone());
      return reponse;
    })());
  }
});
