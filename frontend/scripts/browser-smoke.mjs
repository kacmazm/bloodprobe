import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const token = process.env.BLOODPROBE_TEST_TOKEN;
if (!token || token.length < 32) throw new Error("BLOODPROBE_TEST_TOKEN must contain the temporary local integration token.");
const suffix = String(Date.now());
const executablePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

try {
  const response = await page.goto(process.env.BLOODPROBE_DASHBOARD_URL ?? "http://127.0.0.1:8787", { waitUntil: "networkidle" });
  assert.equal(response?.status(), 200, "Blood should serve the compiled dashboard index");
  await assert.doesNotReject(page.getByRole("heading", { name: "Connect to BloodProbe" }).waitFor());

  await page.getByLabel("API access token").fill("x".repeat(40));
  await page.getByRole("button", { name: "Connect locally" }).click();
  await page.getByRole("alert").getByText("valid bearer token required").waitFor();
  await page.getByRole("button", { name: "Disconnect" }).click();

  await page.route("**/api/v1/projects", (route) => route.abort());
  await page.getByLabel("API access token").fill(token);
  await page.getByLabel("API access token").press("Enter");
  await page.getByRole("alert").getByText("offline or unreachable").waitFor();
  await page.unroute("**/api/v1/projects");
  await page.getByRole("button", { name: "Disconnect" }).click();

  await page.getByLabel("API access token").fill(token);
  await page.getByRole("button", { name: "Connect locally" }).click();
  await page.getByText("API online").waitFor();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent !== "Connect to BloodProbe", undefined, { timeout: 10000 }).catch(async () => {
    throw new Error(`valid API connection did not open overview; current UI: ${(await page.locator("body").innerText()).slice(-1200)}`);
  });

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("heading", { name: "Network & Security" }).waitFor();
  const externalToggle = page.getByRole("checkbox", { name: "External API access" });
  assert.equal(await externalToggle.isEnabled(), true, "test server explicitly permits external-target settings");
  if (await externalToggle.isChecked()) {
    await externalToggle.uncheck();
    const oldDummyJsonOrigin = page.getByRole("button", { name: "Remove https://dummyjson.com" });
    if (await oldDummyJsonOrigin.count()) await oldDummyJsonOrigin.click();
    await page.getByRole("button", { name: "Save network settings" }).click();
    await page.getByRole("status").getByText("Network settings saved.").waitFor();
  }
  assert.equal(await externalToggle.isChecked(), false, "external access must be disabled before the dashboard test begins");
  await page.getByLabel("Add authorized origin").fill("https://dummyjson.com");
  await page.getByRole("button", { name: "Add origin" }).click();
  await externalToggle.check();
  await page.getByRole("button", { name: "Save network settings" }).click();
  await page.getByRole("status").getByText("Network settings saved.").waitFor();
  const savedNetworkSettings = await page.evaluate(async ({ accessToken }) => {
    const response = await fetch("/api/v1/settings/network", { headers: { Authorization: `Bearer ${accessToken}` } });
    return { status: response.status, body: await response.json() };
  }, { accessToken: token });
  assert.equal(savedNetworkSettings.status, 200);
  assert.equal(savedNetworkSettings.body.settings.external_api_access_enabled, true);
  assert.equal(savedNetworkSettings.body.settings.authorized_origins.includes("https://dummyjson.com"), true);
  await mkdirSync("../docs/screenshots", { recursive: true });
  await page.screenshot({ path: "../docs/screenshots/network-settings.png", fullPage: true });

  await page.getByRole("button", { name: "Toggle theme" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");

  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByLabel("Project name").fill(`Browser integration ${suffix}`);
  await page.getByLabel("Project ID").fill(`browser-integration-${suffix}`);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Snapshots", undefined, { timeout: 10000 }).catch(async () => {
    throw new Error(`project creation did not open snapshots; current UI: ${(await page.locator("body").innerText()).slice(-1200)}`);
  });

  const xssName = `<img src=x onerror="window.__bloodprobeXss=true"> ${suffix}`;
  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByLabel("Project name").fill(xssName);
  await page.getByLabel("Project ID").fill(`browser-xss-${suffix}`);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Snapshots", undefined, { timeout: 10000 }).catch(async () => {
    throw new Error(`XSS fixture project create failed; current UI: ${(await page.locator("body").innerText()).slice(-1200)}`);
  });
  await page.getByRole("button", { name: "Projects" }).click();
  await page.waitForFunction((name) => document.querySelector(".project-list")?.textContent?.includes(name), xssName);
  assert.equal(await page.locator("img[src=x]").count(), 0, "untrusted project names must remain text");
  assert.equal(await page.evaluate(() => Boolean(window.__bloodprobeXss)), false);
  await page.getByLabel("Active project").selectOption(`browser-xss-${suffix}`);
  await page.getByRole("button", { name: "Overview" }).click();
  await page.waitForFunction((name) => document.querySelector("h1")?.textContent === name, xssName);
  await page.setViewportSize({ width: 1250, height: 900 });
  const untrustedNameLayout = await page.evaluate(() => {
    const headingNode = document.querySelector(".page-heading h1");
    const heading = headingNode?.getBoundingClientRect();
    const lineHeight = headingNode ? Number.parseFloat(getComputedStyle(headingNode).lineHeight) : 0;
    return { viewport: window.innerWidth, document: document.documentElement.scrollWidth, headingRight: heading?.right ?? 0, wrapped: Boolean(headingNode && headingNode.scrollHeight > lineHeight * 1.5) };
  });
  assert.equal(untrustedNameLayout.document > untrustedNameLayout.viewport, false, `untrusted project name must not create horizontal overflow: ${JSON.stringify(untrustedNameLayout)}`);
  assert.equal(untrustedNameLayout.headingRight > untrustedNameLayout.viewport, false, `untrusted project heading must stay in the viewport: ${JSON.stringify(untrustedNameLayout)}`);
  assert.equal(untrustedNameLayout.wrapped, true, `long project names should wrap before consuming the whole overview row: ${JSON.stringify(untrustedNameLayout)}`);
  await page.screenshot({ path: "../docs/screenshots/dashboard-untrusted-project-name-contained.png", fullPage: true });
  await page.getByLabel("Active project").selectOption(`browser-integration-${suffix}`);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Snapshots", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Snapshots");

  await page.getByLabel("Snapshot ID").fill(`external-base-${suffix}`);
  await page.getByLabel("Snapshot role").selectOption("baseline");
  await page.getByLabel("Target URL").fill("https://dummyjson.com/products/1");
  await page.getByRole("button", { name: "Capture once" }).click();
  await page.getByText(`Snapshot “external-base-${suffix}” captured and redacted.`).waitFor({ timeout: 30000 });
  await page.getByLabel("Snapshot ID").fill(`external-candidate-${suffix}`);
  await page.getByLabel("Snapshot role").selectOption("candidate");
  await page.getByLabel("Target URL").fill("https://dummyjson.com/products/1");
  await page.getByRole("button", { name: "Capture once" }).click();
  await page.getByText(`Snapshot “external-candidate-${suffix}” captured and redacted.`).waitFor({ timeout: 30000 });
  const externalSnapshots = await page.evaluate(async ({ baseId, candidateId, accessToken }) => {
    async function read(id) {
      const response = await fetch(`/api/v1/snapshots/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      const payload = await response.json();
      return { status: response.status, outcome: payload.snapshot?.outcome };
    }
    return { baseline: await read(baseId), candidate: await read(candidateId) };
  }, { baseId: `external-base-${suffix}`, candidateId: `external-candidate-${suffix}`, accessToken: token });
  if (externalSnapshots.baseline.outcome?.Response && externalSnapshots.candidate.outcome?.Response) {
    await page.getByRole("button", { name: "Compare" }).click();
    await page.getByLabel("Baseline").selectOption(`external-base-${suffix}`);
    await page.getByLabel("Candidate").selectOption(`external-candidate-${suffix}`);
    await page.getByLabel("Run ID").fill(`external-run-${suffix}`);
    await page.getByRole("button", { name: "Run comparison" }).click();
    await page.getByRole("heading", { name: "Regression report" }).waitFor();
    const externalReport = await page.evaluate(async ({ runId, accessToken }) => {
      const response = await fetch(`/api/v1/reports/${encodeURIComponent(runId)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      return { status: response.status, report: await response.json() };
    }, { runId: `external-run-${suffix}`, accessToken: token });
    assert.equal(externalReport.status, 200);
    assert.ok(["Pass", "PassWithWarnings"].includes(externalReport.report.verdict), `external comparison should pass without contract regressions: ${externalReport.report.verdict}`);
    console.log(`External HTTPS integration: product captures returned HTTP ${externalSnapshots.baseline.outcome.Response[0].status_code}/${externalSnapshots.candidate.outcome.Response[0].status_code}; regression verdict ${externalReport.report.verdict}.`);
  } else {
    console.log(`External HTTPS integration could not complete both exchanges: ${JSON.stringify(externalSnapshots)}`);
  }
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Remove https://dummyjson.com" }).click();
  await externalToggle.uncheck();
  await page.getByRole("button", { name: "Save network settings" }).click();
  await page.getByRole("status").getByText("Network settings saved.").waitFor();
  await page.getByRole("button", { name: "Snapshots", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Snapshots");

  async function capture(id, role, path) {
    await page.getByLabel("Snapshot ID").fill(id);
    await page.getByLabel("Snapshot role").selectOption(role);
    await page.getByLabel("Target URL").fill(`http://127.0.0.1:18088/fixtures/${path}`);
    await page.getByRole("button", { name: "Capture once" }).click();
    await page.waitForFunction((snapshotId) => document.body.innerText.includes(`Snapshot “${snapshotId}” captured and redacted.`), id);
  }

  await page.getByLabel("Request headers").fill(JSON.stringify([{ name: "Authorization", value: "Bearer synthetic-browser-token-for-redaction" }]));
  await capture(`browser-base-${suffix}`, "baseline", "json");
  const storedBaseline = await page.evaluate(async ({ id, accessToken }) => {
    const response = await fetch(`/api/v1/snapshots/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    return response.text();
  }, { id: `browser-base-${suffix}`, accessToken: token });
  assert.equal(storedBaseline.includes("synthetic-browser-token-for-redaction"), false, "synthetic credential must not survive API persistence");
  assert.equal(storedBaseline.includes("[REDACTED]"), true);
  await capture(`browser-good-${suffix}`, "candidate", "json");
  await capture(`browser-bad-${suffix}`, "candidate", "not-found");

  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByLabel("Baseline").selectOption(`browser-base-${suffix}`);
  await page.getByLabel("Candidate").selectOption(`browser-good-${suffix}`);
  await page.getByLabel("Run ID").fill(`browser-pass-${suffix}`);
  await page.locator(".advanced-config summary").click();
  await page.getByLabel("Assertion rules").fill('[{"ExpectedStatus":{"status":200}}]');
  await page.getByRole("button", { name: "Run comparison" }).click();
  await page.getByRole("heading", { name: "Regression report" }).waitFor();
  await page.waitForFunction(() => document.body.innerText.includes("Pass"));

  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByLabel("Baseline").selectOption(`browser-base-${suffix}`);
  await page.getByLabel("Candidate").selectOption(`browser-bad-${suffix}`);
  await page.getByLabel("Run ID").fill(`browser-fail-${suffix}`);
  await page.locator(".advanced-config summary").click();
  await page.getByLabel("Assertion rules").fill('[{"ExpectedStatus":{"status":200}}]');
  await page.getByRole("button", { name: "Run comparison" }).click();
  await page.getByRole("heading", { name: "Regression report" }).waitFor();
  await page.getByText("Fail", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Export JSON" }).count(), 1);
  mkdirSync("../docs/screenshots", { recursive: true });
  await page.screenshot({ path: "../docs/screenshots/dashboard-report-fail.png", fullPage: true });

  await page.getByRole("button", { name: "Overview" }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent?.startsWith("Browser integration"));
  await page.waitForFunction(() => document.querySelector(".nav-item[aria-current='page']")?.textContent?.includes("Overview"));
  await page.waitForTimeout(200);
  await page.screenshot({ path: "../docs/screenshots/dashboard-overview-dark.png", fullPage: true });
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await page.screenshot({ path: "../docs/screenshots/dashboard-overview-light.png", fullPage: true });
  await page.getByRole("button", { name: "Toggle theme" }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: /Execution history/ }).click();
  await page.getByRole("button", { name: `browser-pass-${suffix}` }).waitFor();
  await page.getByRole("button", { name: `browser-fail-${suffix}` }).waitFor();

  const bulkStatus = await page.evaluate(async ({ projectId, accessToken, suffix }) => {
    for (let i = 0; i < 101; i += 1) {
      const response = await fetch(`/api/v1/projects/${encodeURIComponent(projectId)}/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ id: `browser-page-${suffix}-${i}`, method: "Get", url: "http://127.0.0.1:18088/fixtures/json", role: "candidate", headers: [], allow_modify: false }),
      });
      if (!response.ok) return { ok: false, status: response.status, item: i };
    }
    return { ok: true, status: 201, item: 101 };
  }, { projectId: `browser-integration-${suffix}`, accessToken: token, suffix });
  assert.equal(bulkStatus.ok, true, `API should accept pagination fixture records: ${JSON.stringify(bulkStatus)}`);
  await page.getByRole("button", { name: "Snapshots", exact: true }).click();
  await page.getByRole("button", { name: "Refresh project data" }).click();
  await page.getByText("100 LOADED · OFFSET 0").waitFor();
  await page.getByRole("button", { name: /Next/ }).waitFor();
  assert.equal(await page.getByRole("button", { name: /Next/ }).isEnabled(), true);
  await page.getByRole("button", { name: /Next/ }).click();
  await page.getByText("6 LOADED · OFFSET 100").waitFor();
  await page.getByRole("button", { name: /Previous/ }).click();
  await page.getByText("100 LOADED · OFFSET 0").waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    elements: [...document.querySelectorAll("body *")].filter((node) => node.scrollWidth > node.clientWidth + 1).slice(0, 12).map((node) => `${node.tagName}.${(node instanceof HTMLElement ? node.className : "").toString()} scroll=${node.scrollWidth} client=${node.clientWidth} text=${(node.textContent ?? "").slice(0, 80)}`),
  }));
  assert.equal(overflow.width > 390, false, `mobile view should not overflow horizontally: ${JSON.stringify(overflow)}`);
  assert.deepEqual(pageErrors, [], "browser should not report uncaught errors");
  console.log("Dashboard browser integration: PASS Blood static serving, auth/unauthorized/offline, keyboard navigation, themes, XSS text rendering, redaction, project and snapshot capture, Pass/Fail reports, snapshot pagination, history, mobile layout");
} finally {
  await browser.close();
}
