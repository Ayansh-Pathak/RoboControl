const CACHE_NAME = 'robocontrol-v1';
const PRECACHE_URLS = [
    './',
    './index.html',
    './mainPage.html',
    './app.js',
    './main.js',
    './styles.css',
    './assets/circle.svg',
    './assets/connection_symbol.svg',
    './assets/connection_symbol-animated.svg',
    './assets/button images/down-button.svg',
    './assets/button images/go.svg',
    './assets/button images/left-button.svg',
    './assets/button images/right-button.svg',
    './assets/button images/stop.svg',
    './assets/button images/up-button.svg'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(cacheNames => Promise.all(
                cacheNames
                    .filter(cacheName => cacheName.startsWith('robocontrol-') && cacheName !== CACHE_NAME)
                    .map(cacheName => caches.delete(cacheName))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        caches.open(CACHE_NAME).then(cache =>
            cache.match(event.request, { ignoreSearch: true })
                .then(cachedResponse => cachedResponse || fetch(event.request).catch(error => {
                    if (event.request.mode === 'navigate') {
                        return cache.match('./index.html');
                    }
                    throw error;
                }))
        )
    );
});