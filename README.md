<div align="center">

<img src="public/capsid-logo.webp" alt="Capsid" width="96">

# Capsid

**The official IDE for the [XPhage](https://github.com/xphage-lang/XPhage) programming language.**

[![CI](https://github.com/xphage-lang/capsid/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/xphage-lang/capsid/actions/workflows/ci.yml)
[![Docs](https://github.com/xphage-lang/capsid/actions/workflows/docs.yml/badge.svg?branch=main)](https://github.com/xphage-lang/capsid/actions/workflows/docs.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0-00B8D4?style=flat)](LICENSE)

**[Documentation](https://xphage-lang.github.io/capsid/) · [XPhage](https://xphage-lang.github.io/) · [Packages](https://xphage-lang.github.io/Spore)**

</div>

---

Capsid is an Xcode-style project build environment for XPhage, built
stage by stage. This release ships the **editor core**: a professional
Monaco-based editor with tri-modular awareness (`.xh` Logic / `.xui`
UI / `.xp0` Engine layer chips), tabs, breadcrumbs, a backend
selector (transpiler · XIL · LLVM · native), Run/Build, command
palette, project search, inspector with symbol outline, resizable
sidebar/panel, open/save, formatter, compiler diagnostics in the
Problems panel, and an Output panel. Every button is covered by
the UI automation suite (`tests/ui-test.mjs`, virtual display +
screenshots in CI).

Architecture: the shell is Tauri (Rust glue) + Monaco (TypeScript
UI); the brain is the XPhage ecosystem itself — the compiler,
`xphage lsp` (diagnostics, completion, hover, definition across
tri-modular siblings and `~link` modules), `xphage fmt`, and XPM.
Capsid contains no language logic of its own. When Fusion UI lands,
the UI itself moves to XPhage.

Honest stage limits: single-file run/build from the editor buffer,
XPM panel shows `xpm.toml` state (Spore search is next stage), no
debugger yet, desktop only (mobile build arrives together with
Fusion UI, by design — no placeholder).

## Develop

```bash
npm install
npm run dev        # web preview (editor only)
npm run tauri dev  # desktop shell (needs Rust + XPhage on PATH)
npm run build      # frontend production build
```

Design direction and quality floor: [DESIGN.md](DESIGN.md).
Professional, quiet chrome in the family of VS Code/Xcode — the
XPhage identity is a subtle accent, never surface fill.

## License

AGPL-3.0, same as the XPhage compiler. AeonCoreX.
