// Capsid editor core: Monaco + XPhage toolchain + run/build.
//
// Architecture (user-final 2026-12-13): Tauri Rust glue shell +
// Monaco TypeScript UI; the brain is the XPhage ecosystem itself —
// compiler, `xphage lsp`, `xphage fmt`, XPM — reached through
// Tauri commands. In a plain browser (web preview) the editor
// still opens with a sample project; run/diagnostics/format
// report honestly that they need the desktop shell.
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import { registerXPhage } from "./xphage-lang";
import { bindText, initialFluxState, parseXui, runAbsorb, xuiDiagnostics,
  type FluxState, type XuiDoc } from "./xui";
import "./style.css";

self.MonacoEnvironment = { getWorker: () => new editorWorker() };
const inTauri = "__TAURI_INTERNALS__" in window;

type Layer = "Logic" | "UI" | "Engine" | "Beginner" | "Config" | "Doc";
interface FileNode { name: string; path: string; layer: Layer; content: string; }
interface Diag { line: number; col: number; code: string; message: string; }

function layerOf(name: string): Layer {
  if (name.endsWith(".xh")) return "Logic";
  if (name.endsWith(".xui")) return "UI";
  if (name.endsWith(".xp0")) return "Engine";
  if (name.endsWith(".xp")) return "Beginner";
  if (name.endsWith(".toml")) return "Config";
  return "Doc";
}

const files: FileNode[] = [
  { name: "main.xp0", path: "src/main.xp0", layer: "Engine", content: `// Engine layer: execution lives here.
pulse main() {
    shadow total = 0
    for i in 1..6 {
        total += i
    }
    beam f"hello from Capsid: {total}"
}
` },
  { name: "geo.xh", path: "src/geo.xh", layer: "Logic", content: `// Logic layer: types and pure pulses.
forge Vec2 {
    x: int = 0
    y: int = 0
}

pulse vec_len2(v: Vec2) -> int {
    return v.x * v.x + v.y * v.y
}
` },
  { name: "app.xui", path: "src/app.xui", layer: "UI", content: `// UI layer: declarative Fusion screen. The compiler lowers
// this natively; flux state re-renders bound views. Open the
// Designer view to preview and edit it visually.
~link "fusion-ui"

flux title: str = "Capsid"
flux count: int = 0

fusion App {
    Orbit {
        Vision(f"Hello from {title}")
        Vision(f"Count: {count}")
        OrbitH {
            Trigger("+") { emit "increment" }
            Trigger("-") { emit "decrement" }
        }
        Divider()
        Toggle("Wi-Fi", true)
        Slider(0, 100, 65)
        Input("Your name")
        Image(seed: 7)
    }
}

absorb "increment" { count = count + 1 }
absorb "decrement" {
    if count > 0 { count = count - 1 }
}
` },
  { name: "xpm.toml", path: "xpm.toml", layer: "Config", content: `[package]
name = "hello-capsid"
version = "0.1.0"
edition = "2025"

[dependencies]
` },
];

