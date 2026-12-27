import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ComparisonOptionsPanel, ErrorNotice, IgnoredHeadersSummary, SeverityBadge, VerdictBadge } from "../src/components";
import { VOLATILE_HEADER_PRESET, normalizeHeaderName, toggleHeaderName } from "../src/compare-options";

describe("dashboard status components", () => {
  it("renders a completed failing regression verdict accessibly", () => {
    render(<VerdictBadge verdict="Fail" />);
    expect(screen.getByText("Fail")).toBeInTheDocument();
  });

  it("keeps severity labels visible and distinct", () => {
    render(<><SeverityBadge severity="Critical" /><SeverityBadge severity="Info" /></>);
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("Info")).toBeInTheDocument();
  });

  it("announces API errors and exposes a keyboard reachable dismiss action", () => {
    render(<ErrorNotice message="BloodProbe API is offline." onDismiss={() => undefined} />);
    expect(screen.getByRole("alert")).toHaveTextContent("BloodProbe API is offline.");
    expect(screen.getByRole("button", { name: "Dismiss error" })).toBeInTheDocument();
  });

  it("renders hostile API text as text instead of creating markup", () => {
    const payload = '<img src=x onerror="window.__xss=true">';
    render(<ErrorNotice message={payload} />);
    expect(screen.getByRole("alert")).toHaveTextContent(payload);
    expect(document.querySelector("img[src='x']")).toBeNull();
    expect(Reflect.get(window, "__xss")).toBeUndefined();
  });
});

describe("comparison header filters", () => {
  function Harness() {
    const [enabled, setEnabled] = useState(false);
    const [ignoredHeaders, setIgnoredHeaders] = useState<string[]>([...VOLATILE_HEADER_PRESET]);
    return <ComparisonOptionsPanel enabled={enabled} onEnabledChange={setEnabled} ignoredHeaders={ignoredHeaders} onIgnoredHeadersChange={setIgnoredHeaders} />;
  }

  it("keeps filtering off by default, and exposes selectable volatile presets when enabled", () => {
    render(<Harness />);
    const toggle = screen.getByRole("checkbox", { name: "Ignore volatile headers" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    for (const name of VOLATILE_HEADER_PRESET) expect(screen.getByRole("checkbox", { name: `Ignore ${name} header` })).toBeChecked();
  });

  it("lets users deselect presets and add a validated custom exact header name", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Ignore volatile headers" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Ignore date header" }));
    expect(screen.getByRole("checkbox", { name: "Ignore date header" })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText("Add a header name"), { target: { value: "X-Request-ID" } });
    fireEvent.click(screen.getByRole("button", { name: "Add header" }));
    expect(screen.getByRole("checkbox", { name: "Ignore x-request-id header" })).toBeChecked();
    fireEvent.change(screen.getByLabelText("Add a header name"), { target: { value: "bad header" } });
    fireEvent.click(screen.getByRole("button", { name: "Add header" }));
    expect(screen.getByRole("alert")).toHaveTextContent("valid HTTP header name");
  });

  it("normalizes names case-insensitively and removes only the exact name", () => {
    expect(normalizeHeaderName(" CF-RAY ")).toBe("cf-ray");
    expect(normalizeHeaderName("X Bad")).toBeNull();
    expect(toggleHeaderName(["date", "x-request-id"], "DATE", false)).toEqual(["x-request-id"]);
  });

  it("shows the exact applied ignored headers in the report summary", () => {
    render(<IgnoredHeadersSummary headers={["date", "cf-ray"]} />);
    expect(screen.getByText("These exact header names were excluded case-insensitively:")).toBeInTheDocument();
    expect(screen.getByText("date")).toBeInTheDocument();
    expect(screen.getByText("cf-ray")).toBeInTheDocument();
  });
});
