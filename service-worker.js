/// <reference lib="webworker" />

const CACHE_NAME = 'RoboControl-v3';
const CACHE_PREFIX = 'RoboControl-';
const GET_METHOD = 'GET';
const NAVIGATION_MODE = 'navigate';
const PRECACHE_URLS = [
    './',
    './index.html',
    './mainPage.html',
    './index.js',
    './app.js',
    './styles.css',
    './assets/circle.svg',
    './assets/connection_symbol.svg',
    './assets/connection_symbol-animated.svg',
    './assets/button images/go.svg',
    './assets/button images/stop.svg'
];

/** @type {ServiceWorkerGlobalScope} */
const serviceWorker = /** @type {any} */ (self);

serviceWorker.addEventListener('install', handleInstall);
serviceWorker.addEventListener('activate', handleActivate);
serviceWorker.addEventListener('fetch', handleFetch);

/** @param {ExtendableEvent} event */
function handleInstall(event) {
    const installation = installApplication();
    event.waitUntil(installation);
}

async function installApplication() {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS);
    await serviceWorker.skipWaiting();
}

/** @param {ExtendableEvent} event */
function handleActivate(event) {
    const activation = activateApplication();
    event.waitUntil(activation);
}

async function activateApplication() {
    const cacheNames = await caches.keys();

    for (const cacheName of cacheNames) {
        if (cacheName.startsWith(CACHE_PREFIX) && cacheName !== CACHE_NAME) {
            await caches.delete(cacheName);
        }
    }

    await serviceWorker.clients.claim();
}

/** @param {FetchEvent} event */
function handleFetch(event) {
    const request = event.request;
    const requestUrl = new URL(request.url);
    const isSameOriginGet = GET_METHOD === request.method
        && requestUrl.origin === serviceWorker.location.origin;

    if (isSameOriginGet) {
        const response = getResponse(request);
        event.respondWith(response);
    }
}

/** @param {Request} request @returns {Promise<Response>} */
async function getResponse(request) {
    const cache = await caches.open(CACHE_NAME);
    let response = await cache.match(request, { ignoreSearch: true });

    if (!response) {
        try {
            response = await fetch(request);
        } catch (error) {
            if (NAVIGATION_MODE !== request.mode) {
                throw error;
            }

            response = await cache.match('./index.html');
            if (!response) {
                throw new Error('No cached page is available for offline navigation.');
            }
        }
    }

    return response;
}