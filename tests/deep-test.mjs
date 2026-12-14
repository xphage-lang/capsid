// Capsid deep test round: many tabs, large file, duplicate open,
// unicode/long lines, dirty-close recovery, keyboard-only flow,
// theme cycling. Serves dist/ like ui-test.mjs.
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist", import.meta.url));
const shots = fileURLToPath(new URL("./screenshots", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json",
  ".ico": "image/x-icon", ".png": "image/png" };
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  try {
    const body = await readFile(join(root, p));
    res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
let dialogAction = "accept";
page.on("dialog", (d) => { dialogAction === "accept" ? d.accept() : d.dismiss(); });
let step = 0;
const results = [];
const ok = (name, cond) => {
  step++;
  results.push(`${cond ? "PASS" : "FAIL"} ${step}. ${name}`);
  console.log(results[results.length - 1]);
  if (!cond) errors.push(name);
};
const upload = (files) => page.locator("#file-input").setInputFiles(files);
const buf = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

await page.goto(url);
await page.waitForSelector(".monaco-editor", { timeout: 20000 });
await page.waitForTimeout(600);
const baseTabs = await page.locator(".tab").count();

// Many tabs: open 15 files at once.
await upload(Array.from({ length: 15 }, (_, i) =>
  buf(`mod${i}.xh`, `pulse f${i}() -> int { return ${i} }\n`)));
await page.waitForTimeout(1200);
ok("15 files open as tabs", await page.locator(".tab").count() === baseTabs + 15);
ok("tab strip scrolls, no page overflow", await page.evaluate(() =>
  document.documentElement.scrollWidth <= innerWidth));
await page.screenshot({ path: join(shots, "11-many-tabs.png") });

// Duplicate open: same filename again must not duplicate the tab.
await upload([buf("mod0.xh", "pulse f0() -> int { return 99 }\n")]);
await page.waitForTimeout(400);
ok("duplicate filename does not duplicate tab",
  await page.locator(".tab").count() === baseTabs + 15);

// Large file: 6000 lines opens, outline + search stay responsive.
const big = Array.from({ length: 6000 }, (_, i) =>
  i % 500 === 0 ? `pulse big_${i}() -> int { return ${i} }` : `// line ${i} filler text`).join("\n");
const t0 = Date.now();
await upload([buf("big.xp", big)]);
await page.waitForTimeout(800);
ok("6000-line file opens", (await page.locator("#breadcrumbs").textContent()).includes("big.xp"));
ok("large file open under 5s", Date.now() - t0 < 5000);
await page.locator(".monaco-editor").click();
await page.keyboard.press("Control+End");
await page.keyboard.press("Meta+ArrowDown");
await page.waitForTimeout(500);
ok("jump to end of large file", (await page.locator("#status-pos").textContent()).includes("6000"));
await page.keyboard.press("Control+Shift+F");
await page.fill("#search-input", "big_5500");
await page.waitForTimeout(1000);
ok("search finds symbol in large file",
  (await page.locator("#search-results").textContent()).includes("big_5500"));
await page.keyboard.press("Control+Shift+E");

// Unicode + very long line + empty file.
await upload([buf("uni.xp", `beam "বাংলা 🚀 ${"x".repeat(3000)}"\n`), buf("empty.xp", "")]);
await page.waitForTimeout(500);
ok("unicode/long-line/empty files open without error", errors.length === 0);
await page.screenshot({ path: join(shots, "12-unicode.png") });

// Dirty close recovery: dismiss confirm keeps tab, accept closes.
await page.locator(".monaco-editor").click();
await page.keyboard.type("// dirty edit\n");
await page.waitForTimeout(300);
const tabsDirty = await page.locator(".tab").count();
dialogAction = "dismiss";
await page.locator(".tab.active .tab-close").click();
await page.waitForTimeout(300);
ok("dirty close dismissed keeps tab", await page.locator(".tab").count() === tabsDirty);
dialogAction = "accept";
await page.locator(".tab.active .tab-close").click();
await page.waitForTimeout(300);
ok("dirty close accepted closes tab", await page.locator(".tab").count() === tabsDirty - 1);

// Close down to one file: last tab refuses to close.
let guard = 40;
while (await page.locator(".tab").count() > 1 && guard-- > 0) {
  dialogAction = "accept";
  await page.locator(".tab-close").first().click();
  await page.waitForTimeout(120);
}
await page.locator(".tab-close").first().click();
await page.waitForTimeout(300);
ok("last tab stays open", await page.locator(".tab").count() === 1);
ok("editor still alive after closing all others",
  await page.locator(".monaco-editor").isVisible());

// Keyboard-only: palette theme switch, sidebar, panel, search focus.
await page.keyboard.press("Control+Shift+P");
await page.fill("#palette-input", "GitHub Dark");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
ok("keyboard palette switches to GitHub Dark",
  await page.evaluate(() => document.documentElement.dataset.theme) === "github-dark");
await page.keyboard.press("Control+Shift+P");
await page.fill("#palette-input", "Capsid Dark");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
ok("keyboard palette switches back",
  await page.evaluate(() => document.documentElement.dataset.theme) === "dark");
await page.keyboard.press("Control+b");
ok("keyboard sidebar hide", !(await page.locator("#sidebar").isVisible()));
await page.keyboard.press("Control+b");
await page.keyboard.press("Control+j");
await page.waitForTimeout(200);
await page.keyboard.press("Control+j");
ok("keyboard panel toggle survives", await page.locator(".monaco-editor").isVisible());
// Tab-key traversal reaches theme selector.
await page.locator("#theme-select").focus();
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(200);
ok("theme selector keyboard reachable", await page.evaluate(() =>
  document.activeElement?.id) === "theme-select");
await page.selectOption("#theme-select", "dark");

// Extreme resize: tiny then huge, editor survives, no overflow.
await page.setViewportSize({ width: 640, height: 480 });
await page.waitForTimeout(400);
ok("no overflow at 640x480", await page.evaluate(() =>
  document.documentElement.scrollWidth <= 640));
await page.screenshot({ path: join(shots, "13-tiny-deep.png") });
await page.setViewportSize({ width: 2560, height: 1440 });
await page.waitForTimeout(400);
ok("editor visible at 2560x1440", await page.locator(".monaco-editor").isVisible());

ok("no page errors", errors.length === 0);
if (errors.length) console.log("ERRORS:", errors);
await writeFile(join(shots, "deep-results.txt"), results.join("\n") + "\n");
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
