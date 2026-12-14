// Declarative .xui support for Capsid: vocabulary, a structural
// parser, flux preview simulation and local diagnostics.
//
// The vocabulary mirrors what the XPhage compiler lowers natively
// (fusion screens: Orbit/OrbitH/Signal/Mesh/Scaffold containers
// plus BeamBar/NavOrbit/Stream/Veil/Rise/Fan; Vision/Trigger/
// Input/Toggle/Slider/Image/Spacer/Divider plus the XPhage-style
// Tick/Choice/PulseBar/Tag/Halo/Beacon/Probe/Glyph widgets;
// weave() chains, atom styles, forge components, probe/diverge
// conditionals, repeat, flux + emit/absorb).
// Unlowerable constructs are hard XP2100 errors in the compiler;
// Capsid's local checks below catch the common authoring mistakes
// (unknown widget, undeclared flux binding, emit with no absorb
// handler in any open file, missing screen, unbalanced braces)
// in both the web preview and the desktop shell, where they merge
// with real compiler diagnostics. They never replace the compiler.

export const XUI_CONTAINERS = ["Orbit", "OrbitH", "Signal", "Mesh", "Scaffold", "BeamBar", "NavOrbit", "Stream", "Veil", "Rise", "Fan"];
export const XUI_WIDGETS = [
  "Vision", "Trigger", "Input", "Toggle", "Slider", "Image", "Spacer", "Divider",
  "Tick", "Choice", "PulseBar", "Tag", "Halo", "Beacon", "Probe", "Glyph",
];
export const XUI_KEYWORDS = ["fusion", "flux", "emit", "absorb", "weave", "atom", "strand", "forge", "probe", "diverge", "repeat", "shadow", "beam"];

export interface FluxDecl { name: string; type: string; initial: string | number | boolean; line: number; }
export interface XuiWidget {
  kind: string; text: string; line: number; depth: number;
  emit?: string; absorb?: string; color?: string; fontScale?: number;
  toggleOn?: boolean; slider?: { min: number; max: number; value: number };
}
export interface XuiDiag { line: number; col: number; code: string; message: string; }
export interface XuiDoc {
  screens: { name: string; line: number }[];
  flux: FluxDecl[];
  widgets: XuiWidget[];
  containers: { kind: string; line: number }[];
  emits: { event: string; line: number }[];
  absorbs: { event: string; line: number; body: string }[];
}

const stripComments = (text: string) =>
  text.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

function literal(raw: string): string | number | boolean {
  const s = raw.trim();
  if (s === "true") return true;
  if (s === "false") return false;
  const str = s.match(/^f?"([^"]*)"$/);
  if (str) return str[1];
  const num = Number(s);
  return Number.isNaN(num) ? s : num;
}

export function parseXui(text: string): XuiDoc {
  const clean = stripComments(text);
  const doc: XuiDoc = { screens: [], flux: [], widgets: [], containers: [], emits: [], absorbs: [] };
  const lines = clean.split("\n");
  let depth = 0;
  lines.forEach((ln, i) => {
    const line = i + 1;
    const screen = ln.match(/\bfusion\s+([A-Za-z_]\w*)\s*\{/);
    if (screen) doc.screens.push({ name: screen[1], line });
    const flux = ln.match(/^\s*flux\s+([A-Za-z_]\w*)\s*:\s*([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/);
    if (flux) doc.flux.push({ name: flux[1], type: flux[2], initial: literal(flux[3]), line });
    for (const c of XUI_CONTAINERS) {
      if (new RegExp(`\\b${c}\\b`).test(ln)) doc.containers.push({ kind: c, line });
    }
    const emit = ln.match(/\bemit\s+(?:"([^"]+)"|([A-Za-z_]\w*))/);
    if (emit) doc.emits.push({ event: emit[1] ?? emit[2], line });
    const absorbHead = ln.match(/\babsorb\s+(?:"([^"]+)"|([A-Za-z_]\w*))\s*\{/);
    // Handler bodies are captured below from the whole text; the
    // per-line pass only needs widget-level absorb bindings.
    void absorbHead;
    const w = ln.match(new RegExp(`\\b(${XUI_WIDGETS.join("|")})\\s*\\(([^)]*)\\)`));
    if (w) {
      const args = w[2];
      const str = args.match(/f?"([^"]*)"/);
      const color = ln.match(/\.color\(\s*"([^"]+)"\s*\)/);
      const scale = ln.match(/\.font_scale\(\s*([\d.]+)\s*\)/);
      const widget: XuiWidget = {
        kind: w[1], text: str ? str[1] : "", line, depth,
        emit: emit ? (emit[1] ?? emit[2]) : undefined,
        color: color?.[1],
        fontScale: scale ? Number(scale[1]) : undefined,
      };
      if (w[1] === "Toggle") widget.toggleOn = !/\bfalse\b/.test(args);
      if (w[1] === "Slider") {
        const nums = args.split(",").map((a) => Number(a.trim())).filter((n) => !Number.isNaN(n));
        if (nums.length >= 3) widget.slider = { min: nums[0], max: nums[1], value: nums[2] };
      }
      if (w[1] === "Image" && !widget.text) {
        const seed = args.match(/seed:\s*(\d+)/);
        widget.text = seed ? `Image · seed ${seed[1]}` : "Image";
      }
      doc.widgets.push(widget);
    }
    depth += (ln.match(/\{/g) ?? []).length - (ln.match(/\}/g) ?? []).length;
  });
  // Absorb handlers with bodies (brace-matched, may span lines and
  // may live in a sibling .xp0 — callers merge docs across files).
  const re = /\babsorb\s+(?:"([^"]+)"|([A-Za-z_]\w*))\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    let d = 1, j = re.lastIndex;
    while (j < clean.length && d > 0) {
      if (clean[j] === "{") d++;
      else if (clean[j] === "}") d--;
      j++;
    }
    const line = clean.slice(0, m.index).split("\n").length;
    // Widget bindings like `Toggle(...) { absorb "wifi" }` name an
    // event with no body of their own; only record handlers whose
    // body is not empty so emit/absorb pairing stays meaningful.
    const body = clean.slice(re.lastIndex, j - 1).trim();
    if (body) doc.absorbs.push({ event: m[1] ?? m[2], line, body });
  }
  return doc;
}

