use keybook_core::{auth, export, import, Entry, Vault};
use std::sync::OnceLock;

/// One vault for the whole run of the app, so the key is read from the Keychain once. A new Vault
/// per command would read it again every time, and the Keychain can ask for a password on each read.
fn vault() -> &'static Vault {
    static V: OnceLock<Vault> = OnceLock::new();
    V.get_or_init(Vault::open_default)
}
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

#[tauri::command]
fn vault_status() -> Status {
    Status { initialized: vault().is_initialized(), version: env!("CARGO_PKG_VERSION") }
}

/// Creates the vault. Returns the recovery key, to be shown once.
#[tauri::command]
fn vault_init() -> Result<String, String> {
    vault().init().map_err(err)
}

#[tauri::command]
fn recovery_key() -> Result<String, String> {
    vault().recovery_key().map_err(err)
}

#[tauri::command]
fn list_entries() -> Result<Vec<Entry>, String> {
    vault().list().map_err(err)
}

#[tauri::command]
fn save_entry(entry: Entry) -> Result<Entry, String> {
    vault().put(entry).map_err(err)
}

#[tauri::command]
fn delete_entry(id: String) -> Result<(), String> {
    vault().delete(&id).map_err(err)
}

/// Reads the file locally in Rust (the type is detected from its content); only counters go back to the UI.
#[tauri::command]
fn import_file(path: String) -> Result<import::Report, String> {
    import::import_file(vault(), &PathBuf::from(path)).map_err(err)
}

/// Plain-text export. The fingerprint is confirmed first; async so the window stays alive while the prompt is up.
#[tauri::command]
async fn export_vault(format: String, path: String) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        auth::confirm_fingerprint("export your passwords as a plain-text file").map_err(err)?;
        let v = vault();
        export::write_file(&v.list().map_err(err)?, &format, &PathBuf::from(path)).map_err(err)
    })
    .await
    .map_err(err)?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![vault_status, vault_init, recovery_key, list_entries, save_entry, delete_entry, import_file, export_vault, totp_codes])
        .run(tauri::generate_context!())
        .expect("error while running KeyBook");
}
