/* Control Mensual · Service Worker
   - Guarda la app en el equipo para que abra sin internet.
   - Los DATOS del usuario NO pasan por aquí: viven en su navegador (localStorage / IndexedDB).
   - Para publicar una versión nueva, cambia VERSION: los usuarios verán el aviso "Actualizar". */

const VERSION = 'v1.3.0';
const CACHE = 'control-mensual-' + VERSION;

/* Archivos imprescindibles: si falta alguno, la instalación falla */
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  './fonts/plus-jakarta-sans-latin-ext-wght-normal.woff2'
];
/* Archivos opcionales (la nube): si faltan en el sitio, la app se instala igual */
const OPCIONALES = [
  './nube-config.js',
  './supabase-lib.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      cache.addAll(PRECACHE).then(() =>
        Promise.all(OPCIONALES.map(url => cache.add(url).catch(() => null)))
      )
    )
  );
  /* No se llama a skipWaiting() aquí: la versión nueva espera a que el usuario toque "Actualizar",
     para no recargar la app en medio de un registro. */
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith('control-mensual-') && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.tipo === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // solo archivos propios

  /* Páginas: primero la red (para tener siempre lo último); si no hay internet, la copia guardada */
  if (req.mode === 'navigate') {
    event.respondWith(paginaConRespaldo(req));
    return;
  }

  /* La configuración de la nube puede cambiar: primero internet, y si no hay, la copia guardada */
  if (url.pathname.endsWith('/nube-config.js')) {
    event.respondWith(
      fetch(req).then(respuesta => {
        if (respuesta.ok) { const copia = respuesta.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
        return respuesta;
      }).catch(() => caches.match(req))
    );
    return;
  }

  /* Íconos, fuentes y demás: primero la copia guardada */
  event.respondWith(
    caches.match(req).then(guardado => {
      if (guardado) return guardado;
      return fetch(req).then(respuesta => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE).then(c => c.put(req, copia));
        }
        return respuesta;
      });
    })
  );
});

async function paginaConRespaldo(req) {
  try {
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), 4000);
    const respuesta = await fetch(req, { signal: control.signal });
    clearTimeout(limite);
    if (respuesta.ok) {
      const cache = await caches.open(CACHE);
      cache.put('./index.html', respuesta.clone());
    }
    return respuesta;
  } catch (error) {
    return (await caches.match(req, { ignoreSearch: true }))
        || (await caches.match('./index.html'))
        || (await caches.match('./'));
  }
}