const esc = (t: string) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const app = document.getElementById("app")!;
app.innerHTML = `
  <header class="titlebar">
    <img class="logo" src="/capsid-logo.webp" alt="" />
    <span class="app-name">Capsid</span>
    <span class="project">hello-capsid</span>
    <button id="palette-open" class="palette-open" title="Command palette (Ctrl+Shift+P)">Search commands…</button>
    <div class="toolbar">
      <button id="open" class="btn" title="Open files (Ctrl+O)">Open</button>
      <button id="save" class="btn" title="Save (Ctrl+S)">Save</button>
      <button id="format" class="btn" title="Format with xphage fmt (Shift+Alt+F)">Format</button>
      <label class="backend-label">Backend
        <select id="backend" aria-label="Backend">
          <option value="transpiler">transpiler</option>
          <option value="xil">XIL</option>
          <option value="llvm">LLVM</option>
          <option value="lysogen">Lysogen</option>
        </select>
      </label>
      <button id="build" class="btn" title="Build (Ctrl+Shift+B)">Build</button>
      <button id="run" class="btn btn-primary" title="Run (Ctrl+Enter)">▶ Run</button>
      <label class="backend-label theme-label">Theme
        <select id="theme-select" aria-label="Theme">
          <option value="dark">Capsid Dark</option>
          <option value="light">Capsid Light</option>
          <option value="github-dark">GitHub Dark</option>
        </select>
      </label>
      <button id="inspector-toggle" class="btn" title="Toggle inspector" aria-pressed="true">Inspector</button>
    </div>
    <input id="file-input" type="file" multiple hidden
      accept=".xp,.xh,.xui,.xp0,.toml,.md,.txt" />
  </header>
  <div class="workbench">
    <nav class="activity" aria-label="Activity">
      <button class="act active" data-view="explorer" title="Explorer (Ctrl+Shift+E)" aria-pressed="true">▦</button>
      <button class="act" data-view="search" title="Search">⌕</button>
      <button class="act" data-view="run" title="Run and build" aria-pressed="false">▶</button>
      <button class="act" data-view="xpm" title="XPM packages" aria-pressed="false">⬡</button>
      <button class="act" data-view="designer" title="Fusion designer (.xui)" aria-pressed="false">◧</button>
    </nav>
    <aside class="sidebar" id="sidebar">
      <section class="side-view" data-view="explorer">
        <div class="side-head">Explorer <span class="count" id="file-count"></span></div>
        <ul id="tree" class="tree"></ul>
      </section>
      <section class="side-view" data-view="search" hidden>
        <div class="side-head">Search</div>
        <input id="search-input" class="search-input" type="search"
          placeholder="Search in project" aria-label="Search in project" />
        <p class="side-note" id="search-state">Type to search every open file.</p>
        <ul id="search-results" class="search-results"></ul>
      </section>
      <section class="side-view" data-view="run" hidden>
        <div class="side-head">Run and build</div>
        <p class="side-note">Backend is chosen in the toolbar. Output and
          the exit code land in the panel below.</p>
        <button class="btn side-btn" id="run-side">▶ Run active file</button>
        <button class="btn side-btn" id="build-side">Build active file</button>
        <p class="side-note">Debugger arrives with the build-environment
          stage; nothing here pretends otherwise.</p>
        <div class="side-head">Mobile (Android)</div>
        <p class="side-note">A Fusion app builds to a debug-signed APK
          with the fusion-ui Android shell (NativeActivity + GLES3,
          no Gradle):</p>
        <pre class="cmd-block">cd fusion-ui/android
./build-apk.sh
# -> fusion-ui-proof.apk (arm64-v8a + x86_64)</pre>
        <button class="btn side-btn" id="mobile-build">Build APK (Android)</button>
        <p class="side-note">Needs the Android SDK/NDK toolchain and a
          fusion-ui checkout; Capsid reports exactly what is missing
          instead of pretending. Phone install is the honest final
          proof step.</p>
      </section>
      <section class="side-view" data-view="xpm" hidden>
        <div class="side-head">XPM packages</div>
        <div id="xpm-deps"></div>
        <p class="side-note">Dependencies come from xpm.toml. Spore search
          arrives with the build-environment stage.</p>
      </section>
      <section class="side-view" data-view="designer" hidden>
        <div class="side-head">Fusion designer</div>
        <p class="side-note">Visual preview of the declarative
          <code>.xui</code> screen. Click a widget to select it;
          edits write back to the source.</p>
        <div class="side-head">Add widget</div>
        <div class="palette-grid" id="widget-palette">
          <button class="btn" data-widget="Vision">Vision</button>
          <button class="btn" data-widget="Trigger">Trigger</button>
          <button class="btn" data-widget="Input">Input</button>
          <button class="btn" data-widget="Toggle">Toggle</button>
          <button class="btn" data-widget="Slider">Slider</button>
          <button class="btn" data-widget="Divider">Divider</button>
          <button class="btn" data-widget="Image">Image</button>
          <button class="btn" data-widget="Spacer">Spacer</button>
        </div>
        <div class="side-head">Selected widget</div>
        <p class="side-note" id="designer-selected">Nothing selected.</p>
        <input id="designer-text" class="search-input" type="text"
          placeholder="Widget text" aria-label="Widget text" />
        <button class="btn side-btn" id="designer-apply">Apply text to source</button>
        <button class="btn side-btn" id="designer-open-xui">Open app.xui</button>
        <button class="btn side-btn" id="designer-reset">Reset preview state</button>
      </section>
    </aside>
    <div class="resize-x" id="resize-sidebar" role="separator" tabindex="0" aria-valuemin="180" aria-valuemax="480" aria-valuenow="240"
      aria-orientation="vertical" title="Drag or use arrow keys to resize sidebar"></div>
    <main class="editor-area">
      <div id="tabs" class="tabs" role="tablist"></div>
      <div id="breadcrumbs" class="breadcrumbs"></div>
      <div class="editor-split">
        <div id="editor" class="editor"></div>
        <section id="designer-preview" class="designer-preview" hidden
          aria-label="Fusion designer preview">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div id="phone-screen" class="phone-screen"></div>
          </div>
          <p class="side-note" id="designer-state"></p>
        </section>
      </div>
      <div class="resize-y" id="resize-panel" role="separator" tabindex="0" aria-valuemin="90" aria-valuemax="480" aria-valuenow="180"
        aria-orientation="horizontal" title="Drag or use arrow keys to resize panel"></div>
      <section class="panel" id="panel">
        <div class="panel-tabs">
          <button class="ptab active" data-panel="output" aria-selected="true">Output</button>
          <button class="ptab" data-panel="problems" aria-selected="false">Problems
            <span id="problem-count" class="count">0</span></button>
          <button class="ptab panel-close" id="panel-toggle" title="Toggle panel (Ctrl+J)">⌄</button>
        </div>
        <pre id="output" class="output" aria-live="polite"></pre>
        <ul id="problems" class="problems" hidden></ul>
      </section>
    </main>
    <aside class="inspector" id="inspector">
      <div class="side-head">Inspector</div>
      <dl class="insp-rows">
        <dt>File</dt><dd id="insp-file">—</dd>
        <dt>Layer</dt><dd id="insp-layer">—</dd>
        <dt>Problems</dt><dd id="insp-problems">0</dd>
      </dl>
      <div class="side-head">Outline</div>
      <ul id="outline" class="outline"></ul>
    </aside>
  </div>
  <footer class="statusbar">
    <span id="status-mode">${inTauri ? "Desktop shell" : "Web preview"}</span>
    <button id="status-diag" class="status-btn" title="Show problems">0 errors</button>
    <span id="status-backend">transpiler</span>
    <span class="spacer"></span>
    <span id="status-pos">Ln 1, Col 1</span>
    <span>UTF-8</span>
    <span>XPhage</span>
  </footer>
  <div id="palette" class="palette" hidden>
    <div class="palette-box" role="dialog" aria-label="Command palette">
      <input id="palette-input" class="palette-input" type="text"
        placeholder="Type a command" aria-label="Type a command" role="combobox" aria-expanded="true" aria-controls="palette-list" />
      <ul id="palette-list" class="palette-list" role="listbox"></ul>
    </div>
  </div>`;