/** Local .xui diagnostics. `siblingAbsorbs`/`siblingFlux` come from
 *  other open files (tri-modular siblings), so an emit handled in
 *  main.xp0 is not flagged. */
export function xuiDiagnostics(
  text: string,
  siblingAbsorbs: string[] = [],
  siblingFlux: string[] = [],
): XuiDiag[] {
  const doc = parseXui(text);
  const out: XuiDiag[] = [];
  const clean = stripComments(text);
  const lines = clean.split("\n");
  if (doc.screens.length === 0)
    out.push({ line: 1, col: 1, code: "XUI001",
      message: "no fusion screen in this .xui file (expected `fusion Name { ... }`)" });
  const known = new Set([...XUI_WIDGETS, ...XUI_CONTAINERS]);
  // forge components declared in the file are valid calls.
  for (const m of clean.matchAll(/\bforge\s+([A-Z][A-Za-z0-9_]*)\s*\(/g))
    known.add(m[1]);
  lines.forEach((ln, i) => {
    for (const call of ln.matchAll(/\b([A-Z][A-Za-z0-9_]*)\s*\(/g)) {
      // Capitalised calls inside the screen that are not Fusion
      // vocabulary are almost always a mistyped widget; the
      // compiler would reject them with XP2100.
      if (!known.has(call[1]) && doc.screens.length && i + 1 > doc.screens[0].line)
        out.push({ line: i + 1, col: (call.index ?? 0) + 1, code: "XUI002",
          message: `unknown Fusion widget or container '${call[1]}'` });
    }
    for (const bind of ln.matchAll(/f"[^"]*\{([A-Za-z_]\w*)\}[^"]*"/g)) {
      if (!doc.flux.some((f) => f.name === bind[1]) && !siblingFlux.includes(bind[1]))
        out.push({ line: i + 1, col: (bind.index ?? 0) + 1, code: "XUI003",
          message: `flux binding '{${bind[1]}}' has no matching flux declaration` });
    }
  });
  const handled = new Set([...doc.absorbs.map((a) => a.event), ...siblingAbsorbs]);
  for (const e of doc.emits)
    if (!handled.has(e.event))
      out.push({ line: e.line, col: 1, code: "XUI004",
        message: `emit '${e.event}' has no absorb handler in any open file` });
  let depth = 0, badLine = 0;
  lines.forEach((ln, i) => {
    depth += (ln.match(/\{/g) ?? []).length - (ln.match(/\}/g) ?? []).length;
    if (depth < 0 && !badLine) badLine = i + 1;
  });
  if (depth !== 0 || badLine)
    out.push({ line: badLine || lines.length, col: 1, code: "XUI005",
      message: "unbalanced braces in .xui screen" });
  return out;
}

export type FluxState = Record<string, string | number | boolean>;

export function initialFluxState(decls: FluxDecl[]): FluxState {
  const state: FluxState = {};
  for (const d of decls) state[d.name] = d.initial;
  return state;
}

/** Substitute every {flux} binding in a widget text template. */
export function bindText(template: string, state: FluxState): string {
  return template.replace(/\{([A-Za-z_]\w*)\}/g,
    (_all, name) => (name in state ? String(state[name]) : `{${name}}`));
}

/** Run an absorb handler body against preview flux state. Supports
 *  the assignment shapes handlers use in practice (`x = x + 1`,
 *  `x -= 1`, `x = "text"`, `x = true`) with a simple numeric guard
 *  (`if x > 0 { ... }`). Anything else is left untouched — the
 *  preview is structural, the engine build is the pixel proof. */
export function runAbsorb(body: string, state: FluxState): FluxState {
  const next = { ...state };
  const guard = body.match(/^\s*if\s+([A-Za-z_]\w*)\s*(>=|<=|>|<|==|!=)\s*(-?[\d.]+)\s*\{([\s\S]*)\}\s*$/);
  let inner = body;
  if (guard) {
    const cur = Number(next[guard[1]] ?? 0), rhs = Number(guard[3]);
    const pass = { ">": cur > rhs, "<": cur < rhs, ">=": cur >= rhs,
      "<=": cur <= rhs, "==": cur === rhs, "!=": cur !== rhs }[guard[2]];
    if (!pass) return next;
    inner = guard[4];
  }
  for (const stmt of inner.split(/[;\n]/)) {
    const s = stmt.trim();
    if (!s) continue;
    const compound = s.match(/^([A-Za-z_]\w*)\s*(\+=|-=)\s*(-?[\d.]+)$/);
    if (compound) {
      const cur = Number(next[compound[1]] ?? 0);
      next[compound[1]] = compound[2] === "+=" ? cur + Number(compound[3]) : cur - Number(compound[3]);
      continue;
    }
    const assign = s.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (!assign) continue;
    const [, name, rhsRaw] = assign;
    const arith = rhsRaw.trim().match(/^([A-Za-z_]\w*)\s*([+-])\s*(-?[\d.]+)$/);
    if (arith && arith[1] === name) {
      const cur = Number(next[name] ?? 0);
      next[name] = arith[2] === "+" ? cur + Number(arith[3]) : cur - Number(arith[3]);
    } else {
      next[name] = literal(rhsRaw);
    }
  }
  return next;
}
