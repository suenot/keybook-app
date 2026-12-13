use keybook_core::{lastpass, Entry, Vault};
use serde::Serialize;
use std::path::PathBuf;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

#[derive(Serialize)]
struct Status {
    initialized: bool,
    version: &'static str,
}

#[derive(Serialize)]
struct ImportReport {
    rows: usize,
    imported: usize,
    duplicates: usize,
    skipped_empty: usize,
}

#[tauri::command]
fn vault_status() -> Status {
    Status { initialized: Vault::open_default().is_initialized(), version: env!("CARGO_PKG_VERSION") }
}

/// Creates the vault. Returns the recovery key, to be shown once.
#[tauri::command]
fn vault_init() -> Result<String, String> {
    Vault::open_default().init().map_err(err)
}

#[tauri::command]
fn recovery_key() -> Result<String, String> {
    Vault::open_default().recovery_key().map_err(err)
}

#[tauri::command]
fn list_entries() -> Result<Vec<Entry>, String> {
    Vault::open_default().list().map_err(err)
}

#[tauri::command]
fn save_entry(entry: Entry) -> Result<Entry, String> {
    Vault::open_default().put(entry).map_err(err)
}

#[tauri::command]
fn delete_entry(id: String) -> Result<(), String> {
    Vault::open_default().delete(&id).map_err(err)
}

/// Reads the CSV locally in Rust; only counters go back to the UI.
#[tauri::command]
fn import_lastpass(path: String) -> Result<ImportReport, String> {
    let (entries, s) = lastpass::parse(&PathBuf::from(path)).map_err(err)?;
    Vault::open_default().put_many(&entries).map_err(err)?;
    Ok(ImportReport { rows: s.rows, imported: s.imported, duplicates: s.duplicates, skipped_empty: s.skipped_empty })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![vault_status, vault_init, recovery_key, list_entries, save_entry, delete_entry, import_lastpass])
        .run(tauri::generate_context!())
        .expect("error while running KeyBook");
}
