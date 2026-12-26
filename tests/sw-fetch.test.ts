import { afterEach, describe, expect, it, vi } from "vitest";

type FetchHandler = (event: {
  request: Request;
  respondWith(response: Promise<Response> | Response): void;
  waitUntil(promise: Promise<unknown>): void;
}) => void;

const ORIGIN = "https://resyn.ch";

function installWorkerGlobals() {
  const cache = new Map<string, Response>();
  const listeners = new Map<string, FetchHandler>();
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
    open: async () => ({
      put: async (request: Request, response: Response) => {
        cache.set(request.url, response);
      },
      addAll: async () => undefined,
      keys: async () => [],
      delete: async () => true,
    }),
    match: async (request: Request | string) => cache.get(typeof request === "string" ? request : request.url),
    keys: async () => ["resyn-ch-test"],
    delete: async () => true,
  });
  return { cache, listeners };
}

async function dispatch(handler: FetchHandler, request: Request) {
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
  await Promise.all(pending);
  return { intercepted: responded !== undefined, response };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("service worker fetch handler", () => {
  it("never intercepts or caches cross-origin calibration requests", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => new Response("{\"milliSeconds\":1}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    expect(handler).toBeTypeOf("function");

    const request = new Request("https://timeapi.io/api/Time/current/zone?timeZone=UTC");
    const first = await dispatch(handler!, request);
    expect(first.intercepted).toBe(false);
    expect(cache.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    cache.set(request.url, new Response("stale", { status: 200 }));
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const failed = await dispatch(handler!, request);
    expect(failed.intercepted).toBe(false);
    expect(failed.response).toBeUndefined();
  });

  it("bypasses the cache for same-origin no-store requests", async () => {
    const { cache, listeners } = installWorkerGlobals();
    const fetchMock = vi.fn(async () => new Response("fresh", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await import("../src/sw");
    const handler = listeners.get("fetch");
    const request = new Request(`${ORIGIN}/`, { cache: "no-store" });
    cache.set(request.url, new Response("stale", { status: 200 }));
    const result = await dispatch(handler!, request);
    expect(result.intercepted).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await cache.get(request.url)?.text()).toBe("stale");
  });
});
