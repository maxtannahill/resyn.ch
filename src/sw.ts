type WorkerScope = {
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  location: { origin: string };
  addEventListener(type: "install" | "activate", listener: (event: WorkerEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: WorkerFetchEvent) => void): void;
};

interface WorkerEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerFetchEvent extends WorkerEvent {
  request: Request;
  respondWith(response: Promise<Response> | Response): void;
}

const worker = self as unknown as WorkerScope;

const CACHE = "resyn-ch-v1.1.0-__BUILD_HASH__";
const PRECACHE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
  "__PRECACHE_ASSETS__",
];

const STATIC_CACHE_PATHS = new Set([
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
]);

worker.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => worker.skipWaiting()),
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("resyn-ch-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => caches.open(CACHE)).then((cache) => cache.keys().then((requests) => Promise.all(requests.filter((request) => !precacheHas(request)).map((request) => cache.delete(request))))).then(() => worker.clients.claim()),
  );
});

export function handleServiceWorkerFetch(event: WorkerFetchEvent): void {
  const request = event.request;
  if (request.cache === "no-store") return;
  if (request.method !== "GET") return;
  if (new URL(request.url).origin !== worker.location.origin) return;
  if (isNavigation(request) || isIndexPath(request)) {
    event.respondWith(navigationCacheFirst(request));
    return;
  }
  if (isCacheFirstRequest(request)) {
    event.respondWith(cacheFirst(request, event));
    return;
  }
  event.respondWith(networkFirst(request, event));
}

worker.addEventListener("fetch", handleServiceWorkerFetch);

async function cacheFirst(request: Request, event: WorkerFetchEvent): Promise<Response> {
  const cached = await matchActiveCache(request);
  if (cached) return cached.clone();
  try {
    const response = await fetch(request);
    if (canCacheResponse(response)) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined));
    }
    return response;
  } catch {
    return Response.error();
  }
}

async function navigationCacheFirst(request: Request): Promise<Response> {
  const cached = await matchPrecachedShell();
  if (cached) return cached.clone();
  try {
    const response = await fetch(request);
    if (canCacheResponse(response) && isCanonicalShellRequest(request)) {
      const copy = response.clone();
      await caches.open(CACHE).then((cache) => cache.put("/index.html", copy)).catch(() => undefined);
    }
    return response;
  } catch {
    const fallback = await matchPrecachedShell();
    if (fallback) return fallback.clone();
    return Response.error();
  }
}

async function networkFirst(request: Request, event: WorkerFetchEvent): Promise<Response> {
  try {
    const response = await fetch(request);
    if (canCacheResponse(response)) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined));
    }
    return response;
  } catch {
    const cached = await matchActiveCache(request);
    if (cached) return cached.clone();
    if (isNavigation(request)) {
      const fallback = await matchPrecachedShell();
      if (fallback) return fallback.clone();
    }
    return Response.error();
  }
}

async function matchActiveCache(request: Request | string): Promise<Response | undefined> {
  const cache = await caches.open(CACHE);
  return cache.match(request);
}

async function matchPrecachedShell(): Promise<Response | undefined> {
  return await matchActiveCache("/index.html") ?? await matchActiveCache("/");
}

function canCacheResponse(response: Response): boolean {
  return response.ok && response.type === "basic" && !response.redirected;
}

function isCanonicalShellRequest(request: Request): boolean {
  const url = new URL(request.url);
  return (url.pathname === "/" || url.pathname === "/index.html") && url.search === "";
}

function precacheHas(request: Request): boolean {
  const url = new URL(request.url);
  return PRECACHE.includes(url.pathname) || PRECACHE.includes(request.url);
}

function isNavigation(request: Request): boolean {
  return request.mode === "navigate" || request.destination === "document";
}

function isIndexPath(request: Request): boolean {
  const path = new URL(request.url).pathname;
  return path === "/" || path === "/index.html";
}

function isCacheFirstRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/assets/") && /\.(?:js|css)$/.test(url.pathname)) return true;
  if (STATIC_CACHE_PATHS.has(url.pathname)) return true;
  return request.destination === "script" || request.destination === "style" || request.destination === "image" || request.destination === "manifest";
}
