import { useMemo, useRef, useState } from "react";
import {
  Activity, ArrowLeftRight, ArrowRight, Boxes, Braces, Check, ChevronDown, CircleAlert,
  FileJson2, FolderKanban, History, Moon, ShieldCheck, Sun, Waypoints,
} from "lucide-react";
import { Card, ComparisonOptionsPanel, SeverityBadge, VerdictBadge } from "./components";
import { VOLATILE_HEADER_PRESET } from "./compare-options";
import type { Severity, Verdict } from "./api";

type DemoPage = "overview" | "projects" | "snapshots" | "compare" | "reports" | "history";
type FixtureSnapshot = { id: string; role: "Baseline" | "Candidate"; status: number; duration: number; body: string; headers: string[]; time: string };
type FixtureDifference = { kind: string; path: string; before: string; after: string; severity: Severity; explanation: string };
type FixtureReport = { id: string; candidate: string; verdict: Verdict; differences: FixtureDifference[]; assertions: { label: string; verdict: "Pass" | "Fail"; path: string }[]; ignoredHeaders: string[] };
type FixtureRun = { id: string; baseline: string; candidate: string; verdict: Verdict; time: string };

const nav: { id: DemoPage; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Activity }, { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "snapshots", label: "Snapshots", icon: Boxes }, { id: "compare", label: "Compare", icon: ArrowLeftRight },
  { id: "reports", label: "Reports", icon: FileJson2 }, { id: "history", label: "History", icon: History },
];
const pageName: Record<DemoPage, string> = { overview: "Overview", projects: "Projects", snapshots: "Snapshots", compare: "Compare", reports: "Reports", history: "History" };
const projects = [
  { id: "catalog-api", name: "Catalog API", updated: "2 minutes ago" },
  { id: "accounts-api", name: "Accounts API", updated: "Yesterday" },
];
const snapshots: FixtureSnapshot[] = [
  { id: "catalog-v1-baseline", role: "Baseline", status: 200, duration: 84, time: "Dec 27, 10:14:03", headers: ["content-type", "date", "etag", "x-contract-version"], body: '{\n  "customer": {\n    "id": 42,\n    "name": "Riley Chen",\n    "email": "riley@example.test"\n  },\n  "orders": []\n}' },
  { id: "catalog-v2-reordered", role: "Candidate", status: 200, duration: 79, time: "Dec 27, 10:15:17", headers: ["content-type", "date", "etag", "x-contract-version"], body: '{\n  "orders": [],\n  "customer": {\n    "email": "riley@example.test",\n    "name": "Riley Chen",\n    "id": 42\n  }\n}' },
  { id: "catalog-v2-header-drift", role: "Candidate", status: 200, duration: 91, time: "Dec 27, 10:16:28", headers: ["content-type", "date", "cf-ray", "x-contract-version"], body: '{\n  "customer": {\n    "id": 42,\n    "name": "Riley Chen",\n    "email": "riley@example.test"\n  },\n  "orders": []\n}' },
  { id: "catalog-v2-breaking", role: "Candidate", status: 404, duration: 96, time: "Dec 27, 10:19:42", headers: ["content-type", "date", "x-contract-version"], body: '{\n  "error": "customer_not_found"\n}' },
  { id: "catalog-v2-optional", role: "Candidate", status: 200, duration: 86, time: "Dec 27, 10:21:08", headers: ["content-type", "date", "x-contract-version"], body: '{\n  "customer": {\n    "id": 42,\n    "name": "Riley Chen",\n    "email": "riley@example.test",\n    "plan": "standard"\n  },\n  "orders": []\n}' },
];