registerXPhage();
const models = new Map<string, monaco.editor.ITextModel>();
const dirty = new Set<string>();
const diags = new Map<string, Diag[]>();
function modelFor(f: FileNode) {
  if (!models.has(f.path)) {
    const m = monaco.editor.createModel(f.content,
      f.name.endsWith(".toml") ? "ini" : "xphage",
      monaco.Uri.parse(`file:///hello-capsid/${f.path}`));
    m.onDidChangeContent(() => {
      dirty.add(f.path); renderTabs(); renderOutline(); scheduleCheck();
      refreshDiagnostics(f.path);
      if (f.name.endsWith(".xui") && !$("designer-preview").hidden) renderDesigner();
    });
    models.set(f.path, m);
  }
  return models.get(f.path)!;
}
files.forEach(modelFor);

const editor = monaco.editor.create(document.getElementById("editor")!, {
  model: modelFor(files[0]), theme: "capsid-dark",
  fontFamily: "'JetBrains Mono', 'Cascadia Code', 'SF Mono', monospace",
  fontSize: 13.5, lineHeight: 21, minimap: { enabled: false },
  stickyScroll: { enabled: true }, automaticLayout: true, tabSize: 4,
});

let active = files[0].path;
const $ = (id: string) => document.getElementById(id)!;
const tree = $("tree"), tabs = $("tabs"), crumbs = $("breadcrumbs"), output = $("output");

function log(line: string) {
  output.textContent += line + "\n";
  output.scrollTop = output.scrollHeight;
}
function renderTree() {
  $("file-count").textContent = String(files.length);
  tree.innerHTML = files.map((f) =>
    `<li><button class="tree-row ${f.path === active ? "active" : ""}" data-path="${f.path}">
      <span class="fname">${esc(f.name)}</span>
      <span class="chip chip-${f.layer.toLowerCase()}">${f.layer}</span></button></li>`).join("");
  tree.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => openFile((b as HTMLElement).dataset.path!)));
}
function renderTabs() {
  tabs.innerHTML = files.map((f) =>
    `<button role="tab" aria-selected="${f.path === active}"
      class="tab ${f.path === active ? "active" : ""}" data-path="${f.path}">
      ${dirty.has(f.path) ? '<span class="dirty-dot" aria-label="unsaved">●</span>' : ""}${esc(f.name)}<span class="tab-close" data-close="${esc(f.path)}" title="Close tab" aria-label="Close ${esc(f.name)}">×</span></button>`).join("");
  tabs.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", (e) => {
      const close = (e.target as HTMLElement).closest("[data-close]") as HTMLElement | null;
      if (close) { e.stopPropagation(); closeFile(close.dataset.close!); return; }
      openFile((b as HTMLElement).dataset.path!);
    }));
  crumbs.textContent = active.replaceAll("/", "  ›  ");
}
function renderOutline() {
  const text = modelFor(files.find((f) => f.path === active)!).getValue();
  const items: { label: string; line: number }[] = [];
  text.split("\n").forEach((ln, i) => {
    const m = ln.match(/^\s*(?:pulse|forge|nexus|realm)\s+([A-Za-z_][\w:]*)/);
    if (m) items.push({ label: m[1], line: i + 1 });
    const x = ln.match(/^\s*(fusion|flux|absorb)\s+("?[A-Za-z_][\w"]*)/);
    if (x) items.push({ label: `${x[1]} ${x[2]}`, line: i + 1 });
  });
  $("outline").innerHTML = items.length
    ? items.map((it) => `<li><button class="outline-row" data-line="${it.line}">${esc(it.label)}
        <span class="count">:${it.line}</span></button></li>`).join("")
    : '<li class="side-note">No symbols in this file.</li>';
  $("outline").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => jumpTo(active, Number((b as HTMLElement).dataset.line), 1)));
}
function renderInspector() {
  const f = files.find((x) => x.path === active)!;
  $("insp-file").textContent = f.path;
  $("insp-layer").textContent = f.layer;
  $("insp-problems").textContent = String((diags.get(active) ?? []).length);
  renderOutline();
}
function openFile(path: string) {
  active = path;
  editor.setModel(modelFor(files.find((f) => f.path === path)!));
  renderTree(); renderTabs(); renderInspector();
  refreshDiagnostics(path);
  editor.focus();
}
function closeFile(path: string) {
  if (files.length <= 1) { log("Keep at least one file open."); return; }
  if (dirty.has(path) && !window.confirm(`${path} has unsaved changes. Close anyway?`)) return;
  const i = files.findIndex((f) => f.path === path);
  files.splice(i, 1); dirty.delete(path); diags.delete(path);
  models.get(path)?.dispose(); models.delete(path);
  if (active === path) active = files[Math.max(0, i - 1)].path;
  openFile(active);
}
function jumpTo(path: string, line: number, col: number) {
  if (path !== active) openFile(path);
  editor.setPosition({ lineNumber: line, column: col });
  editor.revealLineInCenter(line);
  editor.focus();
}
renderTree(); renderTabs(); renderInspector();

