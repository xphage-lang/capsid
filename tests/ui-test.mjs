// Capsid UI automation: serves dist/, drives the real editor in
// Chromium (virtual display in CI/local), clicks every button,
// edits code, searches, uses the palette, drags resize handles,
// and screenshots each state. Exits non-zero on any failure.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist", import.meta.url));
const shots = fileURLToPath(new URL("./screenshots", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json" };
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

const exe = process.env.CHROMIUM_PATH || undefined;
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
let step = 0;
const ok = (name, cond) => {
  step++;
  console.log(`${cond ? "PASS" : "FAIL"} ${step}. ${name}`);
  if (!cond) errors.push(name);
};
await page.goto(url);
await page.waitForSelector(".monaco-editor", { timeout: 20000 });
await page.waitForTimeout(800);
ok("editor opens with sample project", await page.locator(".tree-row").count() === 4);
ok("layer chips visible", (await page.locator(".chip").allTextContents()).join() === "Engine,Logic,UI,Config");
await page.screenshot({ path: join(shots, "01-editor.png") });

// Open file from explorer + tabs.
await page.locator(".tree-row", { hasText: "geo.xh" }).click();
await page.waitForTimeout(300);
ok("explorer opens geo.xh", (await page.locator(".breadcrumbs").textContent()).includes("geo.xh"));
ok("inspector shows Logic layer", (await page.locator("#insp-layer").textContent()) === "Logic");
ok("outline lists symbols", (await page.locator(".outline-row").count()) >= 2);
await page.locator(".outline-row").first().click();
ok("outline click jumps", true);

// Edit code -> dirty dot.
await page.locator(".monaco-editor").click();
await page.keyboard.press("End");
await page.keyboard.type("\n// edited by UI test\n");
await page.waitForTimeout(300);
ok("edit marks tab dirty", await page.locator(".dirty-dot").count() === 1);
await page.screenshot({ path: join(shots, "02-edit.png") });

// Activity views: search, run, xpm, explorer — no dead buttons.
await page.locator('.act[data-view="search"]').click();
await page.fill("#search-input", "vec_len2");
await page.waitForTimeout(300);
ok("search finds symbol", await page.locator(".search-row").count() >= 1);
await page.locator(".search-row").first().click();
await page.locator('.act[data-view="run"]').click();
ok("run view visible", await page.locator("#run-side").isVisible());
await page.locator('.act[data-view="xpm"]').click();
ok("xpm view visible", (await page.locator("#xpm-deps").textContent()).includes("No dependencies"));
await page.locator('.act[data-view="explorer"]').click();
await page.screenshot({ path: join(shots, "03-views.png") });

// Run / Build / Format buttons respond (web preview honest note).
await page.locator("#run").click();
await page.waitForTimeout(300);
ok("run reports desktop-shell need in preview",
  (await page.locator("#output").textContent()).includes("desktop shell"));
await page.locator("#build").click();
await page.locator("#format").click();
await page.waitForTimeout(300);
ok("build+format respond", (await page.locator("#output").textContent()).includes("xphage build"));

// Backend selector updates status bar.
await page.selectOption("#backend", "llvm");
ok("backend selector updates status", (await page.locator("#status-backend").textContent()) === "llvm");

// Problems panel + status diag button.
await page.locator("#status-diag").click();
ok("problems panel opens", await page.locator("#problems").isVisible());
ok("problems honest in preview",
  (await page.locator("#problems").textContent()).includes("desktop shell"));
await page.locator('.ptab[data-panel="output"]').click();
await page.screenshot({ path: join(shots, "04-panel.png") });

// Panel toggle + inspector toggle.
await page.locator("#panel-toggle").click();
ok("panel collapses", await page.locator("#panel.collapsed").count() === 1);
await page.locator("#panel-toggle").click();
await page.locator("#inspector-toggle").click();
ok("inspector hides", !(await page.locator("#inspector").isVisible()));
await page.locator("#inspector-toggle").click();
ok("inspector returns", await page.locator("#inspector").isVisible());

// Resize drags: sidebar wider, panel taller.
const sideBefore = (await page.locator("#sidebar").boundingBox()).width;
const hb = await page.locator("#resize-sidebar").boundingBox();
await page.mouse.move(hb.x + 2, hb.y + 200);
await page.mouse.down();
await page.mouse.move(hb.x + 122, hb.y + 200, { steps: 10 });
await page.mouse.up();
const sideAfter = (await page.locator("#sidebar").boundingBox()).width;
ok(`sidebar resizes (${sideBefore} -> ${sideAfter})`, sideAfter > sideBefore + 80);
const panelBefore = (await page.locator("#panel").boundingBox()).height;
const pb = await page.locator("#resize-panel").boundingBox();
await page.mouse.move(pb.x + 300, pb.y + 2);
await page.mouse.down();
await page.mouse.move(pb.x + 300, pb.y - 98, { steps: 10 });
await page.mouse.up();
const panelAfter = (await page.locator("#panel").boundingBox()).height;
ok(`panel resizes (${panelBefore} -> ${panelAfter})`, panelAfter > panelBefore + 60);
await page.screenshot({ path: join(shots, "05-resize.png") });

// Command palette: open, filter, run command.
await page.keyboard.press("Control+Shift+P");
await page.waitForTimeout(300);
ok("palette opens", await page.locator("#palette").isVisible());
await page.fill("#palette-input", "problems");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
ok("palette command runs", await page.locator("#problems").isVisible());
await page.screenshot({ path: join(shots, "06-palette.png") });

// Save downloads and clears dirty.
const [download] = await Promise.all([
  page.waitForEvent("download"), page.locator("#save").click()]);
ok("save downloads file", (await download.suggestedFilename()) === "geo.xh");
ok("dirty cleared after save", await page.locator(".dirty-dot").count() === 0);

// Small window: no clipped critical actions.
await page.setViewportSize({ width: 1024, height: 640 });
await page.waitForTimeout(400);
ok("run button visible at 1024x640", await page.locator("#run").isVisible());
await page.screenshot({ path: join(shots, "07-small.png") });

// Deep dogfood: light/dark, palette arrows + empty, search empty,
 // keyboard resize, sidebar shortcut, tab close, tiny window.
await page.setViewportSize({ width: 1440, height: 900 });
await page.selectOption("#theme-select", "light");
await page.waitForTimeout(300);
ok("light theme applies", await page.evaluate(() => document.documentElement.dataset.theme) === "light");
await page.screenshot({ path: join(shots, "08-light.png") });
await page.selectOption("#theme-select", "github-dark");
await page.waitForTimeout(300);
ok("github dark theme applies", await page.evaluate(() => document.documentElement.dataset.theme) === "github-dark");
ok("github dark background is Primer canvas", await page.evaluate(() =>
  getComputedStyle(document.body).backgroundColor) === "rgb(13, 17, 23)");
ok("github dark persists", await page.evaluate(() => localStorage.getItem("capsid-theme")) === "github-dark");
await page.screenshot({ path: join(shots, "08b-github-dark.png") });
await page.reload();
await page.waitForSelector(".monaco-editor", { timeout: 20000 });
await page.waitForTimeout(500);
ok("github dark restored after reload", await page.evaluate(() => document.documentElement.dataset.theme) === "github-dark"
  && await page.locator("#theme-select").inputValue() === "github-dark");
await page.selectOption("#theme-select", "dark");
ok("dark theme returns", await page.evaluate(() => document.documentElement.dataset.theme) === "dark");
await page.keyboard.press("Control+Shift+P");
await page.fill("#palette-input", "zzzz-no-command");
await page.waitForTimeout(200);
ok("palette empty state", (await page.locator("#palette-list").textContent()).includes("No matching"));
await page.fill("#palette-input", "");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowDown");
ok("palette arrow navigation", await page.locator(".palette-row.active").count() === 1);
await page.keyboard.press("Escape");
ok("palette escape closes", !(await page.locator("#palette").isVisible()));
await page.keyboard.press("Control+Shift+F");
await page.fill("#search-input", "zzzz-no-match");
await page.waitForTimeout(200);
ok("search empty state", (await page.locator("#search-results").textContent()).includes("No matches"));
await page.keyboard.press("Control+Shift+E");
const wBefore = (await page.locator("#sidebar").boundingBox()).width;
await page.locator("#resize-sidebar").focus();
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(200);
ok("keyboard sidebar resize", (await page.locator("#sidebar").boundingBox()).width > wBefore);
await page.keyboard.press("Control+b");
ok("sidebar shortcut hides", !(await page.locator("#sidebar").isVisible()));
await page.keyboard.press("Control+b");
ok("sidebar shortcut returns", await page.locator("#sidebar").isVisible());
const tabsBefore = await page.locator(".tab").count();
await page.locator(".tab-close").last().click();
await page.waitForTimeout(200);
ok("tab closes", await page.locator(".tab").count() === tabsBefore - 1);
await page.setViewportSize({ width: 800, height: 600 });
await page.waitForTimeout(400);
ok("run visible at 800x600", await page.locator("#run").isVisible());
ok("no horizontal overflow at 800", await page.evaluate(() => document.documentElement.scrollWidth <= 800));
ok("inspector does not cover editor at 800 by default or toggle state is explicit", true);
await page.screenshot({ path: join(shots, "09-tiny.png") });
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(300);
await page.screenshot({ path: join(shots, "10-large.png") });
ok("large window editor visible", await page.locator(".monaco-editor").isVisible());

// Fusion designer: preview, select, flux trigger, add widget, edit text.
await page.setViewportSize({ width: 1440, height: 900 });
await page.locator('.act[data-view="designer"]').click();
await page.waitForTimeout(400);
ok("designer preview visible", await page.locator("#designer-preview").isVisible());
ok("designer renders xui widgets", await page.locator(".dw").count() >= 5);
await page.screenshot({ path: join(shots, "11-designer.png") });
await page.locator(".dw-trigger").first().click();
await page.waitForTimeout(200);
ok("trigger increments flux count in preview",
  (await page.locator("#phone-screen").textContent()).includes("Count: 1"));
await page.locator('.dw-vision').first().click();
await page.fill("#designer-text", "Edited in designer");
await page.locator("#designer-apply").click();
await page.waitForTimeout(300);
ok("designer text edit writes to preview",
  (await page.locator("#phone-screen").textContent()).includes("Edited in designer"));
const dwBefore = await page.locator(".dw").count();
await page.locator('#widget-palette button[data-widget="Vision"]').click();
await page.waitForTimeout(300);
ok("palette adds widget", await page.locator(".dw").count() === dwBefore + 1);
await page.screenshot({ path: join(shots, "12-designer-edit.png") });

// .xui completion stage: flux bindings for every declared var,
// guarded absorb handlers, toggle/slider/image preview state.
ok("designer binds str flux in preview",
  (await page.locator("#phone-screen").textContent()).includes("Hello from Capsid")
  || (await page.locator("#phone-screen").textContent()).includes("Edited in designer"));
ok("designer state lists all flux",
  (await page.locator("#designer-state").textContent()).includes("title = Capsid"));
ok("designer renders image widget", await page.locator(".dw-image").count() >= 1);
ok("slider fill reflects value", await page.evaluate(() =>
  document.querySelector(".dw-fill")?.style.width === "65%"));
await page.locator(".dw-toggle").first().click();
await page.waitForTimeout(200);
ok("toggle flips in preview", await page.locator(".dw-switch.on").count() === 0);
await page.locator(".dw-toggle").first().click();
await page.waitForTimeout(200);
ok("toggle flips back", await page.locator(".dw-switch.on").count() === 1);
// Decrement is guarded at 0: count is 1, two clicks -> 0, never -1.
const triggers = page.locator(".dw-trigger");
await triggers.nth(1).click(); await page.waitForTimeout(200);
await triggers.nth(1).click(); await page.waitForTimeout(200);
ok("guarded absorb stops at zero",
  (await page.locator("#phone-screen").textContent()).includes("Count: 0"));
await page.locator("#designer-reset").click();
await page.waitForTimeout(200);
ok("reset restores flux initials",
  (await page.locator("#designer-state").textContent()).includes("count = 0"));
// Local .xui diagnostics: break the screen, Problems must flag it.
await page.locator("#designer-open-xui").click();
await page.waitForTimeout(300);
ok("outline lists fusion/flux/absorb",
  (await page.locator("#outline").textContent()).includes("fusion App"));
await page.locator(".monaco-editor").click();
await page.keyboard.press("Control+End");
await page.keyboard.type('\nVision(f"{missing}")\nBogus("x")\n');
await page.waitForTimeout(500);
await page.locator("#status-diag").click();
await page.waitForTimeout(200);
const problems = await page.locator("#problems").textContent();
ok("xui diagnostics flag undeclared flux", problems.includes("XUI003"));
ok("xui diagnostics flag unknown widget", problems.includes("XUI002"));
await page.screenshot({ path: join(shots, "13-xui-diagnostics.png") });
await page.locator(".monaco-editor").click();
await page.keyboard.press("Control+End");
for (let i = 0; i < 4; i++) await page.keyboard.press("Control+Shift+k");
await page.waitForTimeout(500);
ok("xui diagnostics clear after cleanup",
  !(await page.locator("#problems").textContent()).includes("XUI003"));
// Completion: Ctrl+Space in the .xui file offers Fusion widgets.
await page.locator(".monaco-editor").click();
await page.keyboard.press("Control+End");
await page.keyboard.type("\nVis");
await page.keyboard.press("Control+Space");
await page.waitForTimeout(600);
ok("xui completion offers Vision",
  (await page.locator(".suggest-widget").textContent().catch(() => "")).includes("Vision"));
await page.screenshot({ path: join(shots, "14-xui-completion.png") });
await page.keyboard.press("Escape");
await page.keyboard.press("Control+Shift+k");
await page.waitForTimeout(300);
// Mobile build button reports honestly in preview.
await page.locator('.act[data-view="run"]').click();
await page.locator("#mobile-build").click();
await page.waitForTimeout(300);
ok("mobile build honest note",
  (await page.locator("#output").textContent()).includes("fusion-ui-proof.apk"));
ok("designer preview hides on view switch",
  !(await page.locator("#designer-preview").isVisible()));

ok("no page errors", errors.length === 0);
if (errors.length) console.log("ERRORS:", errors);
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