function makeReport(candidate: string, ignoredHeaders: string[]): FixtureReport {
  if (candidate === "catalog-v2-breaking") return {
    id: "cmp-demo-breaking", candidate, verdict: "Fail", ignoredHeaders,
    differences: [
      { kind: "StatusChanged", path: "/response/status", before: "200", after: "404", severity: "Critical", explanation: "The candidate no longer returns the expected successful response." },
      { kind: "FieldRemoved", path: "/response/body/customer/email", before: '"riley@example.test"', after: "(missing)", severity: "Error", explanation: "A previously returned customer field is absent." },
    ],
    assertions: [{ label: "Expected HTTP status 200", verdict: "Fail", path: "/response/status" }, { label: "Customer email is present", verdict: "Fail", path: "/response/body/customer/email" }],
  };
  if (candidate === "catalog-v2-header-drift") {
    const changedHeaders = [
      { name: "date", kind: "HeaderChanged", before: "Sat, 27 Dec 2026 10:14:03 GMT", after: "Sat, 27 Dec 2026 10:16:28 GMT", path: "/response/headers/date" },
      { name: "cf-ray", kind: "HeaderAdded", before: "(missing)", after: "demo-ray-7f12", path: "/response/headers/cf-ray" },
    ];
    const remaining = changedHeaders.filter((item) => !ignoredHeaders.some((name) => name.toLowerCase() === item.name));
    return {
      id: remaining.length ? "cmp-demo-headers" : "cmp-demo-headers-filtered", candidate,
      verdict: remaining.length ? "PassWithWarnings" : "Pass", ignoredHeaders,
      differences: remaining.map((item) => ({ kind: item.kind, path: item.path, before: item.before, after: item.after, severity: "Warning" as const, explanation: item.name === "date" ? "The response date changes between captures." : "The candidate includes a request-specific edge identifier." })),
      assertions: [{ label: "Expected HTTP status 200", verdict: "Pass", path: "/response/status" }, { label: "Customer email is present", verdict: "Pass", path: "/response/body/customer/email" }],
    };
  }
  if (candidate === "catalog-v2-optional") return {
    id: "cmp-demo-optional", candidate, verdict: "Pass", ignoredHeaders,
    differences: [{ kind: "JsonFieldAdded", path: "/customer/plan", before: "(missing)", after: '"standard"', severity: "Info", explanation: "The candidate adds an optional field without changing existing contract values." }],
    assertions: [{ label: "Expected HTTP status 200", verdict: "Pass", path: "/response/status" }, { label: "Customer email is present", verdict: "Pass", path: "/response/body/customer/email" }],
  };
  return {
    id: candidate === "catalog-v2-header-drift" ? "cmp-demo-headers-filtered" : candidate === "catalog-v2-optional" ? "cmp-demo-optional" : "cmp-demo-reordered",
    candidate, verdict: "Pass", ignoredHeaders: candidate === "catalog-v2-header-drift" ? ignoredHeaders : [], differences: [],
    assertions: [{ label: "Expected HTTP status 200", verdict: "Pass", path: "/response/status" }, { label: "Customer email is present", verdict: "Pass", path: "/response/body/customer/email" }],
  };
}