editor.onDidChangeCursorPosition((e) => {
  $("status-pos").textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
});

// Activity bar: every button switches a real sidebar view.
document.querySelectorAll(".act").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".act").forEach((x) => {
      x.classList.remove("active"); x.setAttribute("aria-pressed", "false");
    });
    b.classList.add("active"); b.setAttribute("aria-pressed", "true");
    const view = (b as HTMLElement).dataset.view;
    document.querySelectorAll(".side-view").forEach((s) =>
      ((s as HTMLElement).hidden = (s as HTMLElement).dataset.view !== view));
    if (view === "search") $("search-input").focus();
    if (view === "xpm") renderXpm();
    showDesigner(view === "designer");
  }));

function renderXpm() {
  const toml = files.find((f) => f.name === "xpm.toml");
  const deps: string[] = [];
  if (toml) {
    let inDeps = false;
    for (const ln of modelFor(toml).getValue().split("\n")) {
      if (/^\[dependencies\]/.test(ln)) inDeps = true;
      else if (/^\[/.test(ln)) inDeps = false;
      else if (inDeps && /=/.test(ln)) deps.push(ln.trim());
    }
  }
  $("xpm-deps").innerHTML = deps.length
    ? `<ul class="tree">${deps.map((d) => `<li class="side-note">${esc(d)}</li>`).join("")}</ul>`
    : '<p class="side-note">No dependencies in xpm.toml.</p>';
}

// Project search across open files.
$("search-input").addEventListener("input", (e) => {
  const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
  const box = $("search-results");
  if (!q) { box.innerHTML = ""; $("search-state").textContent = "Type to search every open file."; return; }
  const hits: string[] = [];
  for (const f of files) {
    modelFor(f).getValue().split("\n").forEach((ln, i) => {
      if (ln.toLowerCase().includes(q) && hits.length < 50)
        hits.push(`<li><button class="search-row" data-path="${f.path}" data-line="${i + 1}">
          <span class="fname">${esc(f.name)}:${i + 1}</span>
          <span class="search-text">${esc(ln.trim())}</span></button></li>`);
    });
  }
  $("search-state").textContent = hits.length ? `${hits.length} result${hits.length === 1 ? "" : "s"}` : "";
  box.innerHTML = hits.length ? hits.join("") : '<li class="side-note">No matches. Try a shorter search.</li>';
  box.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () =>
      jumpTo((b as HTMLElement).dataset.path!, Number((b as HTMLElement).dataset.line), 1)));
});

// Open / save.
$("open").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", async (e) => {
  const list = (e.target as HTMLInputElement).files ?? [];
  for (const file of Array.from(list)) {
    const existing = files.find((f) => f.name === file.name);
    if (existing) { openFile(existing.path); log(`${file.name} is already open`); continue; }
    const content = await file.text();
    const node = { name: file.name, path: file.name, layer: layerOf(file.name), content };
    files.push(node); modelFor(node); openFile(node.path);
    log(`Opened ${file.name}`);
  }
  (e.target as HTMLInputElement).value = "";
  renderTree(); renderTabs();
});
function save() {
  const f = files.find((x) => x.path === active)!;
  const blob = new Blob([modelFor(f).getValue()], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = f.name; a.click();
  URL.revokeObjectURL(a.href);
  dirty.delete(active); renderTabs();
  log(`Saved ${f.name}`);
}
$("save").addEventListener("click", save);

// Tauri bridge.
async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}
interface RunResult { stdout: string; stderr: string; code: number; }

let busy = false;
async function runBuild(buildOnly: boolean) {
  if (busy) return;
  busy = true;
  document.querySelectorAll("#run,#build,#run-side,#build-side").forEach((b) => ((b as HTMLButtonElement).disabled = true));
  try { await runBuildInner(buildOnly); } finally {
    busy = false;
    document.querySelectorAll("#run,#build,#run-side,#build-side").forEach((b) => ((b as HTMLButtonElement).disabled = false));
  }
}
async function runBuildInner(buildOnly: boolean) {
  const backend = ($("backend") as HTMLSelectElement).value;
  log(`$ xphage ${buildOnly ? "build" : "run"} --backend=${backend} ${active}`);
  showPanel("output");
  if (!inTauri) {
    log("Web preview: running needs the Capsid desktop shell (Tauri) " +
        "with the XPhage toolchain installed.");
    return;
  }
  try {
    const r = await invoke<RunResult>("run_xphage", {
      source: modelFor(files.find((f) => f.path === active)!).getValue(),
      filename: active.split("/").pop(), backend, buildOnly });
    if (r.stdout) log(r.stdout.trimEnd());
    if (r.stderr) log(r.stderr.trimEnd());
    log(`exit code ${r.code} (backend: ${backend})`);
    applyDiagnostics(active, parseDiagnostics(r.stderr));
  } catch (err) { log(`error: ${String(err)}`); }
}
$("run").addEventListener("click", () => runBuild(false));
$("build").addEventListener("click", () => runBuild(true));
$("run-side").addEventListener("click", () => runBuild(false));
$("build-side").addEventListener("click", () => runBuild(true));
($("backend") as HTMLSelectElement).addEventListener("change", (e) => {
  $("status-backend").textContent = (e.target as HTMLSelectElement).value;
});

