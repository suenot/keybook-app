use keybook_core::{lastpass, Entry, Vault};
use keybook_core::totp;
use serde::{Deserialize, Serialize};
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

#[derive(Deserialize)]
struct OtpItem {
    id: String,
    totp: String,
}

#[derive(Serialize)]
struct OtpCode {
    id: String,
    code: String,
    period: u64,
    remaining: u64,
}

#[derive(Serialize)]
struct AuthReport {
    lines: usize,
    parsed: usize,
    invalid: usize,
    duplicates: usize,
    merged: usize,
    added: usize,
    already_present: usize,
}

/// Current one-time codes. An entry whose secret does not parse comes back with an empty code.
#[tauri::command]
fn totp_codes(items: Vec<OtpItem>) -> Vec<OtpCode> {
    items
        .into_iter()
        .map(|i| match totp::code_now(&i.totp) {
            Ok(c) => OtpCode { id: i.id, code: c.code, period: c.period, remaining: c.remaining },
            Err(_) => OtpCode { id: i.id, code: String::new(), period: 30, remaining: 30 },
        })
        .collect()
}

/// Reads the Authenticator export locally in Rust; only counters go back to the UI.
#[tauri::command]
fn import_authenticator(path: String) -> Result<AuthReport, String> {
    let (p, m) = Vault::open_default().import_authenticator(&PathBuf::from(path)).map_err(err)?;
    Ok(AuthReport { lines: p.lines, parsed: p.parsed, invalid: p.invalid, duplicates: p.duplicates, merged: m.merged, added: m.added, already_present: m.already_present })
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
        .invoke_handler(tauri::generate_handler![vault_status, vault_init, recovery_key, list_entries, save_entry, delete_entry, import_lastpass, totp_codes, import_authenticator])
        .run(tauri::generate_context!())
        .expect("error while running KeyBook");
}
