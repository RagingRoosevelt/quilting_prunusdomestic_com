// RRQuilts desktop (prototype): the web build (docs/, copied into frontend/RRQuilts by
// `make desktop`) in a native window, with a native save dialog for files.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_dialog::DialogExt;

/// Save `contents` where the user picks; `None` when they cancel. Async: the dialog must not block
/// the main thread.
#[tauri::command]
async fn save_as(app: tauri::AppHandle, name: String, contents: Vec<u8>) -> Result<Option<String>, String> {
    let Some(path) = app.dialog().file().set_file_name(&name).blocking_save_file() else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, contents).map_err(|e| e.to_string())?;
    Ok(Some(path.display().to_string()))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_as])
        .run(tauri::generate_context!())
        .expect("error while running RRQuilts");
}