async function format() {
  if (!inTauri) { log("Web preview: formatting needs the desktop shell (xphage fmt)."); showPanel("output"); return; }
  try {
    const r = await invoke<RunResult>("fmt_xphage", {
      source: modelFor(files.find((f) => f.path === active)!).getValue(),
      filename: active.split("/").pop() });
    if (r.code === 0 && r.stdout) {
      modelFor(files.find((f) => f.path === active)!).setValue(r.stdout);
      log("Formatted with xphage fmt.");
    } else log(`format failed: ${r.stderr.trim() || r.code}`);
  } catch (err) { log(`error: ${String(err)}`); }
}
$("format").addEventListener("click", format);

// Diagnostics: compiler check in the shell, honest note in preview.
export function parseDiagnostics(stderr: string): Diag[] {
  const clean = stderr.replace(/\x1b\[[0-9;]*m/g, "");
  const out: Diag[] = [];
  const re = /error\[(XP\d+)\]:\s*(.+)\n\s*-->\s*\S+:(\d+):(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) out.push({ code: m[1], message: m[2].trim(), line: +m[3], col: +m[4] });
  return out;
}
// Compiler diagnostics (desktop shell) merge with local .xui
// checks (both shells): unknown widget, undeclared flux binding,
// emit with no absorb handler in any open file, missing screen.
const compilerDiags = new Map<string, Diag[]>();
function localDiags(path: string): Diag[] {
  const f = files.find((x) => x.path === path);
  if (!f || !f.name.endsWith(".xui")) return [];
  const siblingAbsorbs: string[] = [], siblingFlux: string[] = [];
  for (const other of files) {
    if (other.path === path) continue;
    const d = parseXui(modelFor(other).getValue());
    siblingAbsorbs.push(...d.absorbs.map((a) => a.event));
    siblingFlux.push(...d.flux.map((x) => x.name));
  }
  return xuiDiagnostics(modelFor(f).getValue(), siblingAbsorbs, siblingFlux);
}
function refreshDiagnostics(path: string) {
  for (const f of files)
    diags.set(f.path, [...(compilerDiags.get(f.path) ?? []), ...localDiags(f.path)]);
  const f = files.find((x) => x.path === path);
  if (f) {
    monaco.editor.setModelMarkers(modelFor(f), "capsid",
      (diags.get(path) ?? []).map((d) => ({
        severity: d.code.startsWith("XUI")
          ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
        message: `${d.code}: ${d.message}`,
        startLineNumber: d.line, startColumn: d.col,
        endLineNumber: d.line, endColumn: d.col + 1 })));
  }
  const total = [...diags.values()].reduce((n, l) => n + l.length, 0);
  $("problem-count").textContent = String(total);
  $("status-diag").textContent = `${total} error${total === 1 ? "" : "s"}`;
  const list = diags.get(active) ?? [];
  $("problems").innerHTML = list.length
    ? list.map((d) => `<li><button class="problem-row" data-line="${d.line}" data-col="${d.col}">
        <span class="problem-code">${esc(d.code)}</span> ${esc(d.message)}
        <span class="count">${esc(active)}:${d.line}:${d.col}</span></button></li>`).join("")
    : `<li class="side-note">No problems in the active file.${inTauri ? "" :
        " Local .xui checks run here; compiler diagnostics run in the desktop shell."}</li>`;
  $("problems").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () =>
      jumpTo(active, Number((b as HTMLElement).dataset.line), Number((b as HTMLElement).dataset.col))));
  renderInspector();
}
function applyDiagnostics(path: string, list: Diag[]) {
  compilerDiags.set(path, list);
  refreshDiagnostics(path);
}
let checkTimer: number | undefined;
function scheduleCheck() {
  if (!inTauri) return;
  window.clearTimeout(checkTimer);
  checkTimer = window.setTimeout(async () => {
    const path = active;
    try {
      const r = await invoke<RunResult>("check_xphage", {
        source: modelFor(files.find((f) => f.path === path)!).getValue(),
        filename: path.split("/").pop() });
      applyDiagnostics(path, parseDiagnostics(r.stderr));
    } catch { /* toolchain missing: run/build already reports it */ }
  }, 600);
}
refreshDiagnostics(active);

// Panel tabs + toggle.
function showPanel(which: string) {
  $("panel").classList.remove("collapsed");
  document.querySelectorAll(".ptab[data-panel]").forEach((x) => {
    const on = (x as HTMLElement).dataset.panel === which;
    x.classList.toggle("active", on); x.setAttribute("aria-selected", String(on));
  });
  output.hidden = which !== "output";
  $("problems").hidden = which !== "problems";
}
document.querySelectorAll(".ptab[data-panel]").forEach((b) =>
  b.addEventListener("click", () => showPanel((b as HTMLElement).dataset.panel!)));
$("panel-toggle").addEventListener("click", () => $("panel").classList.toggle("collapsed"));
$("status-diag").addEventListener("click", () => showPanel("problems"));
if (window.innerWidth <= 1024) {
  $("inspector").hidden = true;
  $("inspector-toggle").setAttribute("aria-pressed", "false");
}
$("inspector-toggle").addEventListener("click", (e) => {
  const insp = $("inspector");
  insp.hidden = !insp.hidden;
  (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(!insp.hidden));
});

