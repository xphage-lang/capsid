// Capsid shell: Rust glue only. The brain is the XPhage
// ecosystem — this process spawns the installed `xphage`
// compiler (run/build) and `xphage lsp` (language server);
// it contains no language logic of its own.
use serde::Serialize;
use std::io::Write;
use std::process::{Command, Stdio};

#[derive(Serialize)]
struct RunResult {
    stdout: String,
    stderr: String,
    code: i32,
}

fn xphage_bin() -> String {
    std::env::var("XPHAGE_BIN").unwrap_or_else(|_| "xphage".to_string())
}

/// Write the editor buffer to a temp file and run/build it with
/// the selected backend. Stage 1 is single-file; project builds
/// (xpm.toml discovery) arrive with the build-environment stage.
#[tauri::command]
fn run_xphage(
    source: String,
    filename: String,
    backend: String,
    build_only: bool,
) -> Result<RunResult, String> {
    let dir = std::env::temp_dir().join("capsid-run");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe_name = filename
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect::<String>();
    let path = dir.join(if safe_name.is_empty() { "main.xp".into() } else { safe_name });
    {
        let mut f = std::fs::File::create(&path).map_err(|e| e.to_string())?;
        f.write_all(source.as_bytes()).map_err(|e| e.to_string())?;
    }
    let mut cmd = Command::new(xphage_bin());
    if build_only {
        cmd.arg("build").arg("-o").arg(dir.join("capsid-out"));
    }
    cmd.arg(format!("--backend={backend}")).arg(&path);
    cmd.current_dir(&dir).stdin(Stdio::null());
    let out = cmd.output().map_err(|e| {
        format!("could not start `{}`: {e}. Install XPhage (xforge install) and retry.", xphage_bin())
    })?;
    Ok(RunResult {
        stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
        code: out.status.code().unwrap_or(-1),
    })
}

fn write_buffer(source: &str, filename: &str) -> Result<std::path::PathBuf, String> {
    let dir = std::env::temp_dir().join("capsid-run");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = filename.chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-')).collect();
    let path = dir.join(if safe.is_empty() { "main.xp".into() } else { safe });
    std::fs::write(&path, source).map_err(|e| e.to_string())?;
    Ok(path)
}

fn run_tool(args: &[&str], path: &std::path::Path) -> Result<RunResult, String> {
    let out = Command::new(xphage_bin()).args(args).arg(path)
        .stdin(Stdio::null()).output()
        .map_err(|e| format!("could not start `{}`: {e}. Install XPhage (xforge install) and retry.", xphage_bin()))?;
    Ok(RunResult {
        stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
        code: out.status.code().unwrap_or(-1),
    })
}

/// Compiler diagnostics for the editor buffer (parse + sema via
/// --emit=ast; no codegen, no execution).
#[tauri::command]
fn check_xphage(source: String, filename: String) -> Result<RunResult, String> {
    let path = write_buffer(&source, &filename)?;
    run_tool(&["--emit=ast"], &path)
}

/// Format the buffer with `xphage fmt`; formatted source returns
/// in stdout for the editor to apply.
#[tauri::command]
fn fmt_xphage(source: String, filename: String) -> Result<RunResult, String> {
    let path = write_buffer(&source, &filename)?;
    let mut r = run_tool(&["fmt"], &path)?;
    if r.code == 0 {
        r.stdout = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    }
    Ok(r)
}

/// Toolchain probe for the status bar / first-run screen.
#[tauri::command]
fn toolchain_version() -> Result<String, String> {
    let out = Command::new(xphage_bin())
        .arg("--version")
        .output()
        .map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![run_xphage, check_xphage, fmt_xphage, toolchain_version])
        .run(tauri::generate_context!())
        .expect("error while running Capsid");
}
