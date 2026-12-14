// Garde l'application sur l'appareil. Changer VERSION à chaque mise à jour : les téléphones la récupèrent seuls.
// Les gros fichiers (détection, polices) ont leur propre cache et ne sont pas retéléchargés ; changer LOURD s'ils changent.
const VERSION = 'repete-18', LOURD = 'repete-lourd-1';
const CODE = ['./', 'style.css', 'moteur.js', 'vision.js', 'app.js', 'manifest.webmanifest'];
const GROS = ['lib/tf.min.js', 'modele/movenet-lightning.json', 'modele/movenet-lightning.bin', 'modele/movenet-multipose.json', 'modele/movenet-multipose.bin', 'icones/180.png', 'icones/192.png', 'icones/512.png', 'polices/barlow-condensed-latin-600-normal.woff2', 'polices/barlow-condensed-latin-700-normal.woff2', 'polices/barlow-latin-500-normal.woff2', 'polices/barlow-latin-700-normal.woff2'];
async function installer() {
  await (await caches.open(VERSION)).addAll(CODE.map(u => new Request(u, { cache: 'reload' })));
  const c = await caches.open(LOURD);
  for (const u of GROS) if (!await c.match(u)) await c.add(u);
}
self.addEventListener('install', e => e.waitUntil(installer().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('repete-') && x !== VERSION && x !== LOURD).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'version') e.source.postMessage({ version: VERSION.split('-')[1] }); });
async function servir(q) {
  for (const n of [VERSION, LOURD]) { const r = await (await caches.open(n)).match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }); if (r) return r; }
  return fetch(q);
}
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(servir(e.request)); });
