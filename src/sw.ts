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

const CACHE = "resyn-ch-__BUILD_HASH__";
const PRECACHE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/og-image.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
  "__PRECACHE_ASSETS__",
];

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
  event.respondWith(networkFirst(request, event));
}

worker.addEventListener("fetch", handleServiceWorkerFetch);

async function networkFirst(request: Request, event: WorkerFetchEvent): Promise<Response> {
  const fresh = isLiveRequest(request);
  try {
    const response = await fetch(fresh ? new Request(request, { cache: "no-store" }) : request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined));
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (isNavigation(request)) {
      const fallback = await caches.match("/index.html") ?? await caches.match("/");
      if (fallback) return fallback;
    }
    return Response.error();
  }
}

function precacheHas(request: Request): boolean {
  const url = new URL(request.url);
  return PRECACHE.includes(url.pathname) || PRECACHE.includes(request.url);
}

function isNavigation(request: Request): boolean {
  return request.mode === "navigate" || request.destination === "document";
}

function isLiveRequest(request: Request): boolean {
  if (isNavigation(request)) return true;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin) return false;
  return request.destination === "script" || request.destination === "style" || /\.(?:js|css)$/.test(url.pathname);
}
