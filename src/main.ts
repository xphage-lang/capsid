// Capsid editor core (stage 1): Monaco + XPhage LSP + run/build.
//
// Architecture (user-final 2026-12-13): Tauri Rust glue shell +
// Monaco TypeScript UI; the brain is the XPhage ecosystem itself —
// compiler, `xphage lsp`, `xphage fmt`, XPM — reached through
// Tauri commands. In a plain browser (web preview) the editor
// still opens with a sample project; run/LSP actions report
// honestly that they need the desktop shell.
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import { registerXPhage } from "./xphage-lang";
import "./style.css";

self.MonacoEnvironment = {
  getWorker: () => new editorWorker(),
};

const inTauri = "__TAURI_INTERNALS__" in window;

type Layer = "Logic" | "UI" | "Engine" | "Beginner" | "Config" | "Doc";
interface FileNode {
  name: string;
  path: string;
  layer: Layer;
  content: string;
}

const SAMPLE: FileNode[] = [
  {
    name: "main.xp0", path: "src/main.xp0", layer: "Engine",
    content: `// Engine layer: execution lives here.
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
`,
  },
  {
    name: "geo.xh", path: "src/geo.xh", layer: "Logic",
    content: `// Logic layer: types and pure pulses.
forge Vec2 {
    x: int = 0
    y: int = 0
}

pulse vec_len2(v: Vec2) -> int {
    return v.x * v.x + v.y * v.y
}
`,
  },
  {
    name: "app.xui", path: "src/app.xui", layer: "UI",
    content: `// UI layer: reserved seat until Fusion UI lands.
// Declarations here will describe the interface; execution
// stays in .xp0, logic in .xh.
`,
  },
  {
    name: "xpm.toml", path: "xpm.toml", layer: "Config",
    content: `[package]
name = "hello-capsid"
version = "0.1.0"
edition = "2025"

[dependencies]
`,
  },
];

const app = document.getElementById("app")!;
app.innerHTML = `
  <header class="titlebar">
    <img class="logo" src="/capsid-logo.webp" alt="" />
    <span class="app-name">Capsid</span>
    <span class="project">hello-capsid</span>
    <div class="toolbar">
      <label class="backend-label">Backend
        <select id="backend" aria-label="Backend">
          <option value="transpiler">transpiler</option>
          <option value="xil">XIL</option>
          <option value="llvm">LLVM</option>
          <option value="xil-native">native</option>
        </select>
      </label>
      <button id="build" class="btn">Build</button>
      <button id="run" class="btn btn-primary" title="Run (Ctrl+Enter)">▶ Run</button>
    </div>
  </header>
  <div class="workbench">
    <nav class="activity" aria-label="Activity">
      <button class="act active" title="Explorer">▦</button>
      <button class="act" title="Search">⌕</button>
      <button class="act" title="Run and debug">▶</button>
      <button class="act" title="XPM packages">⬡</button>
    </nav>
    <aside class="sidebar">
      <div class="side-head">Explorer <span class="count">${SAMPLE.length}</span></div>
      <ul id="tree" class="tree"></ul>
      <div class="side-head">XPM packages</div>
      <p class="side-note" id="xpm-note">No dependencies in xpm.toml.
        Spore search arrives with the build-environment stage.</p>
    </aside>
    <main class="editor-area">
      <div id="tabs" class="tabs" role="tablist"></div>
      <div id="breadcrumbs" class="breadcrumbs"></div>
      <div id="editor" class="editor"></div>
      <section class="panel">
        <div class="panel-tabs">
          <button class="ptab active" data-panel="output">Output</button>
          <button class="ptab" data-panel="problems">Problems
            <span id="problem-count" class="count">0</span></button>
        </div>
        <pre id="output" class="output" aria-live="polite"></pre>
        <ul id="problems" class="problems" hidden></ul>
      </section>
    </main>
  </div>
  <footer class="statusbar">
    <span id="status-mode">${inTauri ? "Desktop shell" : "Web preview"}</span>
    <span id="status-diag">0 errors</span>
    <span class="spacer"></span>
    <span id="status-pos">Ln 1, Col 1</span>
    <span>UTF-8</span>
    <span>XPhage</span>
  </footer>`;

