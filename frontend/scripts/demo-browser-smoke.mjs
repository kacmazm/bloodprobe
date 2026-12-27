import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const demoPath = process.env.BLOODPROBE_DEMO_PATH ?? "/demo/";
const baseUrl = process.env.BLOODPROBE_PREVIEW_ORIGIN ?? "http://127.0.0.1:4173";
const demoUrl = new URL(demoPath, baseUrl).toString();
const executablePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const preview = spawn(process.execPath, ["scripts/demo-static-preview.mjs"], { stdio: "ignore", env: process.env });
let browser;

try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(demoUrl);
      if (response.ok) { ready = true; break; }
    } catch { /* Vite preview is still starting. */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.equal(ready, true, `static dashboard did not serve ${demoUrl}`);

  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  const response = await page.goto(demoUrl, { waitUntil: "networkidle" });
  assert.equal(response?.status(), 200);
  await page.getByText("STATIC DEMO · NO BACKEND").waitFor();
  await page.getByRole("heading", { name: "Catalog API" }).waitFor();
  const film = page.locator("video");
  await film.waitFor();
  await page.waitForFunction(() => { const video = document.querySelector("video"); return !!video && video.readyState >= 2 && video.videoWidth === 1920 && video.videoHeight === 1080; });
  await film.evaluate((video) => video.play());
  await page.waitForFunction(() => (document.querySelector("video")?.currentTime ?? 0) > 0.15);
  await page.getByRole("button", { name: "Sound on" }).click();
  assert.equal(await film.evaluate((video) => video.muted), false);
  await page.getByRole("button", { name: "Mute" }).click();
  assert.equal(await film.evaluate((video) => video.muted), true);
  await film.evaluate((video) => { video.currentTime = 5; });
  await page.getByRole("button", { name: "Replay" }).click();
  await page.waitForFunction(() => (document.querySelector("video")?.currentTime ?? 99) < 1);
  await page.getByRole("button", { name: "Skip intro" }).click();
  assert.equal(await page.locator("video").count(), 0);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("STATIC DEMO · NO BACKEND").waitFor();

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("Candidate snapshot").selectOption("catalog-v2-header-drift");
  await page.getByRole("button", { name: "Run fixture comparison" }).click();
  await page.getByText("PassWithWarnings").waitFor();
  await page.getByText("/response/headers/date").waitFor();

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("Candidate snapshot").selectOption("catalog-v2-header-drift");
  await page.getByRole("checkbox", { name: "Ignore volatile headers" }).check();
  await page.getByRole("button", { name: "Run fixture comparison" }).click();
  await page.getByText("No contract-breaking differences").waitFor();
  await page.getByText("date, age, cf-ray, report-to", { exact: true }).waitFor();

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("Candidate snapshot").selectOption("catalog-v2-optional");
  await page.getByRole("button", { name: "Run fixture comparison" }).click();
  await page.getByText("JsonFieldAdded").waitFor();
  await page.getByText("/customer/plan").waitFor();

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("Candidate snapshot").selectOption("catalog-v2-breaking");
  await page.getByRole("button", { name: "Run fixture comparison" }).click();
  await page.getByText("Breaking response behavior detected").waitFor();
  await page.locator("code").filter({ hasText: "/response/status" }).first().waitFor();
  await page.getByText("Customer email is present").waitFor();

  await page.getByRole("button", { name: "History" }).click();
  await page.getByText("cmp-demo-breaking").waitFor();
  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByRole("button", { name: "Accounts API accounts-api" }).waitFor();
  await page.getByRole("button", { name: "Toggle theme" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");

  await page.setViewportSize({ width: 390, height: 844 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.equal(width <= 390, true, `demo overflows a 390px viewport (document width ${width})`);
  const foreignRequests = requests.filter((url) => !url.startsWith(baseUrl));
  const apiRequests = requests.filter((url) => new URL(url).pathname.includes("/api/"));
  assert.deepEqual(foreignRequests, [], "static demo must not contact external origins");
  assert.deepEqual(apiRequests, [], "static demo must not call the Blood API");
  console.log("BloodProbe static demo browser smoke: PASS direct navigation, refresh, fixture compare Pass/Fail/Warnings, ignored headers, assertions, history, themes, mobile layout, no API or external requests");
} finally {
  await browser?.close();
  preview.kill("SIGTERM");
}
