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
selector (transpiler · XIL · LLVM · Lysogen), Run/Build, command
palette, project search, inspector with symbol outline, resizable
sidebar/panel, open/save, formatter, compiler diagnostics in the
Problems panel, and an Output panel. Every button is covered by
the UI automation suite (`tests/ui-test.mjs`, virtual display +
screenshots in CI).

Architecture: the shell is Tauri (Rust glue) + Monaco (TypeScript
UI); the brain is the XPhage ecosystem itself — the compiler
(diagnostics in the desktop shell), `xphage fmt`, and XPM. Local
providers cover `.xui` completion/hover and structural checks; a
full `xphage lsp` client (definition across tri-modular siblings
and `~link` modules) is the next editor stage. When Fusion UI
lands, the UI itself moves to XPhage.

The **Fusion designer** previews the declarative `.xui` screen in a
phone frame: click a widget to select it, edit its text back into
the source, add widgets from the palette, and watch `flux` state
re-render in the preview — every declared flux variable binds,
triggers run their `absorb` handlers (guards included, handlers may
live in sibling files), toggles flip, sliders show their value, and
local `.xui` checks flag unknown widgets, undeclared flux bindings,
and unhandled `emit` events in the Problems panel. Completion and
hover cover the Fusion vocabulary, flux variables, and event names.
It is a structural preview of the same vocabulary the compiler
lowers natively — pixel proof is the engine build itself.
The Run view carries the Android mobile build
path (`fusion-ui/android/build-apk.sh` → debug-signed APK,
arm64-v8a + x86_64) and states its toolchain needs plainly.

Honest stage limits: single-file run/build from the editor buffer,
no full `xphage lsp` client yet (local completion/hover only),
XPM panel shows `xpm.toml` state (Spore search is next stage), no
debugger yet, APK building needs a fusion-ui checkout plus the
Android SDK/NDK toolchain (Capsid bundles neither), and phone
install remains the final mobile proof step.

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
