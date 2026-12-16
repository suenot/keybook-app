use keybook_core::identity::{self, IdentityStore, StoreInfo};
use keybook_core::{auth, export, import, Entry, Vault};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;

/// Set once the fingerprint was confirmed at start. Until then no command touches the vault, so the
/// key is not read from the Keychain and nothing is returned to the window.
static UNLOCKED: AtomicBool = AtomicBool::new(false);

fn need_unlock() -> Result<(), String> {
    if UNLOCKED.load(Ordering::SeqCst) { Ok(()) } else { Err("KeyBook is locked".into()) }
}

/// One vault for the whole run of the app, so the key is read from the Keychain once. A new Vault
/// per command would read it again every time, and the Keychain can ask for a password on each read.
fn vault() -> &'static Vault {
    static V: OnceLock<Vault> = OnceLock::new();
    V.get_or_init(Vault::open_default)
}
use keybook_core::generate::{self, Generated, Recipe, Spec};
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

/// A new password from the core generator (OS secure random). Touches no vault data. Runs on a
/// blocking thread: an RSA 8192 key takes seconds and must not freeze the window.
#[tauri::command]
async fn generate_password(recipe: Recipe) -> Result<Generated, String> {
    tauri::async_runtime::spawn_blocking(move || generate::generate(&recipe)).await.map_err(err)?.map_err(err)
}

/// Limits and defaults of the generator, so the window shows the ranges the core enforces.
#[tauri::command]
fn generator_spec() -> Spec {
    generate::spec()
}

#[tauri::command]
fn vault_status() -> Status {
    Status { initialized: vault().has_config(), version: env!("CARGO_PKG_VERSION") }
}

/// Asks for the fingerprint (no password fallback) and unlocks the app. A Mac without a fingerprint
/// sensor cannot be asked, so there the app opens without it.
#[tauri::command]
async fn unlock() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let r = auth::confirm_fingerprint("open your KeyBook vault");
        match r {
            Ok(()) | Err(auth::AuthError::Unavailable(_)) => {
                UNLOCKED.store(true, Ordering::SeqCst);
                Ok(())
            }
            Err(e) => Err(err(e)),
        }
    })
    .await
    .map_err(err)?
}

/// Creates the vault. Returns the recovery key, to be shown once.
#[tauri::command]
fn vault_init() -> Result<String, String> {
    let k = vault().init().map_err(err)?;
    UNLOCKED.store(true, Ordering::SeqCst);
    Ok(k)
}

/// Where the vault key is kept: the Keychain or a file. Does not read the key.
#[tauri::command]
fn key_store() -> Result<StoreInfo, String> {
    vault().key_store().map_err(err)
}

/// Moves the vault key between the Keychain and a file (copy, check, then remove the old copy).
/// A file is less protected than the Keychain, so a move there is confirmed with the fingerprint.
#[tauri::command]
async fn move_key(to: String) -> Result<StoreInfo, String> {
    need_unlock()?;
    if IdentityStore::env_fixed() {
        return Err("KEYBOOK_IDENTITY_FILE is set, so the key stays in that file".into());
    }
    let target = identity::store_named(&to).map_err(err)?;
    tauri::async_runtime::spawn_blocking(move || {
        if matches!(target, IdentityStore::File(_)) {
            match auth::confirm_fingerprint("keep the vault key in a file") {
                Ok(()) | Err(auth::AuthError::Unavailable(_)) => {}
                Err(e) => return Err(err(e)),
            }
        }
        vault().move_key(target).map_err(err)
    })
    .await
    .map_err(err)?
}

#[tauri::command]
fn recovery_key() -> Result<String, String> {
    need_unlock()?;
    vault().recovery_key().map_err(err)
}

#[tauri::command]
fn list_entries() -> Result<Vec<Entry>, String> {
    need_unlock()?;
    vault().list().map_err(err)
}

#[tauri::command]
fn save_entry(entry: Entry) -> Result<Entry, String> {
    need_unlock()?;
    vault().put(entry).map_err(err)
}

#[tauri::command]
fn delete_entry(id: String) -> Result<(), String> {
    need_unlock()?;
    vault().delete(&id).map_err(err)
}

/// Reads the file locally in Rust (the type is detected from its content); only counters go back to the UI.
#[tauri::command]
fn import_file(path: String) -> Result<import::Report, String> {
    need_unlock()?;
    import::import_file(vault(), &PathBuf::from(path)).map_err(err)
}

/// Plain-text export. The fingerprint is confirmed first; async so the window stays alive while the prompt is up.
#[tauri::command]
async fn export_vault(format: String, path: String) -> Result<usize, String> {
    need_unlock()?;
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
        .invoke_handler(tauri::generate_handler![vault_status, unlock, vault_init, recovery_key, key_store, move_key, list_entries, save_entry, delete_entry, import_file, export_vault, totp_codes, generate_password, generator_spec])
        .run(tauri::generate_context!())
        .expect("error while running KeyBook");
}
