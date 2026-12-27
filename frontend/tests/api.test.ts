import { afterEach, describe, expect, it, vi } from "vitest";
import { BloodProbeApi } from "../src/api";

afterEach(() => vi.unstubAllGlobals());

describe("BloodProbeApi", () => {
  it("uses same-origin paths, bearer auth, and backend pagination values", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [], limit: 25, offset: 50 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const api = new BloodProbeApi("memory-only-secret");

    await expect(api.history("api / one", 25, 50)).resolves.toEqual({ items: [], limit: 25, offset: 50 });

    const [input, init] = fetchMock.mock.calls[0] as [RequestInfo | URL, RequestInit];
    expect(String(input)).toContain("/api/v1/projects/api%20%2F%20one/history?limit=25&offset=50");
    expect(String(input)).not.toContain("memory-only-secret");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer memory-only-secret");
    expect(init.cache).toBe("no-store");
    expect(init.credentials).toBe("same-origin");
  });

  it("surfaces unauthorized API responses with status and safe message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "valid bearer token required" }), { status: 401 })));
    await expect(new BloodProbeApi("bad-token").listProjects()).rejects.toMatchObject({ status: 401, message: "valid bearer token required" });
  });

  it("turns offline fetch failures into an actionable API error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network down")));
    await expect(new BloodProbeApi("memory-only-secret").listProjects()).rejects.toMatchObject({ status: null, message: "BloodProbe API is offline or unreachable." });
  });

  it("creates projects with the backend request contract", async () => {
    const project = { id: "catalog", name: "Catalog", created_at_ms: 10 };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(project), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new BloodProbeApi("token").createProject({ id: "catalog", name: "Catalog" })).resolves.toEqual(project);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ id: "catalog", name: "Catalog" }));
  });

  it("uses the server's snapshot pagination limit and offset", async () => {
    const page = { items: [], limit: 25, offset: 50 };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new BloodProbeApi("memory-only-secret").listSnapshots("catalog", 25, 50)).resolves.toEqual(page);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/api/v1/projects/catalog/snapshots?limit=25&offset=50");
  });

  it("sends exact comparison options through the backend comparison contract", async () => {
    const report = { ignored_headers: ["date", "cf-ray"], differences: [], assertions: [], explanations: [] };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(report), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const api = new BloodProbeApi("token");
    await expect(api.compare("catalog", {
      run_id: "compare-1",
      baseline_id: "base",
      candidate_id: "candidate",
      assertions: [],
      compare_options: { ignored_headers: ["date", "cf-ray"] },
    })).resolves.toEqual(report);
    const [input, init] = fetchMock.mock.calls[0] as [RequestInfo | URL, RequestInit];
    expect(String(input)).toBe("/api/v1/projects/catalog/comparisons");
    expect(JSON.parse(String(init.body))).toMatchObject({ compare_options: { ignored_headers: ["date", "cf-ray"] } });
  });

  it("loads and atomically saves validated network settings through authenticated API routes", async () => {
    const view = {
      settings: {
        local_api_access_enabled: true,
        external_api_access_enabled: false,
        state_changing_requests_enabled: false,
        authorized_origins: ["http://127.0.0.1:18088"],
        request_timeout_ms: 10000,
        max_response_bytes: 8388608,
      },
      local_access_permitted: true,
      external_access_permitted: false,
      state_changes_permitted: false,
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(view), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(view), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const api = new BloodProbeApi("memory-only-secret");

    await expect(api.networkSettings()).resolves.toEqual(view);
    await expect(api.updateNetworkSettings(view.settings)).resolves.toEqual(view);

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/api/v1/settings/network");
    const [input, init] = fetchMock.mock.calls[1] as [RequestInfo | URL, RequestInit];
    expect(String(input)).toBe("/api/v1/settings/network");
    expect(init.method).toBe("PUT");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer memory-only-secret");
    expect(init.body).toBe(JSON.stringify(view.settings));
    expect(String(init.body)).not.toContain("memory-only-secret");
  });

  it("surfaces server rejection when network settings exceed operator permission", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "external access is disabled by server policy" }), { status: 403 })));
    await expect(new BloodProbeApi("token").updateNetworkSettings({
      local_api_access_enabled: true,
      external_api_access_enabled: true,
      state_changing_requests_enabled: false,
      authorized_origins: ["https://dummyjson.com"],
      request_timeout_ms: 10000,
      max_response_bytes: 8388608,
    })).rejects.toMatchObject({ status: 403, message: "external access is disabled by server policy" });
  });
});