// Resizable sidebar and panel (drag handles, DESIGN.md ranges).
function dragResize(handle: HTMLElement, apply: (dx: number, dy: number) => void) {
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => apply(ev.clientX - sx, ev.clientY - sy);
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
}
let sideW = 240, panelH = 180;
function setSide(w: number) {
  sideW = Math.min(480, Math.max(180, w));
  $("sidebar").style.width = `${sideW}px`;
  $("resize-sidebar").setAttribute("aria-valuenow", String(Math.round(sideW)));
}
function setPanel(h: number) {
  panelH = Math.min(480, Math.max(90, h));
  $("panel").style.height = `${panelH}px`;
  $("resize-panel").setAttribute("aria-valuenow", String(Math.round(panelH)));
}
dragResize($("resize-sidebar"), (dx) => setSide(sideWStart + dx));
dragResize($("resize-panel"), (_dx, dy) => setPanel(panelHStart - dy));
let sideWStart = 240, panelHStart = 180;
$("resize-sidebar").addEventListener("pointerdown", () => { sideWStart = sideW; });
$("resize-panel").addEventListener("pointerdown", () => { panelHStart = panelH; });
$("resize-sidebar").addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") { e.preventDefault(); setSide(sideW - 16); }
  if (e.key === "ArrowRight") { e.preventDefault(); setSide(sideW + 16); }
});
$("resize-panel").addEventListener("keydown", (e) => {
  if (e.key === "ArrowUp") { e.preventDefault(); setPanel(panelH + 16); }
  if (e.key === "ArrowDown") { e.preventDefault(); setPanel(panelH - 16); }
});


// ── Fusion designer: visual .xui preview/edit ────────────────
// Parses the declarative widget lines of the active (or first)
// .xui file and renders a phone-frame preview. Selection and
// text edits write back to the source model; palette buttons
// insert widget lines into the fusion screen. This is a
// structural preview of the same vocabulary the compiler
// lowers natively (Vision/Trigger/Input/Toggle/Slider/...),
// not a second renderer claiming pixel parity with the GPU
// engine — the engine proof is the APK/web build.
let designerSel = -1;
let designerState: FluxState | null = null;
const toggleState = new Map<number, boolean>();
function xuiFile() {
  return files.find((f) => f.path === active && f.name.endsWith(".xui"))
      ?? files.find((f) => f.name.endsWith(".xui"));
}
/** Parsed .xui doc merged across open files: flux + absorb
 *  handlers may live in tri-modular siblings (.xp0), not only in
 *  the screen file itself. */