registerXPhage();

const models = new Map<string, monaco.editor.ITextModel>();
for (const f of SAMPLE) {
  models.set(
    f.path,
    monaco.editor.createModel(
      f.content,
      f.name.endsWith(".toml") ? "ini" : "xphage",
      monaco.Uri.parse(`file:///hello-capsid/${f.path}`),
    ),
  );
}

const editor = monaco.editor.create(document.getElementById("editor")!, {
  model: models.get(SAMPLE[0].path),
  theme: "capsid-dark",
  fontFamily: "'JetBrains Mono', 'Cascadia Code', 'SF Mono', monospace",
  fontSize: 13.5,
  lineHeight: 21,
  minimap: { enabled: false },
  stickyScroll: { enabled: true },
  automaticLayout: true,
  tabSize: 4,
});

let active = SAMPLE[0].path;
const tree = document.getElementById("tree")!;
const tabs = document.getElementById("tabs")!;
const crumbs = document.getElementById("breadcrumbs")!;
const output = document.getElementById("output")!;

function renderTree() {
  tree.innerHTML = SAMPLE.map(
    (f) => `<li><button class="tree-row ${f.path === active ? "active" : ""}"
      data-path="${f.path}"><span class="fname">${f.name}</span>
      <span class="chip chip-${f.layer.toLowerCase()}">${f.layer}</span>
      </button></li>`,
  ).join("");
  tree.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => openFile((b as HTMLElement).dataset.path!)),
  );
}
function renderTabs() {
  tabs.innerHTML = SAMPLE.map(
    (f) => `<button role="tab" aria-selected="${f.path === active}"
      class="tab ${f.path === active ? "active" : ""}" data-path="${f.path}">
      ${f.name}</button>`,
  ).join("");
  tabs.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => openFile((b as HTMLElement).dataset.path!)),
  );
  crumbs.textContent = active.replaceAll("/", "  ›  ");
}
function openFile(path: string) {
  active = path;
  editor.setModel(models.get(path)!);
  renderTree();
  renderTabs();
  editor.focus();
}
renderTree();
renderTabs();

editor.onDidChangeCursorPosition((e) => {
  document.getElementById("status-pos")!.textContent =
    `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
});

function log(line: string) {
  output.textContent += line + "\n";
  output.scrollTop = output.scrollHeight;
}

async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

async function runBuild(buildOnly: boolean) {
  const backend = (document.getElementById("backend") as HTMLSelectElement).value;
  const model = models.get(active)!;
  log(`$ xphage ${buildOnly ? "build" : "run"} --backend=${backend} ${active}`);
  if (!inTauri) {
    log("Web preview: running needs the Capsid desktop shell " +
        "(Tauri) with the XPhage toolchain installed. " +
        "The editor, tabs and tri-modular explorer above are live.");
    return;
  }
  try {
    const result = await invoke<{ stdout: string; stderr: string; code: number }>(
      "run_xphage",
      { source: model.getValue(), filename: active.split("/").pop(), backend, buildOnly },
    );
    if (result.stdout) log(result.stdout.trimEnd());
    if (result.stderr) log(result.stderr.trimEnd());
    log(`exit code ${result.code} (backend: ${backend})`);
  } catch (err) {
    log(`error: ${String(err)}`);
  }
}
document.getElementById("run")!.addEventListener("click", () => runBuild(false));
document.getElementById("build")!.addEventListener("click", () => runBuild(true));
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runBuild(false));

// Problems panel tabs.
document.querySelectorAll(".ptab").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".ptab").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    const which = (b as HTMLElement).dataset.panel;
    output.hidden = which !== "output";
    document.getElementById("problems")!.hidden = which !== "problems";
  }),
);

log(inTauri
  ? "Capsid ready. LSP: xphage lsp (diagnostics, completion, hover, definition)."
  : "Capsid web preview — editor core stage. Desktop shell adds LSP + run/build.");
