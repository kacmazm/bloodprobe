import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity, ArrowLeftRight, ArrowRight, Boxes, Braces, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Command, FileJson2, FolderKanban, History, KeyRound,
  LockKeyhole, LogOut, Moon, Plus, RefreshCw, Search, Settings2, ShieldCheck, Sun,
  Waypoints, X,
} from "lucide-react";
import {
  BloodProbeApi, unwrapMaybe,
  type CaptureRequest, type Header, type HistoryItem, type NetworkSettings, type Project, type RegressionReport,
  type Severity, type Snapshot, type StoredSnapshot, type Verdict,
} from "./api";
import { ButtonSpinner, Card, ComparisonOptionsPanel, EmptyState, ErrorNotice, IgnoredHeadersSummary, Loading, SeverityBadge, VerdictBadge } from "./components";
import { VOLATILE_HEADER_PRESET } from "./compare-options";

type Page = "overview" | "projects" | "snapshots" | "compare" | "reports" | "history" | "settings";
const navItems: { id: Page; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Activity }, { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "snapshots", label: "Snapshots", icon: Boxes }, { id: "compare", label: "Compare", icon: ArrowLeftRight },
  { id: "reports", label: "Reports", icon: FileJson2 }, { id: "history", label: "History", icon: History },
  { id: "settings", label: "Settings", icon: Settings2 },
];
const pageTitle: Record<Page, string> = { overview: "Overview", projects: "Projects", snapshots: "Snapshots", compare: "Compare runs", reports: "Regression report", history: "Execution history", settings: "Settings" };

