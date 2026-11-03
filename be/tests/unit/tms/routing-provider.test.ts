import { afterEach, describe, expect, it, vi } from "vitest";
import { createOsrmRoutingProvider } from "../../../src/modules/tms/services/routing-provider.js";

const points = [
  { latitude: 10.7769, longitude: 106.7009 },
  { latitude: 21.0285, longitude: 105.8542 },
];

const osrmBody = {
  routes: [
    {
      geometry: { coordinates: [[106.7009, 10.7769], [105.8542, 21.0285]] },
      distance: 1629467.6,
      duration: 76447.5,
    },
  ],
};

const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("OSRM routing provider", () => {
  it("reads the geometry, distance and duration of the first route", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(osrmBody)));
    const provider = createOsrmRoutingProvider({ baseUrl: "https://osrm.test/", timeoutMs: 1_000 });

    const answer = await provider.route(points);

    expect(provider.name).toBe("osrm:driving");
    expect(answer).toMatchObject({ distanceM: 1629467.6, durationS: 76447.5 });
    expect(answer?.coordinates).toHaveLength(2);
    const url = String(vi.mocked(fetch).mock.calls[0]?.[0]);
    expect(url).toBe("https://osrm.test/route/v1/driving/106.7009,10.7769;105.8542,21.0285?overview=full&geometries=geojson&steps=false");
  });

  it("retries once, because a public provider can drop a single request", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockResolvedValueOnce(jsonResponse(osrmBody));
    vi.stubGlobal("fetch", fetchMock);

    const answer = await createOsrmRoutingProvider({ baseUrl: "https://osrm.test", timeoutMs: 1_000 }).route(points);

    expect(answer?.coordinates).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after the second failure instead of returning a straight line", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ code: "NoSegment" }, 400));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createOsrmRoutingProvider({ baseUrl: "https://osrm.test", timeoutMs: 1_000 }).route(points)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refuses an unusable body and a single point", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ routes: [{ geometry: { coordinates: [[106.7, 10.7]] }, distance: 1, duration: 1 }] })));
    const provider = createOsrmRoutingProvider({ baseUrl: "https://osrm.test", timeoutMs: 1_000 });

    await expect(provider.route(points)).resolves.toBeNull();
    await expect(provider.route([points[0]!])).resolves.toBeNull();
  });
});