function mergedXuiDoc(f: FileNode): XuiDoc {
  const doc = parseXui(modelFor(f).getValue());
  for (const other of files) {
    if (other.path === f.path) continue;
    const d = parseXui(modelFor(other).getValue());
    doc.absorbs.push(...d.absorbs);
    for (const fl of d.flux)
      if (!doc.flux.some((x) => x.name === fl.name)) doc.flux.push(fl);
  }
  return doc;
}
function renderDesigner() {
  const f = xuiFile();
  const screen = $("phone-screen");
  if (!f) {
    screen.innerHTML = '<p class="side-note">No .xui file open.</p>';
    $("designer-state").textContent = "";
    return;
  }
  const doc = mergedXuiDoc(f);
  if (!designerState) designerState = initialFluxState(doc.flux);
  else for (const fl of doc.flux)
    if (!(fl.name in designerState)) designerState[fl.name] = fl.initial;
  const state = designerState;
  const widgets = doc.widgets;
  screen.innerHTML = widgets.map((w, i) => {
    const sel = i === designerSel ? " selected" : "";
    const label = esc(bindText(w.text, state));
    const indent = ` style="margin-left:${Math.max(0, w.depth - 2) * 12}px` +
      `${w.color ? `;color:${esc(w.color)}` : ""}` +
      `${w.fontScale ? `;font-size:${Math.round(15 * w.fontScale)}px` : ""}"`;
    switch (w.kind) {
      case "Vision": return `<button class="dw dw-vision${sel}" data-i="${i}"${indent}>${label}</button>`;
      case "Trigger": return `<button class="dw dw-trigger${sel}" data-i="${i}"${indent}>${label}</button>`;
      case "Input": return `<button class="dw dw-input${sel}" data-i="${i}"${indent}>${label}</button>`;
      case "Toggle": {
        const on = toggleState.get(i) ?? w.toggleOn ?? true;
        return `<button class="dw dw-toggle${sel}" data-i="${i}"${indent}><span>${label}</span><span class="dw-switch${on ? " on" : ""}"></span></button>`;
      }
      case "Slider": {
        const pct = w.slider && w.slider.max > w.slider.min
          ? Math.round(((w.slider.value - w.slider.min) / (w.slider.max - w.slider.min)) * 100) : 50;
        return `<button class="dw dw-slider${sel}" data-i="${i}"${indent} aria-label="Slider ${w.slider?.value ?? ""}"><span class="dw-track"><span class="dw-fill" style="width:${pct}%"></span></span></button>`;
      }
      case "Divider": return `<button class="dw dw-divider${sel}" data-i="${i}" aria-label="Divider"></button>`;
      case "Spacer": return `<button class="dw dw-spacer${sel}" data-i="${i}" aria-label="Spacer"></button>`;
      case "Image": return `<button class="dw dw-image${sel}" data-i="${i}"${indent}>${label}</button>`;
      default: return `<button class="dw dw-vision${sel}" data-i="${i}"${indent}>${w.kind}</button>`;
    }
  }).join("") || '<p class="side-note">No widgets yet — add one from the palette.</p>';
  const fluxSummary = doc.flux.map((fl) => `${fl.name} = ${String(state[fl.name])}`).join(" · ");
  $("designer-state").textContent =
    `${f.path} · ${doc.screens.map((x) => x.name).join(", ") || "no screen"} · ` +
    `${widgets.length} widgets${fluxSummary ? ` · flux ${fluxSummary}` : ""}`;
  screen.querySelectorAll(".dw").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number((b as HTMLElement).dataset.i);
      designerSel = i;
      const w = widgets[i];
      $("designer-selected").textContent =
        `${w.kind} · ${f.path}:${w.line}${w.emit ? ` · emit ${w.emit}` : ""}`;
      ($("designer-text") as HTMLInputElement).value = w.text;
      if (w.kind === "Trigger" && w.emit) {
        const handler = doc.absorbs.find((a) => a.event === w.emit);
        if (handler) designerState = runAbsorb(handler.body, state);
        else log(`Designer: emit '${w.emit}' has no absorb handler (see Problems).`);
      }
      if (w.kind === "Toggle")
        toggleState.set(i, !(toggleState.get(i) ?? w.toggleOn ?? true));
      renderDesigner();
    }));
}
function showDesigner(on: boolean) {
  $("designer-preview").hidden = !on;
  if (on) renderDesigner();
}
$("designer-reset").addEventListener("click", () => {
  designerState = null; toggleState.clear(); renderDesigner();
  log("Designer: preview state reset to flux initial values.");
});
$("designer-open-xui").addEventListener("click", () => {
  const f = xuiFile(); if (f) { openFile(f.path); renderDesigner(); }
});
$("designer-apply").addEventListener("click", () => {
  const f = xuiFile(); if (!f || designerSel < 0) return;
  const widgets = parseXui(modelFor(f).getValue()).widgets;
  const w = widgets[designerSel]; if (!w) return;
  const text = ($("designer-text") as HTMLInputElement).value.replaceAll('"', "'");
  const lines = modelFor(f).getValue().split("\n");
  lines[w.line - 1] = lines[w.line - 1].replace(/f?"[^"]*"/, `"${text}"`);
  modelFor(f).setValue(lines.join("\n"));
  log(`Designer: ${w.kind} text updated in ${f.path}:${w.line}`);
  renderDesigner();
});
$("widget-palette").querySelectorAll("button").forEach((b) =>
  b.addEventListener("click", () => {
    const f = xuiFile(); if (!f) { log("Designer: open a .xui file first."); return; }
    const kind = (b as HTMLElement).dataset.widget!;
    const snippet: Record<string, string> = {
      Vision: '        Vision("New text")',
      Trigger: '        Trigger("Tap") { emit "tapped" }',
      Input: '        Input("Type here")',
      Toggle: '        Toggle("Setting", false)',
      Slider: "        Slider(0, 100, 50)",
      Divider: "        Divider()",
      Image: "        Image(seed: 7)",
      Spacer: "        Spacer(12)",
    };
    const lines = modelFor(f).getValue().split("\n");
    // Insert inside the screen's outermost container: scan brace
    // depth from the `fusion` line; the line that drops depth
    // 2 -> 1 closes that container (absorb handlers after the
    // screen must never receive the widget).
    let insertAt = lines.length, depth = 0, inScreen = false;
    for (let i = 0; i < lines.length; i++) {
      if (!inScreen && /\bfusion\s+\w+\s*\{/.test(lines[i])) inScreen = true;
      if (!inScreen) continue;
      const before = depth;
      depth += (lines[i].match(/\{/g) ?? []).length
             - (lines[i].match(/\}/g) ?? []).length;
      if (before === 2 && depth === 1) { insertAt = i; break; }
      if (depth === 0) { insertAt = i; break; }
    }
    lines.splice(insertAt, 0, snippet[kind]);
    modelFor(f).setValue(lines.join("\n"));
    designerSel = parseXui(lines.join("\n")).widgets.length - 1;
    log(`Designer: added ${kind} to ${f.path}`);
    renderDesigner();
  }));
$("mobile-build").addEventListener("click", () => {
  showPanel("output");
  log("$ cd fusion-ui/android && ./build-apk.sh");
  log(inTauri
    ? "Mobile build needs a fusion-ui checkout + Android SDK/NDK " +
      "toolchain on this machine; Capsid does not bundle either. " +
      "Run the command above — it produces fusion-ui-proof.apk " +
      "(arm64-v8a + x86_64, debug-signed) for phone install."
    : "Web preview: APK building needs the desktop machine with " +
      "the Android SDK/NDK toolchain and a fusion-ui checkout. " +
      "The command above produces fusion-ui-proof.apk for phone install.");
});

// Command palette.
const commands: { label: string; run: () => void }[] = [
  { label: "Run active file", run: () => runBuild(false) },
  { label: "Build active file", run: () => runBuild(true) },
  { label: "Format document", run: format },
  { label: "Open files", run: () => $("file-input").click() },
  { label: "Save active file", run: save },
  { label: "Show problems", run: () => showPanel("problems") },
  { label: "Show output", run: () => showPanel("output") },
  { label: "Toggle inspector", run: () => $("inspector-toggle").click() },
  { label: "Toggle panel", run: () => $("panel-toggle").click() },
  { label: "Theme: Capsid Dark", run: () => setTheme("dark") },
  { label: "Theme: Capsid Light", run: () => setTheme("light") },
  { label: "Theme: GitHub Dark", run: () => setTheme("github-dark") },
  { label: "Toggle sidebar", run: () => toggleSidebar() },
  { label: "Open Fusion designer", run: () => document.querySelector<HTMLElement>('.act[data-view="designer"]')?.click() },
  { label: "Build APK (Android)", run: () => $("mobile-build").click() },
];
function allCommands() {
  return [...commands, ...files.map((f) => ({ label: `Open ${f.path}`, run: () => openFile(f.path) }))];
}
function toggleSidebar() {
  const sb = $("sidebar"); sb.hidden = !sb.hidden;
  $("resize-sidebar").style.display = sb.hidden ? "none" : "";
}
function openPalette() {
  $("palette").hidden = false;
  const input = $("palette-input") as HTMLInputElement;
  input.value = ""; paletteSel = 0; renderPalette(""); input.focus();
}
function closePalette() { $("palette").hidden = true; editor.focus(); }
let paletteSel = 0;
function renderPalette(q: string) {
  const all = allCommands();
  const list = all.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  paletteSel = Math.min(paletteSel, Math.max(0, list.length - 1));
  $("palette-list").innerHTML = list.length ? list.map((c, i) =>
    `<li role="option" aria-selected="${i === paletteSel}"><button class="palette-row ${i === paletteSel ? "active" : ""}" data-i="${all.indexOf(c)}">${esc(c.label)}</button></li>`).join("")
    : '<li class="side-note">No matching commands.</li>';
  $("palette-list").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => { closePalette(); all[Number((b as HTMLElement).dataset.i)].run(); }));
}
$("palette-open").addEventListener("click", openPalette);
$("palette-input").addEventListener("input", (e) =>
  renderPalette((e.target as HTMLInputElement).value));