function date(ms: number) { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms)); }
function duration(ms: number) { return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`; }
function response(snapshot: Snapshot) { return "Response" in snapshot.outcome ? snapshot.outcome.Response[0] : null; }
function status(snapshot: Snapshot) { return response(snapshot)?.status_code ?? null; }
function unwrapBody(body: string) { try { return JSON.stringify(JSON.parse(body), null, 2); } catch { return body || "(empty response body)"; } }

export default function App() {
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [page, setPage] = useState<Page>("overview");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [snapshots, setSnapshots] = useState<StoredSnapshot[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [snapshotOffset, setSnapshotOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [report, setReport] = useState<RegressionReport | null>(null);
  const [filter, setFilter] = useState<Severity | "All">("All");
  const [projectName, setProjectName] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [snapshotId, setSnapshotId] = useState("");
  const [snapshotRole, setSnapshotRole] = useState<"baseline" | "candidate">("candidate");
  const [method, setMethod] = useState<CaptureRequest["method"]>("Get");
  const [targetUrl, setTargetUrl] = useState("");
  const [headersText, setHeadersText] = useState("[]");
  const [bodyText, setBodyText] = useState("");
  const [allowModify, setAllowModify] = useState(false);
  const [baselineId, setBaselineId] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [runId, setRunId] = useState("");
  const [policyText, setPolicyText] = useState("");
  const [assertionsText, setAssertionsText] = useState("[]");
  const [ignoreVolatileHeaders, setIgnoreVolatileHeaders] = useState(false);
  const [ignoredHeaders, setIgnoredHeaders] = useState<string[]>([...VOLATILE_HEADER_PRESET]);

  const api = useMemo(() => new BloodProbeApi(token), [token]);
  const project = projects.find((item) => item.id === projectId) ?? null;

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true); setError("");
    Promise.all([api.health(controller.signal), api.listProjects(controller.signal)])
      .then(([, values]) => {
        setProjects(values);
        setProjectId((current) => values.some((item) => item.id === current) ? current : values[0]?.id ?? "");
        setConnected(true);
      })
      .catch((reason: unknown) => { setConnected(false); setError(reason instanceof Error ? reason.message : "Could not connect to BloodProbe."); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [api, token]);

  useEffect(() => {
    if (!token || !projectId) { setSnapshots([]); setHistory([]); return; }
    const controller = new AbortController();
    setLoading(true);
    Promise.all([api.listSnapshots(projectId, 100, snapshotOffset, controller.signal), api.history(projectId, 100, historyOffset, controller.signal)])
      .then(([snapshotPage, historyPage]) => { setSnapshots(snapshotPage.items); setHistory(historyPage.items); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load project data."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, historyOffset, projectId, refresh, snapshotOffset, token]);

  function selectProject(id: string) {
    setHistoryOffset(0);
    setSnapshotOffset(0);
    setProjectId(id);
  }

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (tokenInput.trim().length < 32) { setError("Enter the access token from your protected BloodProbe config file (at least 32 characters)."); return; }
    setError(""); setToken(tokenInput.trim());
  }

  function disconnect() {
    setToken(""); setTokenInput(""); setConnected(false); setProjects([]); setSnapshots([]); setHistory([]); setReport(null); setError("");
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const created = await api.createProject({ id: projectKey.trim(), name: projectName.trim() });
      setProjects((items) => [...items, created].sort((a, b) => a.name.localeCompare(b.name)));
      selectProject(created.id); setProjectName(""); setProjectKey(""); setNotice(`Project “${created.name}” created.`); setPage("snapshots");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Project creation failed."); }
    finally { setBusy(false); }
  }

  async function captureSnapshot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let headers: Header[];
    try {
      const parsed: unknown = JSON.parse(headersText);
      if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "object" || item === null || typeof item.name !== "string" || typeof item.value !== "string")) throw new Error("Use a JSON array of { name, value } header objects.");
      headers = parsed as Header[];
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Header JSON is invalid."); return; }
    setBusy(true); setError("");
    try {
      const captured = await api.captureSnapshot(projectId, { id: snapshotId.trim(), method, url: targetUrl.trim(), role: snapshotRole, headers, ...(bodyText.trim() ? { body: bodyText } : {}), allow_modify: allowModify });
      setSnapshots((items) => [...items, { id: captured.id, project_id: projectId, is_baseline: snapshotRole === "baseline", snapshot: captured }].sort((a, b) => a.id.localeCompare(b.id)));
      setSnapshotId(""); setSnapshotOffset(0); setRefresh((value) => value + 1); setNotice(`Snapshot “${captured.id}” captured and redacted.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Snapshot capture failed."); }
    finally { setBusy(false); }
  }

  async function runComparison(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let assertions: unknown; let policy: unknown;
    try { assertions = JSON.parse(assertionsText); } catch { setError("Assertions must be valid JSON."); return; }
    if (!Array.isArray(assertions)) { setError("Assertions must be a JSON array."); return; }
    if (policyText.trim()) { try { policy = JSON.parse(policyText); } catch { setError("Policy must be valid JSON."); return; } }
    setBusy(true); setError("");
    try {
      const result = await api.compare(projectId, { run_id: runId.trim(), baseline_id: baselineId, candidate_id: candidateId, assertions, compare_options: { ignored_headers: ignoreVolatileHeaders ? ignoredHeaders : [] }, ...(policy === undefined ? {} : { policy }) });
      setReport(result); setPage("reports"); setHistoryOffset(0); setNotice(`Comparison “${runId}” completed with ${result.verdict}.`);
      setRefresh((value) => value + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Comparison request failed."); }
    finally { setBusy(false); }
  }

  async function openReport(id: string) {
    setBusy(true); setError("");
    try { setReport(await api.report(id)); setPage("reports"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Report could not be loaded."); }
    finally { setBusy(false); }
  }

  function exportReport() {
    if (!report) return;
    const objectUrl = URL.createObjectURL(new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: "application/json" }));
    const link = document.createElement("a"); link.href = objectUrl; link.download = `bloodprobe-report-${report.candidate_id}.json`; link.click(); URL.revokeObjectURL(objectUrl);
  }

  const selectedNav = navItems.find((item) => item.id === page);
  const verdictCounts: Record<Verdict, number> = { Pass: 0, PassWithWarnings: 0, Fail: 0, Inconclusive: 0 };
  history.forEach((item) => { verdictCounts[item.verdict] += 1; });

  if (!token) return <main className="auth-shell"><section className="auth-card"><Brand /><div className="auth-kicker"><LockKeyhole size={14} /> LOCAL CONNECTION</div><h1>Connect to BloodProbe</h1><p className="auth-copy">Use the access token configured for your local API server. It stays in this tab’s memory and is cleared when you disconnect.</p>{error && <ErrorNotice message={error} onDismiss={() => setError("")} />}<form className="stack-form" onSubmit={connect}><label htmlFor="api-token">API access token</label><input id="api-token" type="password" autoComplete="off" spellCheck={false} value={tokenInput} onChange={(event) => setTokenInput(event.target.value)} placeholder="Paste local token" /><button type="submit" className="button button-primary button-wide"><KeyRound size={15} /> Connect locally</button></form><div className="auth-foot"><ShieldCheck size={15} /> Same-origin API · No token storage</div></section></main>;

  return <div className="app-shell">
    <aside className="sidebar"><Brand /><div className="workspace-label">WORKSPACE</div><label className="project-switcher-label" htmlFor="project-switcher">ACTIVE PROJECT</label><div className="select-wrap project-switcher"><FolderKanban size={15} /><select id="project-switcher" value={projectId} onChange={(event) => selectProject(event.target.value)} aria-label="Active project">{projects.length === 0 && <option value="">No project</option>}{projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown size={14} /></div>
        <nav className="primary-nav" aria-label="Main navigation">{navItems.map(({ id, icon: Icon }) => <button key={id} className={`nav-item ${page === id ? "active" : ""}`} aria-current={page === id ? "page" : undefined} onClick={() => setPage(id)}><Icon size={17} /><span>{pageTitle[id]}</span>{id === "history" && history.length > 0 && <span className="nav-count">{history.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="connection-mini"><span className={`connection-dot ${connected ? "online" : "offline"}`} />{connected ? "API connected" : "Connecting"}<span className="connection-version">v1</span></div><button className="nav-item disconnect-button" onClick={disconnect}><LogOut size={17} /><span>Disconnect</span></button><div className="sidebar-user"><div className="user-avatar">BP</div><div><strong>Local workspace</strong><span>Private session</span></div><button className="theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button></div></div>
    </aside>
    <div className="main-column"><header className="topbar"><div className="breadcrumb"><span>BloodProbe</span><span className="crumb-sep">/</span><strong>{selectedNav?.label}</strong></div><div className="topbar-right"><div className={`connection-pill ${connected ? "is-online" : "is-offline"}`}><span className="connection-dot" />{connected ? "API online" : "API offline"}</div><span className="top-divider" /><span className="top-project">{project?.name ?? "No project selected"}</span><button className="icon-button" aria-label="Refresh project data" title="Refresh" onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={16} /></button><button className="icon-button top-theme" aria-label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button></div></header>
      <main className="content-area">{error && <ErrorNotice message={error} onDismiss={() => setError("")} />}{notice && <div className="notice notice-success" role="status"><Check size={15} />{notice}<button className="icon-button compact" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={14} /></button></div>}{loading && <div className="thin-loading"><Loading label="Syncing with local API" /></div>}
        {page === "overview" && <Overview project={project} snapshots={snapshots} history={history} counts={verdictCounts} openReport={openReport} go={setPage} />}
        {page === "projects" && <Projects projects={projects} selectedId={projectId} select={selectProject} create={createProject} busy={busy} name={projectName} setName={setProjectName} id={projectKey} setId={setProjectKey} />}
        {page === "snapshots" && <Snapshots projectId={projectId} snapshots={snapshots} offset={snapshotOffset} setOffset={setSnapshotOffset} capture={captureSnapshot} busy={busy} id={snapshotId} setId={setSnapshotId} role={snapshotRole} setRole={setSnapshotRole} method={method} setMethod={setMethod} url={targetUrl} setUrl={setTargetUrl} headers={headersText} setHeaders={setHeadersText} body={bodyText} setBody={setBodyText} allowModify={allowModify} setAllowModify={setAllowModify} />}
        {page === "compare" && <Compare snapshots={snapshots} submit={runComparison} busy={busy} baselineId={baselineId} setBaselineId={setBaselineId} candidateId={candidateId} setCandidateId={setCandidateId} runId={runId} setRunId={setRunId} policy={policyText} setPolicy={setPolicyText} assertions={assertionsText} setAssertions={setAssertionsText} ignoreVolatileHeaders={ignoreVolatileHeaders} setIgnoreVolatileHeaders={setIgnoreVolatileHeaders} ignoredHeaders={ignoredHeaders} setIgnoredHeaders={setIgnoredHeaders} />}
        {page === "reports" && <Reports report={report} filter={filter} setFilter={setFilter} exportReport={exportReport} history={history} openReport={openReport} />}
        {page === "history" && <HistoryView items={history} offset={historyOffset} setOffset={setHistoryOffset} openReport={openReport} />}
        {page === "settings" && <NetworkSettingsPage api={api} />}
      </main><footer className="statusbar"><span><span className={`connection-dot ${connected ? "online" : "offline"}`} /> Local API {connected ? "connected" : "not connected"}</span><span>BloodProbe v0.1.0</span></footer>
    </div>
  </div>;
}

function Brand() { return <div className="brand"><div className="brand-symbol"><Waypoints size={19} strokeWidth={2.2} /></div><span>blood<span>probe</span><small>API REGRESSION</small></span></div>; }
function Heading({ kicker, title, detail, action, className }: { kicker: string; title: string; detail: string; action?: React.ReactNode; className?: string }) { return <div className={`page-heading ${className ?? ""}`}><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p>{detail}</p></div>{action && <div className="heading-actions">{action}</div>}</div>; }

function Overview({ project, snapshots, history, counts, openReport, go }: { project: Project | null; snapshots: StoredSnapshot[]; history: HistoryItem[]; counts: Record<Verdict, number>; openReport: (id: string) => Promise<void>; go: (page: Page) => void }) {
  if (!project) return <><Heading kicker="WORKSPACE" title="Overview" detail="Connect a project to inspect API behavior." /><Card><EmptyState title="No project selected" detail="Create a project to start capturing API snapshots." /></Card></>;
  const metrics = [{ label: "Snapshots loaded", value: snapshots.length, hint: "Current snapshot page · limit 100", icon: Boxes, tone: "tone-slate" }, { label: "Runs loaded", value: history.length, hint: "Current history page · limit 100", icon: ArrowLeftRight, tone: "tone-blue" }, { label: "Passing runs", value: counts.Pass + counts.PassWithWarnings, hint: "From the loaded history page", icon: Check, tone: "tone-green" }, { label: "Needs attention", value: counts.Fail + counts.Inconclusive, hint: "From the loaded history page", icon: CircleHelp, tone: "tone-red" }];
  const max = Math.max(1, ...Object.values(counts));
  return <><Heading className="project-overview-heading" kicker="PROJECT OVERVIEW" title={project.name} detail="Live behavior data from your local BloodProbe API." action={<button className="button button-secondary" onClick={() => go("snapshots")}><Plus size={15} /> Capture snapshot</button>} />
    <div className="metric-grid">{metrics.map(({ label, value, hint, icon: Icon, tone }) => <Card key={label} className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={17} /></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-hint">{hint}</div></Card>)}</div>
    <div className="overview-grid"><Card title="Recent runs" eyebrow="PERSISTED HISTORY" action={<button className="link-button" onClick={() => go("history")}>View history <ArrowRight size={13} /></button>}>{history.length === 0 ? <EmptyState title="No comparisons yet" detail="Capture a baseline and candidate, then compare them." icon="↔" /> : <div className="run-list">{history.slice(0, 5).map((item) => <button className="run-row" key={item.run_id} onClick={() => void openReport(item.run_id)}><span className="run-mark"><ArrowLeftRight size={14} /></span><span className="run-main"><strong>{item.run_id}</strong><small>{item.baseline_snapshot_id} → {item.candidate_snapshot_id}</small></span><span className="run-time">{date(item.created_at_ms)}</span><VerdictBadge verdict={item.verdict} /><ArrowRight className="row-arrow" size={14} /></button>)}</div>}</Card>
      <Card title="Verdict distribution" eyebrow="LOADED COMPARISONS"><div className="distribution-note">From the {history.length} records currently loaded for this project.</div><div className="distribution-list">{(Object.entries(counts) as [Verdict, number][]).map(([verdict, value]) => <div className="distribution-row" key={verdict}><span className={`distribution-key key-${verdict.toLowerCase()}`}><i />{verdict}</span><div className="distribution-track"><span className={`distribution-fill fill-${verdict.toLowerCase()}`} style={{ width: `${value / max * 100}%` }} /></div><strong>{value}</strong></div>)}</div><div className="distribution-foot"><span>Live from SQLite history</span><span>limit 100</span></div></Card></div>
    <div className="bottom-grid"><Card title="Recent snapshots" eyebrow="CAPTURED RESPONSES" action={<button className="link-button" onClick={() => go("snapshots")}>All snapshots <ArrowRight size={13} /></button>}>{snapshots.length === 0 ? <EmptyState title="No snapshots yet" detail="A snapshot preserves a redacted API response for later comparison." icon="▧" /> : <div className="compact-list">{snapshots.slice(-4).reverse().map((record) => <SnapshotRow key={record.id} record={record} />)}</div>}</Card><Card className="quick-card"><div className="quick-icon"><Command size={17} /></div><div className="eyebrow">QUICK ACTION</div><h2>Compare API behavior</h2><p>Select saved snapshots to inspect structural and contract changes.</p><button className="button button-primary" onClick={() => go("compare")}>Open comparison <ArrowRight size={14} /></button></Card></div>
  </>;
}

function Projects({ projects, selectedId, select, create, busy, name, setName, id, setId }: { projects: Project[]; selectedId: string; select: (id: string) => void; create: (event: FormEvent<HTMLFormElement>) => Promise<void>; busy: boolean; name: string; setName: (v: string) => void; id: string; setId: (v: string) => void }) {
  return <><Heading kicker="WORKSPACE" title="Projects" detail="Organize snapshots and regression history by API surface." /><div className="projects-layout"><Card title="Your projects" eyebrow={`${projects.length} PROJECT${projects.length === 1 ? "" : "S"}`}>{projects.length === 0 ? <EmptyState title="Your workspace is empty" detail="Create a project to save API snapshots and compare future runs." /> : <div className="project-list">{projects.map((item) => <button className={`project-row ${selectedId === item.id ? "selected" : ""}`} key={item.id} onClick={() => select(item.id)}><span className="project-avatar"><FolderKanban size={17} /></span><span className="project-copy"><strong>{item.name}</strong><small>{item.id}</small></span><span className="project-date">Created {date(item.created_at_ms)}</span>{selectedId === item.id ? <span className="selected-check"><Check size={14} /> Selected</span> : <ArrowRight className="row-arrow" size={14} />}</button>)}</div>}</Card>
    <Card title="Create a project" eyebrow="NEW PROJECT"><form className="stack-form" onSubmit={(event) => void create(event)}><label htmlFor="project-name">Project name</label><input id="project-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Customer API" required maxLength={100} /><label htmlFor="project-id">Project ID</label><input id="project-id" value={id} onChange={(event) => setId(event.target.value)} placeholder="customer-api" required pattern="[A-Za-z0-9._-]+" /><div className="field-help">Stable identifier used in snapshot and report references.</div><button type="submit" className="button button-primary" disabled={busy || !id.trim() || !name.trim()}>{busy ? <ButtonSpinner /> : <Plus size={15} />} Create project</button></form></Card></div></>;
}

function Snapshots(props: { projectId: string; snapshots: StoredSnapshot[]; offset: number; setOffset: (value: number | ((current: number) => number)) => void; capture: (event: FormEvent<HTMLFormElement>) => Promise<void>; busy: boolean; id: string; setId: (v: string) => void; role: "baseline" | "candidate"; setRole: (v: "baseline" | "candidate") => void; method: CaptureRequest["method"]; setMethod: (v: CaptureRequest["method"]) => void; url: string; setUrl: (v: string) => void; headers: string; setHeaders: (v: string) => void; body: string; setBody: (v: string) => void; allowModify: boolean; setAllowModify: (v: boolean) => void }) {
  return <><Heading kicker={props.projectId || "SNAPSHOT ENGINE"} title="Snapshots" detail="Capture redacted API behavior against a server-allowlisted target." /><div className="snapshots-layout"><Card title="Capture a snapshot" eyebrow="NEW CAPTURE"><form className="stack-form capture-form" onSubmit={(event) => void props.capture(event)}>
    <div className="two-fields"><div><label htmlFor="snapshot-id">Snapshot ID</label><input id="snapshot-id" value={props.id} onChange={(event) => props.setId(event.target.value)} placeholder="catalog-baseline-01" required /></div><div><label htmlFor="snapshot-role">Snapshot role</label><select id="snapshot-role" value={props.role} onChange={(event) => props.setRole(event.target.value as "baseline" | "candidate")}><option value="baseline">Baseline</option><option value="candidate">Candidate</option></select></div></div>
    <div className="two-fields"><div><label htmlFor="snapshot-method">HTTP method</label><select id="snapshot-method" value={props.method} onChange={(event) => props.setMethod(event.target.value as CaptureRequest["method"])}><option value="Get">GET</option><option value="Head">HEAD</option><option value="Options">OPTIONS</option><option value="Post">POST</option><option value="Put">PUT</option><option value="Patch">PATCH</option><option value="Delete">DELETE</option></select></div><div><label htmlFor="snapshot-url">Target URL</label><input id="snapshot-url" type="url" value={props.url} onChange={(event) => props.setUrl(event.target.value)} placeholder="https://api.example.test/v1/items" required /></div></div>
    <div className="allowlist-hint"><ShieldCheck size={15} /><span>The server checks this URL against its configured target allowlist before sending a request.</span></div>
    <label htmlFor="snapshot-headers">Request headers <span className="label-note">JSON · sensitive values are redacted by the server</span></label><textarea id="snapshot-headers" className="code-input headers-input" spellCheck={false} value={props.headers} onChange={(event) => props.setHeaders(event.target.value)} aria-describedby="headers-example" /><div id="headers-example" className="field-help">Example: <code>{'[{"name":"Accept","value":"application/json"}]'}</code></div>
    <label htmlFor="snapshot-body">Request body <span className="label-note">optional text or JSON</span></label><textarea id="snapshot-body" className="code-input body-input" spellCheck={false} value={props.body} onChange={(event) => props.setBody(event.target.value)} placeholder={'{\n  "query": "..."\n}'} />
    {(props.method === "Post" || props.method === "Put" || props.method === "Patch" || props.method === "Delete") && <label className="checkbox-row"><input type="checkbox" checked={props.allowModify} onChange={(event) => props.setAllowModify(event.target.checked)} /><span>Authorize this state-changing request once</span></label>}
    <button type="submit" className="button button-primary" disabled={props.busy || !props.projectId}>{props.busy ? <ButtonSpinner /> : <Activity size={15} />} Capture once</button>
  </form></Card><Card title="Saved snapshots" eyebrow={`${props.snapshots.length} LOADED · OFFSET ${props.offset}`}><div className="snapshot-table-head"><span>SNAPSHOT</span><span>ROLE</span><span>HTTP</span><span>DURATION</span><span>CAPTURED</span></div>{props.snapshots.length === 0 ? <EmptyState title="No snapshots in this page" detail={props.offset === 0 ? "Use the capture form to store a redacted response." : "No more snapshots are available at this offset."} icon="▧" /> : <div className="snapshot-table">{props.snapshots.map((item) => <SnapshotRow key={item.id} record={item} detailed />)}</div>}<div className="pagination"><span>Stable order · limit 100</span><div><button className="button button-secondary button-small" disabled={props.offset === 0} onClick={() => props.setOffset((value) => Math.max(0, value - 100))}><ChevronLeft size={14} /> Previous</button><span className="page-number">Page {Math.floor(props.offset / 100) + 1}</span><button className="button button-secondary button-small" disabled={props.snapshots.length < 100} onClick={() => props.setOffset((value) => value + 100)}>Next <ChevronRight size={14} /></button></div></div></Card></div></>;
}

function SnapshotRow({ record, detailed = false }: { record: StoredSnapshot; detailed?: boolean }) {
  const responseStatus = status(record.snapshot);
  return <div className={`snapshot-row ${detailed ? "detailed" : ""}`}><span className="snapshot-cell-name"><span className="snapshot-file-icon"><Braces size={14} /></span><span><strong>{record.id}</strong>{detailed && <small>{record.snapshot.request.method.toUpperCase()} · {record.snapshot.request.url}</small>}</span></span><span className={`role-pill ${record.is_baseline ? "role-baseline" : "role-candidate"}`}>{record.is_baseline ? "Baseline" : "Candidate"}</span><span className={`http-status ${responseStatus === null ? "status-muted" : responseStatus < 300 ? "status-good" : responseStatus < 500 ? "status-warn" : "status-bad"}`}>{responseStatus ?? "Error"}</span><span className="table-muted">{duration(record.snapshot.duration_ms)}</span><span className="table-muted">{date(record.snapshot.captured_at_ms)}</span></div>;
}

function Compare(props: { snapshots: StoredSnapshot[]; submit: (event: FormEvent<HTMLFormElement>) => Promise<void>; busy: boolean; baselineId: string; setBaselineId: (v: string) => void; candidateId: string; setCandidateId: (v: string) => void; runId: string; setRunId: (v: string) => void; policy: string; setPolicy: (v: string) => void; assertions: string; setAssertions: (v: string) => void; ignoreVolatileHeaders: boolean; setIgnoreVolatileHeaders: (v: boolean) => void; ignoredHeaders: string[]; setIgnoredHeaders: (v: string[]) => void }) {
  const baselineRecords = props.snapshots.filter((item) => item.is_baseline);
  const candidateRecords = props.snapshots.filter((item) => !item.is_baseline);
  const baseline = props.snapshots.find((item) => item.id === props.baselineId)?.snapshot ?? null;
  const candidate = props.snapshots.find((item) => item.id === props.candidateId)?.snapshot ?? null;
  const bodyFor = (snapshot: Snapshot | null) => !snapshot ? "No snapshot selected" : "Response" in snapshot.outcome ? unwrapBody(snapshot.outcome.Response[0].body) : `Execution failed\n${JSON.stringify(snapshot.outcome.Failed[0], null, 2)}`;
  return <>
    <Heading kicker="SEMANTIC ENGINE" title="Compare snapshots" detail="Run persisted regression policy and inspect response changes." />
    <Card title="Comparison setup" eyebrow="BASELINE → CANDIDATE">
      <form className="compare-form" onSubmit={(event) => void props.submit(event)}>
        <div className="comparison-pair">
          <div><label htmlFor="baseline-select">Baseline</label><div className="select-wrap"><span className="select-role-dot baseline-dot" /><select id="baseline-select" value={props.baselineId} onChange={(event) => props.setBaselineId(event.target.value)} required><option value="">Choose baseline</option>{baselineRecords.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}</select><ChevronDown size={14} /></div></div>
          <ArrowRight className="pair-arrow" size={18} />
          <div><label htmlFor="candidate-select">Candidate</label><div className="select-wrap"><span className="select-role-dot candidate-dot" /><select id="candidate-select" value={props.candidateId} onChange={(event) => props.setCandidateId(event.target.value)} required><option value="">Choose candidate</option>{candidateRecords.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}</select><ChevronDown size={14} /></div></div>
          <div><label htmlFor="run-id">Run ID</label><input id="run-id" value={props.runId} onChange={(event) => props.setRunId(event.target.value)} placeholder="run-2026-001" required /></div>
        </div>
        <ComparisonOptionsPanel enabled={props.ignoreVolatileHeaders} onEnabledChange={props.setIgnoreVolatileHeaders} ignoredHeaders={props.ignoredHeaders} onIgnoredHeadersChange={props.setIgnoredHeaders} />
        <details className="advanced-config"><summary><Settings2 size={15} /> Policy and assertions <span>Optional JSON configuration</span></summary><div className="config-editors"><div><label htmlFor="policy-json">Regression policy</label><textarea id="policy-json" className="code-input" spellCheck={false} value={props.policy} onChange={(event) => props.setPolicy(event.target.value)} placeholder="Leave empty to use the server default policy." /></div><div><label htmlFor="assertions-json">Assertion rules</label><textarea id="assertions-json" className="code-input" spellCheck={false} value={props.assertions} onChange={(event) => props.setAssertions(event.target.value)} placeholder={'[\n  {"ExpectedStatus":{"status":200}}\n]'} /></div></div></details>
        <div className="compare-submit"><div className="field-help">The backend persists the report. A failed regression remains a completed comparison, not an API error.</div><button type="submit" className="button button-primary" disabled={props.busy || !props.baselineId || !props.candidateId || !props.runId.trim()}>{props.busy ? <ButtonSpinner /> : <ArrowLeftRight size={15} />} Run comparison</button></div>
      </form>
    </Card>
    <div className="side-by-side"><Card title="Baseline response" eyebrow={baseline?.id ?? "SELECT A SNAPSHOT"}><pre className="response-code">{bodyFor(baseline)}</pre></Card><Card title="Candidate response" eyebrow={candidate?.id ?? "SELECT A SNAPSHOT"}><pre className="response-code">{bodyFor(candidate)}</pre></Card></div>
  </>;
}

function Reports({ report, filter, setFilter, exportReport, history, openReport }: { report: RegressionReport | null; filter: Severity | "All"; setFilter: (v: Severity | "All") => void; exportReport: () => void; history: HistoryItem[]; openReport: (id: string) => Promise<void> }) {
  if (!report) return <><Heading kicker="REPORTING" title="Regression reports" detail="Review persisted comparison outcomes." /><Card><EmptyState title="No report selected" detail="Run a comparison or open a report from project history." icon="▤" /></Card><Card title="Recent reports" eyebrow="PERSISTED"><div className="compact-list">{history.map((item) => <button className="run-row" key={item.run_id} onClick={() => void openReport(item.run_id)}><span className="run-main"><strong>{item.run_id}</strong><small>{item.baseline_snapshot_id} → {item.candidate_snapshot_id}</small></span><VerdictBadge verdict={item.verdict} /><ArrowRight size={14} /></button>)}</div></Card></>;
  const differences = filter === "All" ? report.differences : report.differences.filter((item) => item.severity === filter);
  const severities: Severity[] = ["Critical", "Error", "Warning", "Info"];
  return <><Heading kicker={`POLICY ${report.policy_version}`} title="Regression report" detail={`${report.baseline_id} compared with ${report.candidate_id}`} action={<button className="button button-secondary" onClick={exportReport}><FileJson2 size={15} /> Export JSON</button>} /><div className="report-hero"><div><span className="eyebrow">FINAL VERDICT</span><div className="report-verdict"><VerdictBadge verdict={report.verdict} /><span>{report.verdict === "Pass" ? "No contract-breaking changes detected." : report.verdict === "Fail" ? "One or more contract checks failed." : report.verdict === "Inconclusive" ? "The run could not produce a conclusive result." : "Changes were found that need review."}</span></div></div><div className="report-pair"><div><span>BASELINE</span><strong>{report.baseline_id}</strong></div><ArrowRight size={15} /><div><span>CANDIDATE</span><strong>{report.candidate_id}</strong></div></div></div>
    <IgnoredHeadersSummary headers={report.ignored_headers} />
    <div className="severity-count-grid">{severities.map((severity) => <button className={`severity-count count-${severity.toLowerCase()} ${filter === severity ? "selected" : ""}`} key={severity} onClick={() => setFilter(filter === severity ? "All" : severity)}><span>{severity}</span><strong>{report.severity_counts[severity.toLowerCase() as "info" | "warning" | "error" | "critical"]}</strong></button>)}</div>
    <Card title="Classified differences" eyebrow={`${differences.length} OF ${report.differences.length} DIFFERENCES`} action={<div className="select-wrap filter-select"><Search size={14} /><select aria-label="Filter differences by severity" value={filter} onChange={(event) => setFilter(event.target.value as Severity | "All")}><option>All</option>{severities.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={13} /></div>}>{differences.length === 0 ? <EmptyState title={report.differences.length === 0 ? "No semantic differences" : "No differences at this severity"} detail={report.differences.length === 0 ? "The snapshots are equivalent under this policy." : "Choose another severity filter to inspect remaining changes."} icon="✓" /> : <div className="difference-list">{differences.map((item, index) => <DifferenceRow item={item} key={`${item.difference.path}-${index}`} />)}</div>}</Card>
    <div className="report-lower"><Card title="Assertion results" eyebrow={`${report.assertions.length} RULES`}>{report.assertions.length === 0 ? <EmptyState title="No assertions configured" detail="This report was evaluated using regression policy only." icon="✓" /> : <div className="assertion-list">{report.assertions.map((item) => <div className="assertion-row" key={item.index}><span className={`assertion-state assertion-${item.verdict.toLowerCase()}`}>{item.verdict === "Pass" ? <Check size={13} /> : <X size={13} />}</span><span className="assertion-copy"><strong>{item.kind}</strong><small>{item.explanation}</small></span>{unwrapMaybe(item.path) && <code>{unwrapMaybe(item.path)}</code>}</div>)}</div>}</Card><Card title="Run summary" eyebrow="REPORT DETAILS"><div className="summary-lines"><div><span>Policy version</span><strong>{report.policy_version}</strong></div><div><span>Total differences</span><strong>{report.differences.length}</strong></div><div><span>Assertions</span><strong>{report.assertions.length}</strong></div><div><span>Comparison error</span><strong>{unwrapMaybe(report.comparison_error) === null ? "None" : "Present"}</strong></div></div>{report.explanations.length > 0 && <div className="explanation-list">{report.explanations.map((text, index) => <p key={index}><CircleHelp size={14} />{text}</p>)}</div>}</Card></div>
  </>;
}

function DifferenceRow({ item }: { item: RegressionReport["differences"][number] }) {
  const before = unwrapMaybe(item.difference.before); const after = unwrapMaybe(item.difference.after);
  return <article className="difference-row"><div className="difference-top"><span className="diff-kind">{item.difference.kind}</span><SeverityBadge severity={item.severity} />{item.breaks_contract && <span className="breaking-pill">Contract breaking</span>}<code className="pointer-path">{item.difference.path}</code></div><p>{item.explanation}</p><div className="diff-values"><div><span>BASELINE</span><code>{before ?? "—"}</code></div><ArrowRight size={13} /><div><span>CANDIDATE</span><code>{after ?? "—"}</code></div></div></article>;
}

function HistoryView({ items, offset, setOffset, openReport }: { items: HistoryItem[]; offset: number; setOffset: (value: number | ((current: number) => number)) => void; openReport: (id: string) => Promise<void> }) {
  return <><Heading kicker="PERSISTED RUNS" title="Execution history" detail="Comparison runs ordered by creation time and stable run ID." /><Card title="Comparison runs" eyebrow={`${items.length} LOADED · OFFSET ${offset}`}><div className="history-table-head"><span>RUN</span><span>SNAPSHOTS</span><span>VERDICT</span><span>POLICY</span><span>CREATED</span><span /></div>{items.length === 0 ? <EmptyState title="No historical runs" detail="Completed comparisons remain available here after restart." icon="◷" /> : <div className="history-list">{items.map((item) => <button className="history-row" key={item.run_id} onClick={() => void openReport(item.run_id)}><span className="history-run"><strong>{item.run_id}</strong><small>Persisted comparison</small></span><span className="history-snapshots"><span>{item.baseline_snapshot_id}</span><ArrowRight size={12} /><span>{item.candidate_snapshot_id}</span></span><VerdictBadge verdict={item.verdict} /><span className="history-policy">v{item.policy_version}</span><span className="table-muted">{date(item.created_at_ms)}</span><ArrowRight className="row-arrow" size={14} /></button>)}</div>}<div className="pagination"><span>Stable order · limit 100</span><div><button className="button button-secondary button-small" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - 100))}><ChevronLeft size={14} /> Previous</button><span className="page-number">Page {Math.floor(offset / 100) + 1}</span><button className="button button-secondary button-small" disabled={items.length < 100} onClick={() => setOffset((value) => value + 100)}>Next <ChevronRight size={14} /></button></div></div></Card></>;
}

function NetworkSettingsPage({ api }: { api: BloodProbeApi }) {
  const [settings, setSettings] = useState<NetworkSettings | null>(null);
  const [permissions, setPermissions] = useState({ local: false, external: false, stateChanges: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [originInput, setOriginInput] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.networkSettings(controller.signal)
      .then((view) => {
        setSettings(view.settings);
        setPermissions({ local: view.local_access_permitted, external: view.external_access_permitted, stateChanges: view.state_changes_permitted });
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Network settings could not be loaded."))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [api]);

  function update(patch: Partial<NetworkSettings>) {
    setSettings((current) => current ? { ...current, ...patch } : current);
    setNotice("");
  }

  function addOrigin() {
    setError("");
    try {
      const parsed = new URL(originInput.trim());
      if (!(parsed.protocol === "http:" || parsed.protocol === "https:") || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
        throw new Error("Enter an origin only, such as http://127.0.0.1:8080 or https://api.example.com.");
      }
      const normalized = parsed.origin;
      if (settings?.authorized_origins.includes(normalized)) throw new Error("That origin is already authorized.");
      update({ authorized_origins: [...(settings?.authorized_origins ?? []), normalized].sort() });
      setOriginInput("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Enter a valid HTTP or HTTPS origin.");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const view = await api.updateNetworkSettings(settings);
      setSettings(view.settings);
      setPermissions({ local: view.local_access_permitted, external: view.external_access_permitted, stateChanges: view.state_changes_permitted });
      setNotice("Network settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Network settings could not be saved.");
    } finally { setSaving(false); }
  }

  return <>
    <Heading kicker="SETTINGS" title="Network & Security" detail="Authorize target origins and set bounded capture behavior for this local server." />
    {error && <ErrorNotice message={error} onDismiss={() => setError("")} />}
    {notice && <div className="notice notice-success" role="status"><Check size={15} />{notice}</div>}
    {loading && <Card><Loading label="Loading network settings" /></Card>}
    {!loading && settings && <form className="network-settings" onSubmit={(event) => void save(event)}>
      <Card className="settings-card">
        <div className="settings-list">
          <label className={`setting-row ${!permissions.local ? "setting-unavailable" : ""}`}>
            <input type="checkbox" aria-label="Local API access" checked={settings.local_api_access_enabled} disabled={!permissions.local} onChange={(event) => update({ local_api_access_enabled: event.target.checked })} />
            <span className="setting-copy"><strong>Local API access</strong><small>Allow explicit local HTTP targets. Private IP access also requires server operator permission.</small>{!permissions.local && <small className="setting-note">Blocked by server operator policy.</small>}</span>
            <span className={`setting-state ${settings.local_api_access_enabled ? "state-on" : "state-off"}`}>{settings.local_api_access_enabled ? "Enabled" : "Disabled"}</span>
          </label>
          <label className={`setting-row ${!permissions.external ? "setting-unavailable" : ""}`}>
            <input type="checkbox" aria-label="External API access" checked={settings.external_api_access_enabled} disabled={!permissions.external} onChange={(event) => update({ external_api_access_enabled: event.target.checked })} />
            <span className="setting-copy"><strong>External API access</strong><small>Allow explicitly authorized HTTPS origins. GET and HEAD only; private and reserved DNS answers are rejected.</small>{!permissions.external && <small className="setting-note">Blocked by server operator policy. Enable the server’s external target permission to use this setting.</small>}</span>
            <span className={`setting-state ${settings.external_api_access_enabled ? "state-on" : "state-off"}`}>{settings.external_api_access_enabled ? "Enabled" : "Disabled"}</span>
          </label>
          <label className={`setting-row ${!permissions.stateChanges ? "setting-unavailable" : ""}`}>
            <input type="checkbox" aria-label="Allow state-changing requests" checked={settings.state_changing_requests_enabled} disabled={!permissions.stateChanges} onChange={(event) => update({ state_changing_requests_enabled: event.target.checked })} />
            <span className="setting-copy"><strong>Allow state-changing requests</strong><small>Local POST, PUT, PATCH, and DELETE need this setting plus a per-capture confirmation.</small>{!permissions.stateChanges && <small className="setting-note">Blocked by server operator policy.</small>}</span>
            <span className={`setting-state ${settings.state_changing_requests_enabled ? "state-on" : "state-off"}`}>{settings.state_changing_requests_enabled ? "Enabled" : "Disabled"}</span>
          </label>
        </div>
        <section className="origin-settings" aria-labelledby="authorized-origins-heading">
          <div className="settings-section-heading"><div><h2 id="authorized-origins-heading">Authorized origins</h2><p>Every capture must match an origin in this list.</p></div><span className="settings-count">{settings.authorized_origins.length} / 100</span></div>
          {settings.authorized_origins.length === 0 ? <div className="settings-empty">No origins authorized yet.</div> : <ul className="origin-list">{settings.authorized_origins.map((origin) => <li key={origin}><span className="origin-mark" aria-hidden="true">◎</span><code>{origin}</code><button type="button" className="icon-button origin-remove" aria-label={`Remove ${origin}`} onClick={() => update({ authorized_origins: settings.authorized_origins.filter((item) => item !== origin) })}><X size={15} /></button></li>)}</ul>}
            <div className="origin-add"><label htmlFor="new-origin">Add authorized origin</label><div className="origin-add-controls"><input id="new-origin" value={originInput} onChange={(event) => setOriginInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addOrigin(); } }} placeholder="https://api.example.com" autoComplete="off" spellCheck={false} /><button type="button" className="button button-secondary" onClick={addOrigin} disabled={!originInput.trim()}>Add origin</button></div><p className="field-help">Local origins must use a canonical private IPv4 literal. External origins must use HTTPS and are disabled unless the server operator permits them.</p></div>
        </section>
        <section className="settings-limits" aria-labelledby="request-limits-heading">
          <div className="settings-section-heading"><div><h2 id="request-limits-heading">Request limits</h2><p>Applied by the Blood server to subsequent captures.</p></div></div>
          <div className="two-fields settings-fields">
            <div><label htmlFor="request-timeout">Request timeout</label><div className="input-unit"><input id="request-timeout" type="number" min={100} max={60000} step={100} value={settings.request_timeout_ms} onChange={(event) => update({ request_timeout_ms: Number(event.target.value) })} /><span>ms</span></div><p className="field-help">100–60,000 ms</p></div>
            <div><label htmlFor="max-response-size">Maximum response size</label><div className="input-unit"><input id="max-response-size" type="number" min={1024} max={8388608} step={1024} value={settings.max_response_bytes} onChange={(event) => update({ max_response_bytes: Number(event.target.value) })} /><span>bytes</span></div><p className="field-help">1 KiB–8 MiB; oversized responses fail without truncation.</p></div>
          </div>
        </section>
        <div className="settings-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? <ButtonSpinner /> : <ShieldCheck size={15} />} Save network settings</button></div>
      </Card>
    </form>}
  </>;
}
