import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const token = process.env.BLOODPROBE_TEST_TOKEN;
if (!token || token.length < 32) throw new Error("BLOODPROBE_TEST_TOKEN must contain the temporary local integration token.");
const dashboardUrl = process.env.BLOODPROBE_DASHBOARD_URL ?? "http://127.0.0.1:8787";
const runPrefix = `volatile-pokeapi-${Date.now()}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(dashboardUrl, { waitUntil: "networkidle" });
  await page.getByLabel("API access token").fill(token);
  await page.getByRole("button", { name: "Connect locally" }).click();
  await page.getByText("API online").waitFor();
  await page.getByLabel("Active project").selectOption("manual-qa");

  async function run({ baseline, candidate, runId, ignoreVolatile }) {
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: /Compare/ }).click();
    await page.getByLabel("Baseline").selectOption(baseline);
    await page.getByLabel("Candidate").selectOption(candidate);
    await page.getByLabel("Run ID").fill(runId);
    const toggle = page.getByRole("checkbox", { name: "Ignore volatile headers" });
    if (ignoreVolatile && !(await toggle.isChecked())) await toggle.check();
    if (!ignoreVolatile && await toggle.isChecked()) await toggle.uncheck();
    if (ignoreVolatile) {
      for (const name of ["date", "age", "cf-ray", "report-to"]) assert.equal(await page.getByRole("checkbox", { name: `Ignore ${name} header` }).isChecked(), true, `${name} preset should be selected`);
    }
    await page.getByRole("button", { name: "Run comparison" }).click();
    await page.getByRole("heading", { name: "Regression report" }).waitFor();
    return page.evaluate(async ({ id, accessToken }) => {
      const response = await fetch(`/api/v1/reports/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      return { status: response.status, report: await response.json() };
    }, { id: runId, accessToken: token });
  }

  const unfiltered = await run({ baseline: "pokemon-baseline", candidate: "pokeapi", runId: `${runPrefix}-unfiltered`, ignoreVolatile: false });
  assert.equal(unfiltered.status, 200);
  assert.equal(unfiltered.report.verdict, "PassWithWarnings");
  assert.deepEqual(unfiltered.report.differences.map((item) => item.difference.path), [
    "/response/headers/age", "/response/headers/cf-ray", "/response/headers/date", "/response/headers/report-to",
  ]);
  assert.deepEqual(unfiltered.report.ignored_headers, []);
  assert.equal(await page.getByText("No response headers were excluded.").count(), 1);
  const legacyRequest = await page.evaluate(async ({ id, accessToken }) => {
    const response = await fetch("/api/v1/projects/manual-qa/comparisons", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ run_id: id, baseline_id: "pokemon-baseline", candidate_id: "pokeapi", assertions: [] }),
    });
    return { status: response.status, report: await response.json() };
  }, { id: `${runPrefix}-legacy-options-omitted`, accessToken: token });
  assert.equal(legacyRequest.status, 200, "existing comparison clients may omit compare_options");
  assert.equal(legacyRequest.report.verdict, "PassWithWarnings");
  assert.deepEqual(legacyRequest.report.ignored_headers, []);

  const filtered = await run({ baseline: "pokemon-baseline", candidate: "pokeapi", runId: `${runPrefix}-volatile-ignored`, ignoreVolatile: true });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.report.verdict, "Pass");
  assert.deepEqual(filtered.report.differences, []);
  assert.deepEqual(filtered.report.ignored_headers, ["date", "age", "cf-ray", "report-to"]);
  for (const name of filtered.report.ignored_headers) assert.equal(await page.getByText(name, { exact: true }).count(), 1, `${name} should be shown in the report`);
  await mkdirSync("../docs/screenshots", { recursive: true });
  await page.screenshot({ path: "../docs/screenshots/comparison-volatile-headers-pass.png", fullPage: true });

  const bodyRegression = await run({ baseline: "base", candidate: "changed-type", runId: `${runPrefix}-body-preserved`, ignoreVolatile: true });
  assert.equal(bodyRegression.status, 200);
  assert.equal(bodyRegression.report.verdict, "Fail");
  assert.ok(bodyRegression.report.differences.some((item) => item.difference.kind === "JsonTypeChanged" && item.difference.path === "/response/body/id"), "volatile header filtering must preserve unrelated JSON type differences");
  assert.deepEqual(bodyRegression.report.ignored_headers, ["date", "age", "cf-ray", "report-to"]);
  console.log("Volatile-header dashboard integration: PASS unfiltered warnings, four-header filter clean Pass, persisted applied filters, unrelated JSON regression preserved");
} finally {
  await browser.close();
}
