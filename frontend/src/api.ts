export type HttpMethod = "Get" | "Head" | "Post" | "Put" | "Patch" | "Delete" | "Options";
export type Verdict = "Pass" | "PassWithWarnings" | "Fail" | "Inconclusive";
export type Severity = "Info" | "Warning" | "Error" | "Critical";
export type Maybe<T> = T | null | { Some: T } | { None: null };

export interface Project {
  id: string;
  name: string;
  created_at_ms: number;
}

export interface Header { name: string; value: string }

export interface HttpResponse {
  status_code: number;
  headers: Header[];
  body: string;
}

export interface Snapshot {
  format_version: number;
  id: string;
  captured_at_ms: number;
  duration_ms: number;
  request: { method: HttpMethod; url: string; headers: Header[]; body: Maybe<string> };
  // Blood 0.0.23 serializes tuple enum payloads as an object with key "0".
  outcome: { Response: { 0: HttpResponse } } | { Failed: { 0: Record<string, unknown> } };
}

export interface StoredSnapshot {
  id: string;
  project_id: string;
  is_baseline: boolean;
  snapshot: Snapshot;
}

export interface SnapshotPage {
  items: StoredSnapshot[];
  limit: number;
  offset: number;
}

export interface HistoryItem {
  run_id: string;
  created_at_ms: number;
  baseline_snapshot_id: string;
  candidate_snapshot_id: string;
  verdict: Verdict;
  policy_version: string;
}

export interface HistoryPage { items: HistoryItem[]; limit: number; offset: number }

export interface Difference {
  kind: string;
  path: string;
  before: Maybe<string>;
  after: Maybe<string>;
}

export interface ClassifiedDifference {
  difference: Difference;
  category: string;
  severity: Severity;
  breaks_contract: boolean;
  explanation: string;
}

export interface AssertionResult {
  index: number;
  kind: string;
  verdict: "Pass" | "Fail" | "Inconclusive";
  path: Maybe<string>;
  explanation: string;
}

export interface RegressionReport {
  policy_version: string;
  baseline_id: string;
  candidate_id: string;
  verdict: Verdict;
  severity_counts: { info: number; warning: number; error: number; critical: number };
  differences: ClassifiedDifference[];
  assertions: AssertionResult[];
  comparison_error: Maybe<unknown>;
  explanations: string[];
  ignored_headers: string[];
}

export interface CaptureRequest {
  id: string;
  method: HttpMethod;
  url: string;
  role: "baseline" | "candidate";
  headers: Header[];
  body?: string;
  allow_modify: boolean;
}

export interface CompareRequest {
  run_id: string;
  baseline_id: string;
  candidate_id: string;
  policy?: unknown;
  assertions: unknown[];
  compare_options?: Partial<CompareOptions>;
}

export interface CompareOptions {
  ignored_paths: string[];
  ignored_headers: string[];
  max_depth: number;
  max_input_bytes: number;
  max_differences: number;
}

export interface Health { status: string; api_version: string }

export interface NetworkSettings {
  local_api_access_enabled: boolean;
  external_api_access_enabled: boolean;
  state_changing_requests_enabled: boolean;
  authorized_origins: string[];
  request_timeout_ms: number;
  max_response_bytes: number;
}

export interface NetworkSettingsView {
  settings: NetworkSettings;
  local_access_permitted: boolean;
  external_access_permitted: boolean;
  state_changes_permitted: boolean;
}

export function unwrapMaybe<T>(value: Maybe<T>): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object" && "Some" in value) return value.Some;
  if (typeof value === "object" && "None" in value) return null;
  return value as T;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number | null) {
    super(message);
    this.name = "ApiError";
  }
}

export class BloodProbeApi {
  constructor(private readonly token: string, private readonly baseUrl = "/api/v1") {}

  async health(signal?: AbortSignal): Promise<Health> {
    return this.request<Health>("/health", { auth: false, signal });
  }

  listProjects(signal?: AbortSignal): Promise<Project[]> {
    return this.request("/projects", { signal });
  }

  createProject(project: Pick<Project, "id" | "name">): Promise<Project> {
    return this.request("/projects", { method: "POST", body: project });
  }

  getProject(id: string, signal?: AbortSignal): Promise<Project> {
    return this.request(`/projects/${encodeURIComponent(id)}`, { signal });
  }

  listSnapshots(projectId: string, limit = 100, offset = 0, signal?: AbortSignal): Promise<SnapshotPage> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    return this.request(`/projects/${encodeURIComponent(projectId)}/snapshots?${params}`, { signal });
  }

  captureSnapshot(projectId: string, capture: CaptureRequest): Promise<Snapshot> {
    return this.request(`/projects/${encodeURIComponent(projectId)}/snapshots`, { method: "POST", body: capture });
  }

  getSnapshot(id: string, signal?: AbortSignal): Promise<StoredSnapshot> {
    return this.request(`/snapshots/${encodeURIComponent(id)}`, { signal });
  }

  compare(projectId: string, comparison: CompareRequest): Promise<RegressionReport> {
    return this.request(`/projects/${encodeURIComponent(projectId)}/comparisons`, { method: "POST", body: comparison });
  }

  history(projectId: string, limit = 50, offset = 0, signal?: AbortSignal): Promise<HistoryPage> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    return this.request(`/projects/${encodeURIComponent(projectId)}/history?${params}`, { signal });
  }

  report(id: string, signal?: AbortSignal): Promise<RegressionReport> {
    return this.request(`/reports/${encodeURIComponent(id)}`, { signal });
  }

  networkSettings(signal?: AbortSignal): Promise<NetworkSettingsView> {
    return this.request("/settings/network", { signal });
  }

  updateNetworkSettings(settings: NetworkSettings): Promise<NetworkSettingsView> {
    return this.request("/settings/network", { method: "PUT", body: settings });
  }

  private async request<T>(
    path: string,
    options: { method?: "GET" | "POST" | "PUT"; body?: unknown; auth?: boolean; signal?: AbortSignal } = {},
  ): Promise<T> {
    const headers = new Headers({ Accept: "application/json" });
    if (options.auth !== false) headers.set("Authorization", `Bearer ${this.token}`);
    if (options.body !== undefined) headers.set("Content-Type", "application/json");
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: "no-store",
        credentials: "same-origin",
        signal: options.signal,
      });
    } catch {
      throw new ApiError("BloodProbe API is offline or unreachable.", null);
    }
    const raw = await response.text();
    let payload: unknown;
    try { payload = raw.length === 0 ? null : JSON.parse(raw); } catch { payload = null; }
    if (!response.ok) {
      const message = typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `API request failed with HTTP ${response.status}.`;
      throw new ApiError(message, response.status);
    }
    if (payload === null) throw new ApiError("API returned an empty or invalid JSON response.", response.status);
    return payload as T;
  }
}
