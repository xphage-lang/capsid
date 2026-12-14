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
~link "task"

pulse main() {
    atom e = echo_agg_spawn<Vec<str>>(|| -> Vec<str> {
        shadow v: Vec<str> = spawn Vec<str> {}
        v.push("hello from Capsid")
        return v
    })
    beam echo_agg_wait(e).get(0)
    echo_agg_free(e)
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
  { name: "app.xui", path: "src/app.xui", layer: "UI", content: `// UI layer: reserved seat until Fusion UI lands.
// Declarations here will describe the interface; execution
// stays in .xp0, logic in .xh.
` },
  { name: "xpm.toml", path: "xpm.toml", layer: "Config", content: `[package]
name = "hello-capsid"
version = "0.1.0"
edition = "2025"

[dependencies]
` },
];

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
          <option value="xil-native">native</option>
        </select>
      </label>
      <button id="build" class="btn" title="Build (Ctrl+Shift+B)">Build</button>
      <button id="run" class="btn btn-primary" title="Run (Ctrl+Enter)">▶ Run</button>
      <button id="inspector-toggle" class="btn" title="Toggle inspector" aria-pressed="true">Inspector</button>
    </div>
    <input id="file-input" type="file" multiple hidden
      accept=".xp,.xh,.xui,.xp0,.toml,.md,.txt" />
  </header>
  <div class="workbench">
    <nav class="activity" aria-label="Activity">
      <button class="act active" data-view="explorer" title="Explorer">▦</button>
      <button class="act" data-view="search" title="Search">⌕</button>
      <button class="act" data-view="run" title="Run and build">▶</button>
      <button class="act" data-view="xpm" title="XPM packages">⬡</button>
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
      </section>
      <section class="side-view" data-view="xpm" hidden>
        <div class="side-head">XPM packages</div>
        <div id="xpm-deps"></div>
        <p class="side-note">Dependencies come from xpm.toml. Spore search
          arrives with the build-environment stage.</p>
      </section>
    </aside>
    <div class="resize-x" id="resize-sidebar" role="separator"
      aria-orientation="vertical" title="Drag to resize sidebar"></div>
    <main class="editor-area">
      <div id="tabs" class="tabs" role="tablist"></div>
      <div id="breadcrumbs" class="breadcrumbs"></div>
      <div id="editor" class="editor"></div>
      <div class="resize-y" id="resize-panel" role="separator"
        aria-orientation="horizontal" title="Drag to resize panel"></div>
      <section class="panel" id="panel">
        <div class="panel-tabs">
          <button class="ptab active" data-panel="output">Output</button>
          <button class="ptab" data-panel="problems">Problems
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
        placeholder="Type a command" aria-label="Type a command" />
      <ul id="palette-list" class="palette-list"></ul>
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
      <span class="fname">${f.name}</span>
      <span class="chip chip-${f.layer.toLowerCase()}">${f.layer}</span></button></li>`).join("");
  tree.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => openFile((b as HTMLElement).dataset.path!)));
}
function renderTabs() {
  tabs.innerHTML = files.map((f) =>
    `<button role="tab" aria-selected="${f.path === active}"
      class="tab ${f.path === active ? "active" : ""}" data-path="${f.path}">
      ${dirty.has(f.path) ? '<span class="dirty-dot" aria-label="unsaved">●</span>' : ""}${f.name}</button>`).join("");
  tabs.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => openFile((b as HTMLElement).dataset.path!)));
  crumbs.textContent = active.replaceAll("/", "  ›  ");
}
function renderOutline() {
  const text = modelFor(files.find((f) => f.path === active)!).getValue();
  const items: { label: string; line: number }[] = [];
  text.split("\n").forEach((ln, i) => {
    const m = ln.match(/^\s*(?:pulse|forge|nexus|realm)\s+([A-Za-z_][\w:]*)/);
    if (m) items.push({ label: m[1], line: i + 1 });
  });
  $("outline").innerHTML = items.length
    ? items.map((it) => `<li><button class="outline-row" data-line="${it.line}">${it.label}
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
  editor.focus();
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
    document.querySelectorAll(".act").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    const view = (b as HTMLElement).dataset.view;
    document.querySelectorAll(".side-view").forEach((s) =>
      ((s as HTMLElement).hidden = (s as HTMLElement).dataset.view !== view));
    if (view === "search") $("search-input").focus();
    if (view === "xpm") renderXpm();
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
    ? `<ul class="tree">${deps.map((d) => `<li class="side-note">${d}</li>`).join("")}</ul>`
    : '<p class="side-note">No dependencies in xpm.toml.</p>';
}

// Project search across open files.
$("search-input").addEventListener("input", (e) => {
  const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
  const box = $("search-results");
  if (!q) { box.innerHTML = ""; return; }
  const hits: string[] = [];
  for (const f of files) {
    modelFor(f).getValue().split("\n").forEach((ln, i) => {
      if (ln.toLowerCase().includes(q) && hits.length < 50)
        hits.push(`<li><button class="search-row" data-path="${f.path}" data-line="${i + 1}">
          <span class="fname">${f.name}:${i + 1}</span>
          <span class="search-text">${ln.trim().replaceAll("<", "&lt;")}</span></button></li>`);
    });
  }
  box.innerHTML = hits.length ? hits.join("") : '<li class="side-note">No matches.</li>';
  box.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () =>
      jumpTo((b as HTMLElement).dataset.path!, Number((b as HTMLElement).dataset.line), 1)));
});

