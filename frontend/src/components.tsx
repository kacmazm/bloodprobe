import { useState, type PropsWithChildren } from "react";
import { AlertCircle, Check, CircleHelp, LoaderCircle, Plus, ShieldAlert } from "lucide-react";
import type { Severity, Verdict } from "./api";
import { normalizeHeaderName, toggleHeaderName, VOLATILE_HEADER_PRESET } from "./compare-options";

export function ComparisonOptionsPanel({ enabled, onEnabledChange, ignoredHeaders, onIgnoredHeadersChange }: {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  ignoredHeaders: string[];
  onIgnoredHeadersChange: (headers: string[]) => void;
}) {
  const [customHeaders, setCustomHeaders] = useState<string[]>([]);
  const [headerInput, setHeaderInput] = useState("");
  const [headerError, setHeaderError] = useState("");
  const options = [...VOLATILE_HEADER_PRESET, ...customHeaders];

  function addHeader() {
    const normalized = normalizeHeaderName(headerInput);
    if (!normalized) { setHeaderError("Enter a valid HTTP header name without spaces or a colon."); return; }
    if (options.some((header) => normalizeHeaderName(header) === normalized)) { setHeaderError("That header is already in the list."); return; }
    setCustomHeaders((current) => [...current, normalized]);
    onIgnoredHeadersChange(toggleHeaderName(ignoredHeaders, normalized, true));
    setHeaderInput(""); setHeaderError("");
  }

  return <section className="comparison-options" aria-labelledby="comparison-options-heading">
    <div className="comparison-options-heading"><div><div className="eyebrow">COMPARISON FILTERS</div><h3 id="comparison-options-heading">Volatile response headers</h3><p>Only checked header names are excluded. No other headers are ignored automatically.</p></div></div>
    <label className="comparison-filter-toggle">
      <input type="checkbox" aria-label="Ignore volatile headers" checked={enabled} onChange={(event) => onEnabledChange(event.target.checked)} />
      <span><strong>Ignore volatile headers</strong><small>Disabled by default; status and response body comparisons always remain active.</small></span>
    </label>
    {enabled && <div className="ignored-header-editor">
      <div className="volatile-header-grid">{options.map((header) => <label className="volatile-header-option" key={header}>
        <input type="checkbox" aria-label={`Ignore ${header} header`} checked={ignoredHeaders.some((item) => normalizeHeaderName(item) === header)} onChange={(event) => onIgnoredHeadersChange(toggleHeaderName(ignoredHeaders, header, event.target.checked))} />
        <code>{header}</code><span>{(VOLATILE_HEADER_PRESET as readonly string[]).includes(header) ? "Preset" : "Custom"}</span>
      </label>)}</div>
      <div className="ignored-header-add"><label htmlFor="custom-ignored-header">Add a header name</label><div><input id="custom-ignored-header" value={headerInput} onChange={(event) => { setHeaderInput(event.target.value); setHeaderError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addHeader(); } }} placeholder="x-request-id" autoComplete="off" spellCheck={false} /><button type="button" className="button button-secondary button-small" onClick={addHeader} disabled={!headerInput.trim()}><Plus size={13} /> Add header</button></div>{headerError && <p className="comparison-option-error" role="alert">{headerError}</p>}</div>
      <p className="comparison-option-note">Ignored names use case-insensitive exact matching. Unchecked or unlisted headers continue to be compared.</p>
    </div>}
  </section>;
}

export function IgnoredHeadersSummary({ headers }: { headers: string[] }) {
  return <Card title="Applied comparison filters" eyebrow="SAVED WITH THIS REPORT">
    {headers.length === 0 ? <p className="ignored-summary-empty">No response headers were excluded.</p> : <><p className="ignored-summary-empty">These exact header names were excluded case-insensitively:</p><div className="ignored-header-badges">{headers.map((header) => <code key={header}>{header}</code>)}</div></>}
  </Card>;
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const icon = verdict === "Pass" ? <Check size={13} /> : verdict === "Fail" ? <AlertCircle size={13} /> : verdict === "Inconclusive" ? <CircleHelp size={13} /> : null;
  return <span className={`badge verdict-${verdict.toLowerCase()}`}>{icon}{verdict}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge severity-${severity.toLowerCase()}`}><span className="severity-dot" />{severity}</span>;
}

export function Card({ title, eyebrow, action, children, className = "" }: PropsWithChildren<{ title?: string; eyebrow?: string; action?: React.ReactNode; className?: string }>) {
  return <section className={`card ${className}`}>
    {(title || eyebrow || action) && <div className="card-heading">
      <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}{title && <h2>{title}</h2>}</div>
      {action}
    </div>}
    {children}
  </section>;
}

export function EmptyState({ title, detail, icon = "◌" }: { title: string; detail: string; icon?: string }) {
  return <div className="empty-state"><span className="empty-icon" aria-hidden="true">{icon}</span><strong>{title}</strong><p>{detail}</p></div>;
}

export function ErrorNotice({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return <div className="notice notice-error" role="alert"><ShieldAlert size={16} /><span>{message}</span>{onDismiss && <button className="icon-button compact" aria-label="Dismiss error" onClick={onDismiss}>×</button>}</div>;
}

export function Loading({ label = "Loading data" }: { label?: string }) {
  return <div className="loading" role="status"><LoaderCircle className="spin" size={18} />{label}</div>;
}

export function ButtonSpinner() { return <LoaderCircle className="spin" size={15} />; }
