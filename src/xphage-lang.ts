import * as monaco from "monaco-editor";
import { XUI_CONTAINERS, XUI_KEYWORDS, XUI_WIDGETS, parseXui } from "./xui";

// XPhage language registration for Monaco: Monarch tokenizer with
// the Capsid syntax theme (keywords violet, types cyan, strings
// green, numbers amber — see DESIGN.md).
export function registerXPhage() {
  monaco.languages.register({
    id: "xphage",
    extensions: [".xp", ".xh", ".xui", ".xp0"],
    aliases: ["XPhage", "xphage"],
  });
  monaco.languages.setMonarchTokensProvider("xphage", {
    keywords: [
      "pulse", "async", "shadow", "atom", "const", "global", "flux",
      "forge", "enum", "nexus", "impl", "realm", "beam", "return",
      "if", "elif", "else", "while", "for", "in", "probe", "diverge",
      "spawn", "break", "continue", "true", "false", "ref", "mut_ref",
      "own", "extern", "unsafe", "yield", "await", "cast", "link",
      ...XUI_KEYWORDS,
    ],
    typeKeywords: [
      "int", "float", "str", "bool", "char", "void", "Vec", "Map",
      "Set", "Option", "Result", "Echo", "EchoAgg",
      "i8", "i16", "i32", "i64", "isize", "u8", "u16", "u32", "u64",
      "usize", "byte", "f32", "f64",
    ],
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/\/\*/, "comment", "@blockComment"],
        [/~link/, "keyword"],
        [/"([^"\\]|\\.)*"/, "string"],
        [/f"([^"\\]|\\.)*"/, "string"],
        [/\b\d+(?=\.\.)/, "number"],
        [/\.\./, "operator"],
        [/\b\d+(\.\d+)?([eE][+-]?\d+)?\b/, "number"],
        [new RegExp(`\\b(${[...XUI_WIDGETS, ...XUI_CONTAINERS].join("|")})\\b`), "widget"],
        [/\b(top_bar|content|bottom_bar|fab)(?=\s*:)/, "property"],
        [/[A-Z][A-Za-z0-9_]*/, "type"],
        [/[a-z_][A-Za-z0-9_]*(?=\s*\()/, "function"],
        [/[a-z_][A-Za-z0-9_]*/, {
          cases: {
            "@keywords": "keyword",
            "@typeKeywords": "type",
            "@default": "identifier",
          },
        }],
        [/[{}()\[\]]/, "@brackets"],
        [/[<>]=?|==|!=|&&|\|\||->|=>|\+=|-=|\.\./, "operator"],
      ],
      blockComment: [
        [/[^/*]+/, "comment"],
        [/\*\//, "comment", "@pop"],
        [/[/*]/, "comment"],
      ],
    },
  });
  monaco.languages.setLanguageConfiguration("xphage", {
    comments: { lineComment: "//", blockComment: ["/*", "*/"] },
    brackets: [["{", "}"], ["[", "]"], ["(", ")"]],
    autoClosingPairs: [
      { open: "{", close: "}" },
      { open: "[", close: "]" },
      { open: "(", close: ")" },
      { open: '"', close: '"' },
    ],
  });
  monaco.editor.defineTheme("capsid-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "B9A7FF" },
      { token: "type", foreground: "7EE8FA" },
      { token: "string", foreground: "8FE3B0" },
      { token: "number", foreground: "F5C97B" },
      { token: "comment", foreground: "8B93A7", fontStyle: "italic" },
      { token: "function", foreground: "D6DEFF" },
      { token: "widget", foreground: "FFC4E1" },
      { token: "property", foreground: "F5C97B" },
    ],
    colors: {
      "editor.background": "#14161F",
      "editor.foreground": "#E6E9F2",
      "editorLineNumber.foreground": "#8B93A7",
      "editorCursor.foreground": "#B9A7FF",
      "editor.selectionBackground": "#5A52E055",
      "editor.lineHighlightBackground": "#1B1E2A",
    },
  });
  // GitHub Dark (Primer dark default + GitHub syntax colours).
  monaco.editor.defineTheme("github-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "FF7B72" },
      { token: "type", foreground: "FFA657" },
      { token: "string", foreground: "A5D6FF" },
      { token: "number", foreground: "79C0FF" },
      { token: "comment", foreground: "8B949E", fontStyle: "italic" },
      { token: "function", foreground: "D2A8FF" },
      { token: "identifier", foreground: "E6EDF3" },
      { token: "operator", foreground: "FF7B72" },
      { token: "widget", foreground: "7EE787" },
      { token: "property", foreground: "79C0FF" },
    ],
    colors: {
      "editor.background": "#0D1117",
      "editor.foreground": "#E6EDF3",
      "editorLineNumber.foreground": "#6E7681",
      "editorLineNumber.activeForeground": "#E6EDF3",
      "editorCursor.foreground": "#58A6FF",
      "editor.selectionBackground": "#1F6FEB4D",
      "editor.lineHighlightBackground": "#161B22",
      "editorIndentGuide.background1": "#21262D",
      "editorIndentGuide.activeBackground1": "#30363D",
      "editorWidget.background": "#161B22",
      "editorWidget.border": "#30363D",
      "editorSuggestWidget.background": "#161B22",
      "editorSuggestWidget.border": "#30363D",
      "editorSuggestWidget.selectedBackground": "#1F6FEB33",
      "editorHoverWidget.background": "#161B22",
      "editorHoverWidget.border": "#30363D",
    },
  });
  monaco.editor.defineTheme("capsid-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "5248D6" },
      { token: "type", foreground: "0B6E7D" },
      { token: "string", foreground: "1C6B3C" },
      { token: "number", foreground: "9A5B00" },
      { token: "comment", foreground: "646B80", fontStyle: "italic" },
      { token: "function", foreground: "243B8F" },
      { token: "widget", foreground: "116329" },
      { token: "property", foreground: "9A5B00" },
    ],
    colors: {
      "editor.background": "#FFFFFF",
      "editor.foreground": "#1A1D29",
      "editorLineNumber.foreground": "#646B80",
      "editorCursor.foreground": "#5248D6",
      "editor.selectionBackground": "#5248D633",
      "editor.lineHighlightBackground": "#F7F8FA",
    },
  });

  // Completion: Fusion vocabulary + this file's flux variables and
  // emit/absorb events in .xui files; language keywords elsewhere.
  // (The desktop shell's compiler diagnostics come from the
  // toolchain; a full `xphage lsp` client is the next stage — this
  // provider is local and honest about that scope.)
  const widgetSnippets: Record<string, string> = {
    Vision: 'Vision("$1")', Trigger: 'Trigger("$1") { emit $2 }',
    Input: 'Input("$1")', Toggle: 'Toggle("$1", true)',
    Slider: "Slider(0, 100, $1)", Image: "Image(seed: $1)",
    Spacer: "Spacer($1)", Divider: "Divider()",
    Orbit: "Orbit {\n\t$1\n}", OrbitH: "OrbitH {\n\t$1\n}",
    Signal: "Signal($1) {\n\t$2\n}", Mesh: "Mesh(cols: $1, gap: $2) {\n\t$3\n}",
    Scaffold: "Scaffold {\n\tcontent: Orbit {\n\t\t$1\n\t}\n}",
  };
  monaco.languages.registerCompletionItemProvider("xphage", {
    triggerCharacters: ["{", '"'],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(position.lineNumber, word.startColumn,
        position.lineNumber, word.endColumn);
      const isXui = model.uri.path.endsWith(".xui");
      const doc = isXui ? parseXui(model.getValue()) : null;
      const linePrefix = model.getValueInRange(new monaco.Range(
        position.lineNumber, 1, position.lineNumber, position.column));
      const items: monaco.languages.CompletionItem[] = [];
      const push = (label: string, kind: monaco.languages.CompletionItemKind,
        insertText: string, detail: string, snippet = false) =>
        items.push({ label, kind, insertText, detail, range,
          insertTextRules: snippet
            ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined });
      if (doc && /\{\w*$/.test(linePrefix) && linePrefix.includes('f"')) {
        for (const f of doc.flux)
          push(f.name, monaco.languages.CompletionItemKind.Variable,
            `${f.name}}`, `flux ${f.name}: ${f.type}`);
        return { suggestions: items };
      }
      if (doc && /\b(emit|absorb)\s+"?\w*$/.test(linePrefix)) {
        const events = new Set([...doc.emits.map((e) => e.event),
          ...doc.absorbs.map((a) => a.event)]);
        for (const ev of events)
          push(ev, monaco.languages.CompletionItemKind.Event, ev, "Fusion event");
        return { suggestions: items };
      }
      if (isXui) {
        for (const w of [...XUI_WIDGETS, ...XUI_CONTAINERS])
          push(w, monaco.languages.CompletionItemKind.Class,
            widgetSnippets[w] ?? w, XUI_WIDGETS.includes(w) ? "Fusion widget" : "Fusion container", true);
        push("fusion", monaco.languages.CompletionItemKind.Keyword,
          "fusion $1 {\n\tOrbit {\n\t\t$2\n\t}\n}", "Fusion screen", true);
        push("flux", monaco.languages.CompletionItemKind.Keyword,
          "flux $1: int = 0", "Reactive state", true);
        push("absorb", monaco.languages.CompletionItemKind.Keyword,
          'absorb "$1" { $2 }', "Event handler", true);
        if (doc) for (const f of doc.flux)
          push(f.name, monaco.languages.CompletionItemKind.Variable,
            f.name, `flux ${f.name}: ${f.type}`);
      } else {
        for (const kw of ["pulse", "forge", "enum", "nexus", "impl", "realm",
          "shadow", "atom", "const", "beam", "probe", "flux", "fusion"])
          push(kw, monaco.languages.CompletionItemKind.Keyword, kw, "XPhage keyword");
      }
      return { suggestions: items };
    },
  });

  // Hover: Fusion vocabulary + flux declarations in this file.
  const hoverDocs: Record<string, string> = {
    Vision: "Vision(text) — Fusion text widget; `Vision(f\"...{flux}...\")` re-renders when the bound flux changes.",
    Trigger: "Trigger(label) { emit event } — Fusion button; the event is handled by a matching absorb.",
    Input: "Input(placeholder) — Fusion text input.",
    Toggle: "Toggle(label, on) — Fusion switch.",
    Slider: "Slider(min, max, value) — Fusion slider.",
    Image: "Image(seed: n) — procedural Fusion image (file paths are not lowerable yet, XP2100).",
    Spacer: "Spacer(size) / Spacer(weight: n) — Fusion layout gap.",
    Divider: "Divider() — Fusion separator line.",
    Orbit: "Orbit { ... } — vertical Fusion layout container.",
    OrbitH: "OrbitH { ... } — horizontal Fusion layout container.",
    Signal: "Signal(style) { ... } — card container using an atom weave() style.",
    Mesh: "Mesh(cols:, gap:) { ... } — grid container.",
    Scaffold: "Scaffold { top_bar: ... content: ... bottom_bar: ... } — screen scaffold with slots.",
    fusion: "fusion Name { ... } — a declarative Fusion screen, lowered natively by the compiler.",
    flux: "flux name: type = value — reactive state; bound Vision templates re-render on assignment.",
    emit: "emit event — fire a Fusion event from a widget.",
    absorb: "absorb event { ... } — handle a Fusion event; flux assignments re-render bound views.",
    weave: "weave() — chainable Fusion style builder (.padding/.background/.color/...).",
  };
  monaco.languages.registerHoverProvider("xphage", {
    provideHover(model, position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;
      const range = new monaco.Range(position.lineNumber, word.startColumn,
        position.lineNumber, word.endColumn);
      if (hoverDocs[word.word])
        return { range, contents: [{ value: hoverDocs[word.word] }] };
      if (model.uri.path.endsWith(".xui")) {
        const decl = parseXui(model.getValue()).flux.find((f) => f.name === word.word);
        if (decl)
          return { range, contents: [{ value:
            `flux ${decl.name}: ${decl.type} = ${JSON.stringify(decl.initial)} (line ${decl.line})` }] };
      }
      return null;
    },
  });
}