$("palette-input").addEventListener("keydown", (e) => {
  const rows = $("palette-list").querySelectorAll("button");
  if (e.key === "ArrowDown") { e.preventDefault(); paletteSel = Math.min(rows.length - 1, paletteSel + 1); renderPalette(($("palette-input") as HTMLInputElement).value); }
  else if (e.key === "ArrowUp") { e.preventDefault(); paletteSel = Math.max(0, paletteSel - 1); renderPalette(($("palette-input") as HTMLInputElement).value); }
  else if (e.key === "Enter") (rows[paletteSel] as HTMLElement)?.click();
  else if (e.key === "Escape") closePalette();
});
$("palette").addEventListener("click", (e) => { if (e.target === $("palette")) closePalette(); });

// Keyboard shortcuts. Capture phase: Monaco stops propagation of
// some Ctrl keys (e.g. Ctrl+B on macOS) before bubble listeners run.
window.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "p") { e.preventDefault(); openPalette(); }
  else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  else if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); $("file-input").click(); }
  else if (mod && e.key.toLowerCase() === "j") { e.preventDefault(); $("panel-toggle").click(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "b") { e.preventDefault(); runBuild(true); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "e") { e.preventDefault(); document.querySelector<HTMLElement>('.act[data-view="explorer"]')?.click(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); document.querySelector<HTMLElement>('.act[data-view="search"]')?.click(); }
  else if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); toggleSidebar(); }
  else if (e.shiftKey && e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); format(); }
}, true);
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runBuild(false));

if (inTauri) {
  invoke<string>("toolchain_version", {})
    .then((v) => { $("status-mode").textContent = v.split("\n")[0].replace(/\x1b\[[0-9;]*m/g, ""); })
    .catch(() => { $("status-mode").textContent = "XPhage not found"; });
  scheduleCheck();
}
type ThemeName = "dark" | "light" | "github-dark";
const monacoThemes: Record<ThemeName, string> = {
  dark: "capsid-dark", light: "capsid-light", "github-dark": "github-dark",
};
function setTheme(name: ThemeName) {
  document.documentElement.dataset.theme = name;
  monaco.editor.setTheme(monacoThemes[name]);
  ($("theme-select") as HTMLSelectElement).value = name;
  try { localStorage.setItem("capsid-theme", name); } catch { /* private mode */ }
}
$("theme-select").addEventListener("change", (e) =>
  setTheme((e.target as HTMLSelectElement).value as ThemeName));
setTheme((() => {
  try {
    const saved = localStorage.getItem("capsid-theme");
    return saved === "light" || saved === "github-dark" ? saved : "dark";
  } catch { return "dark"; }
})());
// Monaco cancels internal async work (sticky scroll, hover) when
// models switch/dispose; that rejection is benign, not an app error.
window.addEventListener("unhandledrejection", (e) => {
  if (String(e.reason).includes("Canceled")) e.preventDefault();
});
window.addEventListener("beforeunload", (e) => {
  if (dirty.size) e.preventDefault();
});
log(inTauri
  ? "Capsid ready. Diagnostics, run/build and format use the installed XPhage toolchain."
  : "Capsid web preview — editor core. Desktop shell adds diagnostics, run/build and format.");