// Open / save.
$("open").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", async (e) => {
  const list = (e.target as HTMLInputElement).files ?? [];
  for (const file of Array.from(list)) {
    const content = await file.text();
    const path = files.some((f) => f.path === file.name) ? `opened/${file.name}` : file.name;
    const node = { name: file.name, path, layer: layerOf(file.name), content };
    files.push(node); modelFor(node); openFile(path);
    log(`Opened ${file.name}`);
  }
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

async function runBuild(buildOnly: boolean) {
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
function applyDiagnostics(path: string, list: Diag[]) {
  diags.set(path, list);
  const model = modelFor(files.find((f) => f.path === path)!);
  monaco.editor.setModelMarkers(model, "capsid", list.map((d) => ({
    severity: monaco.MarkerSeverity.Error, message: `${d.code}: ${d.message}`,
    startLineNumber: d.line, startColumn: d.col,
    endLineNumber: d.line, endColumn: d.col + 1 })));
  const total = [...diags.values()].reduce((n, l) => n + l.length, 0);
  $("problem-count").textContent = String(total);
  $("status-diag").textContent = `${total} error${total === 1 ? "" : "s"}`;
  $("problems").innerHTML = list.length
    ? list.map((d) => `<li><button class="problem-row" data-line="${d.line}" data-col="${d.col}">
        <span class="problem-code">${d.code}</span> ${d.message}
        <span class="count">${path}:${d.line}:${d.col}</span></button></li>`).join("")
    : '<li class="side-note">No problems in the active file.</li>';
  $("problems").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () =>
      jumpTo(path, Number((b as HTMLElement).dataset.line), Number((b as HTMLElement).dataset.col))));
  renderInspector();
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
if (!inTauri) {
  $("problems").innerHTML =
    '<li class="side-note">Diagnostics run in the desktop shell via the XPhage compiler.</li>';
}

// Panel tabs + toggle.
function showPanel(which: string) {
  $("panel").classList.remove("collapsed");
  document.querySelectorAll(".ptab[data-panel]").forEach((x) =>
    x.classList.toggle("active", (x as HTMLElement).dataset.panel === which));
  output.hidden = which !== "output";
  $("problems").hidden = which !== "problems";
}
document.querySelectorAll(".ptab[data-panel]").forEach((b) =>
  b.addEventListener("click", () => showPanel((b as HTMLElement).dataset.panel!)));
$("panel-toggle").addEventListener("click", () => $("panel").classList.toggle("collapsed"));
$("status-diag").addEventListener("click", () => showPanel("problems"));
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
dragResize($("resize-sidebar"), (dx) => {
  const w = Math.min(480, Math.max(180, 240 + dx));
  $("sidebar").style.width = `${w}px`;
});
dragResize($("resize-panel"), (_dx, dy) => {
  const h = Math.min(480, Math.max(90, 180 - dy));
  $("panel").style.height = `${h}px`;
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
  ...files.map((f) => ({ label: `Open ${f.path}`, run: () => openFile(f.path) })),
];
function openPalette() {
  $("palette").hidden = false;
  const input = $("palette-input") as HTMLInputElement;
  input.value = ""; renderPalette(""); input.focus();
}
function closePalette() { $("palette").hidden = true; editor.focus(); }
function renderPalette(q: string) {
  const list = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  $("palette-list").innerHTML = list.map((c, i) =>
    `<li><button class="palette-row ${i === 0 ? "active" : ""}" data-i="${commands.indexOf(c)}">${c.label}</button></li>`).join("");
  $("palette-list").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => { closePalette(); commands[Number((b as HTMLElement).dataset.i)].run(); }));
}
$("palette-open").addEventListener("click", openPalette);
$("palette-input").addEventListener("input", (e) =>
  renderPalette((e.target as HTMLInputElement).value));
$("palette-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") ($("palette-list").querySelector("button") as HTMLElement)?.click();
  if (e.key === "Escape") closePalette();
});
$("palette").addEventListener("click", (e) => { if (e.target === $("palette")) closePalette(); });

// Keyboard shortcuts.
window.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "p") { e.preventDefault(); openPalette(); }
  else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  else if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); $("file-input").click(); }
  else if (mod && e.key.toLowerCase() === "j") { e.preventDefault(); $("panel-toggle").click(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "b") { e.preventDefault(); runBuild(true); }
  else if (e.shiftKey && e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); format(); }
});
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runBuild(false));

if (inTauri) {
  invoke<string>("toolchain_version", {})
    .then((v) => { $("status-mode").textContent = v.split("\n")[0].replace(/\x1b\[[0-9;]*m/g, ""); })
    .catch(() => { $("status-mode").textContent = "XPhage not found"; });
  scheduleCheck();
}
log(inTauri
  ? "Capsid ready. Diagnostics, run/build and format use the installed XPhage toolchain."
  : "Capsid web preview — editor core. Desktop shell adds diagnostics, run/build and format.");
