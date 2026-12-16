use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewWindow};

const PORTABLE_DATA_FILE: &str = "gbcalculator-data.json";

/// Resolves the portable JSON file beside the running executable if that directory is writable.
/// Falls back cleanly to the OS app data directory (e.g. inside read-only macOS .app bundles or Program Files).
fn resolve_store_path(app: &AppHandle, for_write: bool) -> Result<PathBuf, String> {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            // Avoid writing inside a macOS .app/Contents/MacOS bundle directory
            let inside_macos_bundle = exe_dir
                .to_string_lossy()
                .contains(".app/Contents/MacOS");

            if !inside_macos_bundle {
                let candidate = exe_dir.join(PORTABLE_DATA_FILE);
                if !for_write && candidate.exists() {
                    return Ok(candidate);
                }
                if for_write {
                    let probe = exe_dir.join(".gbcalc-write-probe");
                    if fs::write(&probe, b"").is_ok() {
                        let _ = fs::remove_file(&probe);
                        return Ok(candidate);
                    }
                }
            }
        }
    }

    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Cannot resolve app data dir: {e}"))?;
    if for_write {
        fs::create_dir_all(&app_data_dir)
            .map_err(|e| format!("Cannot create app data dir: {e}"))?;
    }
    Ok(app_data_dir.join(PORTABLE_DATA_FILE))
}

#[tauri::command]
fn load_portable_store(app: AppHandle) -> Result<Option<String>, String> {
    let path = resolve_store_path(&app, false)?;
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed reading store: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_portable_store(app: AppHandle, content: String) -> Result<(), String> {
    let path = resolve_store_path(&app, true)?;
    fs::write(&path, content).map_err(|e| format!("Failed writing store: {e}"))?;
    Ok(())
}

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, pinned: bool) -> Result<(), String> {
    window
        .set_always_on_top(pinned)
        .map_err(|e| format!("Failed toggling always-on-top: {e}"))
}

#[tauri::command]
async fn save_file_bytes(
    default_filename: String,
    filter_name: String,
    extension: String,
    bytes: Vec<u8>,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = rfd::FileDialog::new()
            .set_file_name(&default_filename)
            .add_filter(&filter_name, &[&extension]);

        match dialog.save_file() {
            Some(path) => {
                fs::write(&path, &bytes).map_err(|e| format!("Failed saving file: {e}"))?;
                Ok(true)
            }
            None => Ok(false),
        }
    })
    .await
    .map_err(|e| format!("Save dialog task failed: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_portable_store,
            save_portable_store,
            set_always_on_top,
            save_file_bytes,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GBCalculator Portable");
}
