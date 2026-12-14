import * as monaco from "monaco-editor";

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
}