export default function DemoApp() {
  const [page, setPage] = useState<DemoPage>("overview");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [projectId, setProjectId] = useState(projects[0]!.id);
  const [candidateId, setCandidateId] = useState("catalog-v2-reordered");
  const [ignoreVolatile, setIgnoreVolatile] = useState(false);
  const [ignoredHeaders, setIgnoredHeaders] = useState<string[]>([...VOLATILE_HEADER_PRESET]);
  const [report, setReport] = useState<FixtureReport>(() => makeReport("catalog-v2-reordered", []));
  const [runs, setRuns] = useState<FixtureRun[]>([
    { id: "cmp-demo-breaking", baseline: "catalog-v1-baseline", candidate: "catalog-v2-breaking", verdict: "Fail", time: "Dec 27, 10:19" },
    { id: "cmp-demo-headers", baseline: "catalog-v1-baseline", candidate: "catalog-v2-header-drift", verdict: "PassWithWarnings", time: "Dec 27, 10:16" },
    { id: "cmp-demo-reordered", baseline: "catalog-v1-baseline", candidate: "catalog-v2-reordered", verdict: "Pass", time: "Dec 27, 10:15" },
  ]);
  const [showFilm, setShowFilm] = useState(() => !sessionStorage.getItem("bloodprobe-intro-skipped"));
  const [filmMuted, setFilmMuted] = useState(true);
  const [filmPlaying, setFilmPlaying] = useState(true);
  const filmRef = useRef<HTMLVideoElement>(null);
  const project = projects.find((item) => item.id === projectId) ?? projects[0]!;
  const counts = useMemo(() => ({ Pass: runs.filter((run) => run.verdict === "Pass").length, PassWithWarnings: runs.filter((run) => run.verdict === "PassWithWarnings").length, Fail: runs.filter((run) => run.verdict === "Fail").length, Inconclusive: 0 }), [runs]);

  function compare() {
    const selected = ignoreVolatile ? ignoredHeaders : [];
    const result = makeReport(candidateId, selected);
    setReport(result);
    const run: FixtureRun = { id: result.id, baseline: "catalog-v1-baseline", candidate: candidateId, verdict: result.verdict, time: "Just now" };
    setRuns((previous) => [run, ...previous.filter((item) => item.id !== run.id)]);
    setPage("reports");
  }

  function openRun(run: FixtureRun) {
    const applied = run.id === "cmp-demo-headers-filtered" ? [...VOLATILE_HEADER_PRESET] : [];
    setReport(makeReport(run.candidate, applied));
    setPage("reports");
  }

  return <div className="app-shell demo-shell" data-demo-mode="true">
    <aside className="sidebar"><div className="brand"><div className="brand-symbol"><Waypoints size={19} /></div><span>blood<span>probe</span><small>API REGRESSION</small></span></div><div className="workspace-label">DEMO WORKSPACE</div><label className="project-switcher-label" htmlFor="demo-project-switcher">ACTIVE PROJECT</label><div className="select-wrap project-switcher"><FolderKanban size={15} /><select id="demo-project-switcher" aria-label="Active project" value={projectId} onChange={(event) => setProjectId(event.target.value)}>{projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown size={14} /></div>
      <nav className="primary-nav" aria-label="Demo navigation">{nav.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${page === id ? "active" : ""}`} aria-current={page === id ? "page" : undefined} aria-label={label} onClick={() => setPage(id)}><Icon size={17} /><span>{label}</span>{id === "history" && <span className="nav-count">{runs.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="connection-mini"><span className="connection-dot online" />Offline demo<span className="connection-version">fixture</span></div><div className="sidebar-user"><div className="user-avatar">BP</div><div><strong>Synthetic workspace</strong><span>No API connection</span></div><button className="theme-toggle" onClick={() => { const value = theme === "dark" ? "light" : "dark"; setTheme(value); document.documentElement.dataset.theme = value; }} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button></div></div>
    </aside>
    <div className="main-column"><header className="topbar"><div className="breadcrumb"><span>BloodProbe</span><span className="crumb-sep">/</span><strong>{pageName[page]}</strong></div><div className="topbar-right"><span className="demo-mode-pill"><span />STATIC DEMO · NO BACKEND</span><span className="top-divider" /><span className="top-project">{project.name}</span><button className="icon-button top-theme" aria-label="Toggle theme" onClick={() => { const value = theme === "dark" ? "light" : "dark"; setTheme(value); document.documentElement.dataset.theme = value; }}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button></div></header>
      <main className="content-area">{showFilm && <section className="launch-film" aria-label="BloodProbe launch film"><video ref={filmRef} src={`${import.meta.env.BASE_URL}media/bloodprobe-launch-intro.mp4`} poster={`${import.meta.env.BASE_URL}media/bloodprobe-launch-poster.webp`} autoPlay={!(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false)} muted={filmMuted} playsInline controls preload="metadata" onPlay={() => setFilmPlaying(true)} onPause={() => setFilmPlaying(false)} onEnded={() => setShowFilm(false)} /><div className="launch-film-actions"><button onClick={() => { const video = filmRef.current; if (!video) return; if (video.paused) void video.play(); else video.pause(); }}>{filmPlaying ? "Pause" : "Play"}</button><button onClick={() => setFilmMuted((value) => !value)}>{filmMuted ? "Sound on" : "Mute"}</button><button onClick={() => { const video = filmRef.current; if (video) { video.currentTime = 0; void video.play(); } }}>Replay</button><button onClick={() => { sessionStorage.setItem("bloodprobe-intro-skipped", "1"); setShowFilm(false); }}>Skip intro</button><button className="launch-enter" onClick={() => { sessionStorage.setItem("bloodprobe-intro-skipped", "1"); setShowFilm(false); }}>Enter interactive demo <ArrowRight size={14} /></button></div></section>}<div className="demo-notice" role="note"><ShieldCheck size={15} /><span><strong>Interactive demo.</strong> Synthetic fixtures only; actions stay in this page and never call a Blood server or external API.</span><a href="https://github.com/kacmazm/bloodprobe">View repository <ArrowRight size={13} /></a></div>
        {page === "overview" && <DemoOverview project={project} runs={runs} counts={counts} go={setPage} openRun={openRun} />}
        {page === "projects" && <DemoProjects selectedId={projectId} select={setProjectId} />}
        {page === "snapshots" && <DemoSnapshots items={snapshots} />}
        {page === "compare" && <DemoCompare candidateId={candidateId} setCandidateId={setCandidateId} compare={compare} ignoreVolatile={ignoreVolatile} setIgnoreVolatile={setIgnoreVolatile} ignoredHeaders={ignoredHeaders} setIgnoredHeaders={setIgnoredHeaders} />}
        {page === "reports" && <DemoReport report={report} />}
        {page === "history" && <DemoHistory runs={runs} openRun={openRun} />}
      </main><footer className="statusbar"><span><span className="connection-dot online" /> Demo data is stored in this page only</span><span><a href="https://github.com/kacmazm/bloodprobe">Repository</a> · BloodProbe v0.1.0</span></footer>
    </div>
  </div>;
}

function Heading({ kicker, title, detail, action }: { kicker: string; title: string; detail: string; action?: React.ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p>{detail}</p></div>{action && <div className="heading-actions">{action}</div>}</div>; }

function DemoOverview({ project, runs, counts, go, openRun }: { project: (typeof projects)[number]; runs: FixtureRun[]; counts: Record<Verdict, number>; go: (page: DemoPage) => void; openRun: (run: FixtureRun) => void }) {
  const snapshotCount = snapshots.filter((item) => item.id.startsWith(project.id === "catalog-api" ? "catalog" : "accounts")).length;
  return <><Heading kicker="PROJECT OVERVIEW" title={project.name} detail="A walk through captured API behavior, semantic changes, and regression verdicts." action={<button className="button button-secondary" onClick={() => go("snapshots")}><Boxes size={15} /> Browse snapshots</button>} />
    <div className="metric-grid">{[{ label: "Snapshots", value: snapshotCount, hint: "Synthetic response fixtures", icon: Boxes, tone: "tone-slate" }, { label: "Comparisons", value: runs.length, hint: "Demo run history", icon: ArrowLeftRight, tone: "tone-blue" }, { label: "Passing", value: counts.Pass, hint: "No contract-breaking differences", icon: Check, tone: "tone-green" }, { label: "Failed", value: counts.Fail, hint: "Breaking response changes", icon: CircleAlert, tone: "tone-red" }].map(({ label, value, hint, icon: Icon, tone }) => <Card key={label} className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={17} /></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-hint">{hint}</div></Card>)}</div>
    <div className="overview-grid"><Card title="Recent comparisons" eyebrow="SYNTHETIC HISTORY" action={<button className="link-button" onClick={() => go("history")}>View history <ArrowRight size={13} /></button>}><div className="run-list">{runs.slice(0, 3).map((run) => <button className="run-row" key={run.id} onClick={() => openRun(run)}><span className="run-mark"><ArrowLeftRight size={14} /></span><span className="run-main"><strong>{run.id}</strong><small>{run.baseline} → {run.candidate}</small></span><span className="run-time">{run.time}</span><VerdictBadge verdict={run.verdict} /></button>)}</div></Card>
      <Card title="Verdict distribution" eyebrow="DEMO RUNS"><div className="distribution-note">Counts apply to the local synthetic history shown here.</div><div className="distribution-list">{(["Pass", "PassWithWarnings", "Fail"] as Verdict[]).map((verdict) => <div className="distribution-row" key={verdict}><span className={`distribution-key key-${verdict.toLowerCase()}`}><i />{verdict}</span><div className="distribution-track"><span className={`distribution-fill fill-${verdict.toLowerCase()}`} style={{ width: `${runs.length ? counts[verdict] / runs.length * 100 : 0}%` }} /></div><strong>{counts[verdict]}</strong></div>)}</div><div className="distribution-foot"><span>Static fixtures</span><span>{runs.length} sample runs</span></div></Card></div>
    <div className="bottom-grid"><Card title="Saved response snapshots" eyebrow="FIXTURE SET" action={<button className="link-button" onClick={() => go("snapshots")}>Browse all <ArrowRight size={13} /></button>}><div className="compact-list">{snapshots.slice(0, 3).map((item) => <div className="snapshot-row" key={item.id}><span className="snapshot-file-icon"><Braces size={14} /></span><span className="snapshot-cell-name"><span><strong>{item.id}</strong><small>GET · /v1/customers/42</small></span></span><span className={`role-pill ${item.role === "Baseline" ? "role-baseline" : "role-candidate"}`}>{item.role}</span></div>)}</div></Card><Card className="quick-card"><div className="quick-icon"><ArrowLeftRight size={16} /></div><div className="eyebrow">TRY A COMPARISON</div><h2>Explore response changes</h2><p>Run a local fixture comparison. No endpoint is contacted.</p><button className="button button-primary" onClick={() => go("compare")}>Open compare <ArrowRight size={14} /></button></Card></div>
  </>;
}

function DemoProjects({ selectedId, select }: { selectedId: string; select: (id: string) => void }) {
  return <><Heading kicker="WORKSPACE" title="Projects" detail="Sample projects organize local synthetic snapshots and runs." /><Card title="Demo projects" eyebrow="STATIC FIXTURES"><div className="project-list">{projects.map((project) => <button className={`project-row ${selectedId === project.id ? "selected" : ""}`} key={project.id} onClick={() => select(project.id)}><span className="project-avatar"><FolderKanban size={17} /></span><span className="project-copy"><strong>{project.name}</strong><small>{project.id}</small></span><span className="project-date">Updated {project.updated}</span>{selectedId === project.id ? <span className="selected-check"><Check size={14} /> Selected</span> : <ArrowRight size={14} />}</button>)}</div></Card><p className="demo-static-note">Project selection changes the displayed fixture context. The demo does not create or persist server-side projects.</p></>;
}

function DemoSnapshots({ items }: { items: FixtureSnapshot[] }) {
  const [selected, setSelected] = useState(items[0]!.id);
  const record = items.find((item) => item.id === selected) ?? items[0]!;
  return <><Heading kicker="SNAPSHOT ENGINE" title="API snapshots" detail="Versioned synthetic exchanges captured from a fictional customer API." /><div className="snapshots-layout demo-snapshot-layout"><Card title="Saved snapshots" eyebrow={`${items.length} FIXTURES`}><div className="demo-snapshot-list">{items.map((item) => <button className={`demo-snapshot-choice ${selected === item.id ? "selected" : ""}`} key={item.id} onClick={() => setSelected(item.id)}><span className="snapshot-file-icon"><Braces size={14} /></span><span className="snapshot-cell-name"><span><strong>{item.id}</strong><small>GET · /v1/customers/42</small></span></span><span className={`role-pill ${item.role === "Baseline" ? "role-baseline" : "role-candidate"}`}>{item.role}</span><span className={`http-status ${item.status < 300 ? "status-good" : "status-bad"}`}>{item.status}</span></button>)}</div></Card><Card title={record.id} eyebrow={`${record.role.toUpperCase()} · ${record.time}`}><div className="demo-snapshot-metadata"><span>Status <strong>{record.status}</strong></span><span>Duration <strong>{record.duration} ms</strong></span><span>Request <strong>GET /v1/customers/42</strong></span></div><div className="demo-code-heading">RESPONSE BODY · UTF-8 JSON</div><pre className="demo-json"><code>{record.body}</code></pre><div className="demo-code-heading">RESPONSE HEADERS</div><div className="demo-header-list">{record.headers.map((header) => <span key={header}><code>{header}</code><small>{header === "date" ? "synthetic timestamp" : header === "cf-ray" ? "synthetic edge id" : "fixture value"}</small></span>)}</div></Card></div></>;
}

function DemoCompare(props: { candidateId: string; setCandidateId: (id: string) => void; compare: () => void; ignoreVolatile: boolean; setIgnoreVolatile: (value: boolean) => void; ignoredHeaders: string[]; setIgnoredHeaders: (value: string[]) => void }) {
  return <><Heading kicker="SEMANTIC ENGINE" title="Compare snapshots" detail="Select synthetic baseline and candidate responses, then inspect a local fixture report." /><div className="demo-compare-grid"><Card title="Comparison setup" eyebrow="FIXTURE-ONLY RUN"><div className="compare-form demo-compare-form"><div className="comparison-pair"><div><label htmlFor="demo-baseline">Baseline snapshot</label><select id="demo-baseline" value="catalog-v1-baseline" disabled><option value="catalog-v1-baseline">catalog-v1-baseline · 200</option></select></div><ArrowLeftRight className="pair-arrow" size={17} /><div><label htmlFor="demo-candidate">Candidate snapshot</label><select id="demo-candidate" value={props.candidateId} onChange={(event) => props.setCandidateId(event.target.value)}>{snapshots.filter((item) => item.role === "Candidate").map((item) => <option key={item.id} value={item.id}>{item.id} · {item.status}</option>)}</select></div></div><div className="demo-scenario-hint">Choose a reordered response, header drift, optional field, or breaking change fixture.</div><ComparisonOptionsPanel enabled={props.ignoreVolatile} onEnabledChange={props.setIgnoreVolatile} ignoredHeaders={props.ignoredHeaders} onIgnoredHeadersChange={props.setIgnoredHeaders} /><button className="button button-primary" onClick={props.compare}><ArrowLeftRight size={15} /> Run fixture comparison</button></div></Card><Card title="What the engine compares" eyebrow="SAME ANALYSIS CONTRACT"><ul className="demo-check-list"><li><Check size={15} /> HTTP status and response outcome</li><li><Check size={15} /> Headers (exact names, case-insensitive)</li><li><Check size={15} /> JSON structure and values</li><li><Check size={15} /> Assertions and policy severity</li></ul><p className="demo-static-note">This static page illustrates results with fixtures. It does not call the Blood comparison engine.</p></Card></div></>;
}

function DemoReport({ report }: { report: FixtureReport }) {
  const counts = { Info: report.differences.filter((item) => item.severity === "Info").length, Warning: report.differences.filter((item) => item.severity === "Warning").length, Error: report.differences.filter((item) => item.severity === "Error").length, Critical: report.differences.filter((item) => item.severity === "Critical").length };
  return <><Heading kicker="SYNTHETIC REPORT" title="Regression report" detail="Fixture report · no API request was executed." /><div className={`demo-report-hero ${report.verdict === "Fail" ? "failed" : report.verdict === "PassWithWarnings" ? "warning" : "passed"}`}><div><span className="eyebrow">FINAL VERDICT</span><div className="demo-verdict"><VerdictBadge verdict={report.verdict} /><strong>{report.verdict === "Fail" ? "Breaking response behavior detected" : report.verdict === "PassWithWarnings" ? "Differences need review" : "No contract-breaking differences"}</strong></div><p>Baseline <code>catalog-v1-baseline</code> → candidate <code>{report.candidate}</code></p></div><div className="demo-report-id">RUN ID<strong>{report.id}</strong></div></div>
    <div className="severity-count-grid">{(["Critical", "Error", "Warning", "Info"] as Severity[]).map((severity) => <div className={`severity-count count-${severity.toLowerCase()}`} key={severity}><span>{severity}</span><strong>{counts[severity]}</strong></div>)}</div>
    <Card title="Classified differences" eyebrow={`${report.differences.length} DIFFERENCES`}>{report.differences.length ? <div className="difference-list">{report.differences.map((item) => <div className="difference-row" key={item.path}><div className="difference-top"><span className="diff-kind">{item.kind}</span><SeverityBadge severity={item.severity} /><code className="pointer-path">{item.path}</code></div><p>{item.explanation}</p><div className="diff-values"><div><span>BASELINE</span><code>{item.before}</code></div><ArrowLeftRight size={14} /><div><span>CANDIDATE</span><code>{item.after}</code></div></div></div>)}</div> : <div className="demo-report-clean"><Check size={16} />Semantic JSON and selected header comparisons are clean.</div>}</Card>
    <div className="report-lower"><Card title="Assertion results" eyebrow={`${report.assertions.length} CHECKS`}><div className="assertion-list">{report.assertions.map((assertion) => <div className="assertion-row" key={assertion.path}><span className={`assertion-state ${assertion.verdict === "Pass" ? "assertion-pass" : "assertion-fail"}`}>{assertion.verdict === "Pass" ? <Check size={13} /> : <CircleAlert size={13} />}</span><span className="assertion-copy"><strong>{assertion.label}</strong><small>{assertion.verdict === "Pass" ? "Fixture satisfies this assertion." : "Fixture violates this assertion."}</small></span><code>{assertion.path}</code></div>)}</div></Card><Card title="Report details" eyebrow="POLICY SUMMARY"><div className="summary-lines"><div><span>Policy</span><strong>default-v1</strong></div><div><span>Baseline</span><strong>catalog-v1-baseline</strong></div><div><span>Candidate</span><strong>{report.candidate}</strong></div><div><span>Ignored headers</span><strong>{report.ignoredHeaders.length ? report.ignoredHeaders.join(", ") : "None"}</strong></div></div></Card></div>
  </>;
}

function DemoHistory({ runs, openRun }: { runs: FixtureRun[]; openRun: (run: FixtureRun) => void }) {
  return <><Heading kicker="SYNTHETIC HISTORY" title="Execution history" detail="Sample run ordering and verdicts from this in-browser fixture session." /><Card title="Comparison runs" eyebrow={`${runs.length} LOCAL FIXTURES`}><div className="history-table-head"><span>RUN</span><span>SNAPSHOTS</span><span>VERDICT</span><span>CREATED</span><span /></div><div className="history-list">{runs.map((run) => <button className="history-row demo-history-row" key={run.id} onClick={() => openRun(run)}><span className="history-run"><strong>{run.id}</strong><small>Static fixture report</small></span><span className="history-snapshots"><span>{run.baseline}</span><ArrowRight size={12} /><span>{run.candidate}</span></span><VerdictBadge verdict={run.verdict} /><span className="table-muted">{run.time}</span><ArrowRight size={14} /></button>)}</div><div className="pagination"><span>All fixture records · no persistence</span><span className="demo-static-note">New comparisons appear at the top.</span></div></Card></>;
}
