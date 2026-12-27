import { afterEach, describe, expect, it, vi } from "vitest";
import swSource from "../src/sw.ts?raw";

type FetchHandler = (event: {
  request: Request;
  respondWith(response: Promise<Response> | Response): void;
  waitUntil(promise: Promise<unknown>): void;
}) => void;

const ORIGIN = "https://resyn.ch";

function cacheKey(request: Request | string): string {
  if (typeof request === "string") return request.startsWith("http") ? request : `${ORIGIN}${request}`;
  return request.url;
}

function basicResponse(body: string, init: ResponseInit = { status: 200 }): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, "type", { value: "basic" });
  return response;
}

function installWorkerGlobals() {
  const cache = new Map<string, Response>();
  const listeners = new Map<string, FetchHandler>();
  const cacheApi = {
    put: async (request: Request | string, response: Response) => {
      cache.set(cacheKey(request), response);
    },
    match: async (request: Request | string) => {
      const key = cacheKey(request);
      return cache.get(key) ?? cache.get(new URL(key).pathname) ?? cache.get(`${ORIGIN}${new URL(key).pathname}`);
    },
    addAll: async () => undefined,
    keys: async () => [],
    delete: async () => true,
  };
  const worker = {
    location: { origin: ORIGIN },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    addEventListener: (type: string, listener: FetchHandler) => {
      listeners.set(type, listener);
    },
  };
  vi.stubGlobal("self", worker);
  vi.stubGlobal("caches", {
    open: async () => cacheApi,
    match: async (request: Request | string) => cacheApi.match(request),
    keys: async () => ["resyn-ch-test"],
    delete: async () => true,
  });
  return { cache, listeners };
}

async function dispatch(handler: FetchHandler, request: Request, waitForBackground = true) {
  let responded: Promise<Response> | Response | undefined;
  const pending: Promise<unknown>[] = [];
  handler({
    request,
    respondWith(response) {
      responded = response;
    },
    waitUntil(promise) {
      pending.push(promise);
    },
  });
  const response = responded ? await responded : undefined;
  if (waitForBackground) await Promise.all(pending);
  return { intercepted: responded !== undefined, response, pending };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("service worker fetch handler", () => {
  it("never intercepts or caches cross-origin calibration requests", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => basicResponse("{\"milliSeconds\":1}"));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    expect(handler).toBeTypeOf("function");

    const request = new Request("https://timeapi.io/api/Time/current/zone?timeZone=UTC");
    const first = await dispatch(handler!, request);
    expect(first.intercepted).toBe(false);
    expect(cache.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    cache.set(request.url, basicResponse("stale"));
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const failed = await dispatch(handler!, request);
    expect(failed.intercepted).toBe(false);
    expect(failed.response).toBeUndefined();
  });

  it("bypasses the cache for same-origin no-store requests", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => basicResponse("fresh"));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    const request = new Request(`${ORIGIN}/`, { cache: "no-store" });
    cache.set(request.url, basicResponse("stale"));
    const result = await dispatch(handler!, request);
    expect(result.intercepted).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await cache.get(request.url)?.text()).toBe("stale");
  });

  it("serves hashed assets and static icons cache-first even when the network hangs", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");

    cache.set(`${ORIGIN}/assets/main-abc123.js`, basicResponse("cached-js"));
    cache.set(`${ORIGIN}/icon-192.png`, basicResponse("cached-icon"));

    const asset = await dispatch(handler!, new Request(`${ORIGIN}/assets/main-abc123.js`), false);
    expect(asset.intercepted).toBe(true);
    expect(await asset.response?.text()).toBe("cached-js");
    expect(fetchMock).not.toHaveBeenCalled();

    const icon = await dispatch(handler!, new Request(`${ORIGIN}/icon-192.png`), false);
    expect(icon.intercepted).toBe(true);
    expect(await icon.response?.text()).toBe("cached-icon");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches and caches hashed assets on a cache miss", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => basicResponse("fresh-css"));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    const request = new Request(`${ORIGIN}/assets/main-abc123.css`);
    const result = await dispatch(handler!, request);
    expect(await result.response?.text()).toBe("fresh-css");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await cache.get(request.url)?.text()).toBe("fresh-css");
  });

  it("serves index.html cache-first for navigations, including query-string URLs", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");

    cache.set(`${ORIGIN}/index.html`, basicResponse("precached-shell"));
    cache.set(`${ORIGIN}/`, basicResponse("precached-root"));

    const home = await dispatch(handler!, new Request(`${ORIGIN}/`), false);
    expect(await home.response?.text()).toBe("precached-shell");
    expect(home.pending.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    const queried = await dispatch(handler!, new Request(`${ORIGIN}/?device=phone&loc=UTC`), false);
    expect(await queried.response?.text()).toBe("precached-shell");
    expect(queried.pending.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect([...cache.keys()].some((key) => key.includes("device=phone"))).toBe(false);

    const index = await dispatch(handler!, new Request(`${ORIGIN}/index.html`), false);
    expect(await index.response?.text()).toBe("precached-shell");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not write redirected or non-basic responses into CACHE", async () => {
    const { cache, listeners } = installWorkerGlobals();
    await import("../src/sw");
    const handler = listeners.get("fetch");

    const redirected = basicResponse("portal");
    Object.defineProperty(redirected, "redirected", { value: true });
    vi.stubGlobal("fetch", vi.fn(async () => redirected));
    const redirectedResult = await dispatch(handler!, new Request(`${ORIGIN}/assets/main-abc123.js`));
    expect(await redirectedResult.response?.text()).toBe("portal");
    expect(cache.has(`${ORIGIN}/assets/main-abc123.js`)).toBe(false);

    const opaque = new Response("cdn", { status: 200 });
    Object.defineProperty(opaque, "type", { value: "opaque" });
    vi.stubGlobal("fetch", vi.fn(async () => opaque));
    const opaqueResult = await dispatch(handler!, new Request(`${ORIGIN}/assets/other-abc123.js`));
    expect(await opaqueResult.response?.text()).toBe("cdn");
    expect(cache.has(`${ORIGIN}/assets/other-abc123.js`)).toBe(false);
  });

  it("falls back to cached index.html when an uncached navigation fails offline", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => {
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    cache.set(`${ORIGIN}/index.html`, basicResponse("offline-shell"));
    const result = await dispatch(handler!, new Request(`${ORIGIN}/?device=phone&loc=UTC`));
    expect(await result.response?.text()).toBe("offline-shell");
    expect([...cache.keys()].some((key) => key.includes("device=phone"))).toBe(false);
  });

  it("does not precache the Open Graph image", () => {
    expect(swSource).not.toContain("/og-image.png");
    expect(swSource).toContain('"/icon-192.png"');
    expect(swSource).toContain("resyn-ch-v1.1.0-__BUILD_HASH__");
    expect(swSource).toContain('response.type === "basic"');
    expect(swSource).toContain("!response.redirected");
  });
});
