use keybook_core::backup::Overview;
use keybook_core::identity::{self, IdentityStore, SecretString, StoreInfo};
use keybook_core::policy::Policy;
use keybook_core::vault::{KeyState, Restored};
use keybook_core::{auth, export, import, Entry, Vault};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Manager;

mod access;
mod icons;

/// Set once the user opened KeyBook at start: with the fingerprint or with the password of the key
/// file (access.rs). Until then no command touches the vault, so the key is not read and nothing is
/// returned to the window.
static UNLOCKED: AtomicBool = AtomicBool::new(false);

/// The key store holds no key: a new Mac, a wiped Keychain, a deleted key file. The window then
/// asks for the recovery key.
const KEY_MISSING: &str = "The vault key is not on this Mac.";
/// The key store holds a key that does not open this vault.
const KEY_WRONG: &str = "The key on this Mac does not open this vault.";

/// Opens the vault for the window once the key is known to open it.
fn open_if_key_fits() -> Result<(), String> {
    match vault().key_state().map_err(err)? {
        KeyState::Ok => {
            UNLOCKED.store(true, Ordering::SeqCst);
            Ok(())
        }
        KeyState::Missing => Err(KEY_MISSING.into()),
        KeyState::Wrong => Err(KEY_WRONG.into()),
    }
}

/// The key store a restore writes to, and its password.
fn restore_target(to: &str, password: Option<String>) -> Result<(IdentityStore, Option<SecretString>), String> {
    let target = identity::store_named(to).map_err(err)?;
    match (&target, password) {
        (IdentityStore::File(_), Some(p)) => Ok((target, Some(SecretString::from(p)))),
        (IdentityStore::File(_), None) => Err("Choose a password for the key file.".into()),
        (IdentityStore::Keychain, _) => Ok((target, None)),
    }
}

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
    /// The key is in a file locked with a password.
    password: bool,
    /// The password was given to another KeyBook program already: the fingerprint is enough.
    open: bool,
    /// The key is in the unlocked file of KeyBook 0.10.0: the app asks the user to set a password.
    plain_file: bool,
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

/// Async: the agent may take a moment to answer, and the window must not freeze meanwhile.
#[tauri::command]
async fn vault_status() -> Result<Status, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let ks = vault().key_store().ok();
        let password = ks.as_ref().is_some_and(|s| s.locked);
        Status {
            initialized: vault().has_config(),
            version: env!("CARGO_PKG_VERSION"),
            password,
            open: password && access::open_in_agent(vault()),
            plain_file: ks.as_ref().is_some_and(|s| s.kind == "file" && !s.locked && !s.fixed),
        }
    })
    .await
    .map_err(err)
}

/// Asks for the fingerprint and unlocks the app.
#[tauri::command]
async fn unlock() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| access::with_finger(vault()).and_then(|()| open_if_key_fits())).await.map_err(err)?
}

/// Unlocks the app with the password of the key file.
#[tauri::command]
async fn unlock_password(password: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || access::with_password(vault(), SecretString::from(password)).and_then(|()| open_if_key_fits()))
        .await
        .map_err(err)?
}

/// How often KeyBook asks for the password and the fingerprint. None where that cannot be chosen.
#[tauri::command]
async fn protection() -> Result<Option<Policy>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(|| access::protection(vault())).await.map_err(err)?
}

/// Changes how often KeyBook asks, and returns what is in force now. The password only when the
/// window was told that it is needed.
#[tauri::command]
async fn set_protection(policy: Policy, password: Option<String>) -> Result<Option<Policy>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(move || {
        access::protect(vault(), policy, password.map(SecretString::from))?;
        access::protection(vault())
    })
    .await
    .map_err(err)?
}

/// Where the automatic backups go and how the last ones went; None where there are none (AppImage).
#[tauri::command]
async fn backups() -> Result<Option<Overview>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(|| access::backups(vault())).await.map_err(err)
}

/// Turns one place of the backups on or off, and returns what is in force now. The recovery key and
/// the password only when the window was told that they are needed.
#[tauri::command]
async fn set_backup(place: access::Place, recovery: Option<String>, password: Option<String>) -> Result<Option<Overview>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(move || {
        access::set_backup(vault(), place, recovery.as_deref(), password.map(SecretString::from))?;
        Ok(access::backups(vault()))
    })
    .await
    .map_err(err)?
}

/// Copies the vault to every place now. A copy that failed is in the answer, not an error.
#[tauri::command]
async fn back_up_now() -> Result<Option<Overview>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(|| {
        access::back_up(vault())?;
        Ok(access::backups(vault()))
    })
    .await
    .map_err(err)?
}

/// Makes the due backups while the window is open.
fn keep_backups() {
    loop {
        std::thread::sleep(Duration::from_secs(60));
        if UNLOCKED.load(Ordering::SeqCst) {
            access::back_up_if_due(vault());
        }
    }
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

/// A finished change of the vault key, with a warning when other KeyBook programs could not be locked.
#[derive(Serialize)]
struct KeyChanged<T> {
    done: T,
    warning: Option<String>,
}

/// Moves the vault key between the Keychain and a file locked with a password (copy, check, then
/// remove the old copy). The user types the new password twice for a file, which is the
/// confirmation; a plain file of 0.10.0 is locked the same way.
#[tauri::command]
async fn move_key(to: String, password: Option<String>) -> Result<KeyChanged<StoreInfo>, String> {
    need_unlock()?;
    if IdentityStore::env_fixed() {
        return Err("KEYBOOK_IDENTITY_FILE is set, so the key stays in that file".into());
    }
    let target = identity::store_named(&to).map_err(err)?;
    let password = match (&target, password) {
        (IdentityStore::File(_), Some(p)) => Some(SecretString::from(p)),
        (IdentityStore::File(_), None) => return Err("Choose a password for the key file.".into()),
        (IdentityStore::Keychain, _) => None,
    };
    tauri::async_runtime::spawn_blocking(move || {
        let done = vault().move_key(target, password).map_err(err)?;
        Ok(KeyChanged { done, warning: access::ask_again(vault()) })
    })
    .await
    .map_err(err)?
}

/// Locks the key file with a new password after checking the current one.
#[tauri::command]
async fn change_key_password(current: String, next: String) -> Result<KeyChanged<()>, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(move || match vault().change_password(SecretString::from(current), SecretString::from(next)) {
        Ok(done) => Ok(KeyChanged { done, warning: access::ask_again(vault()) }),
        Err(e) if identity::is_wrong_password(&e) => Err("The current password is wrong.".into()),
        Err(e) => Err(err(e)),
    })
    .await
    .map_err(err)?
}

#[tauri::command]
async fn recovery_key() -> Result<String, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(|| {
        auth::confirm_fingerprint("show your KeyBook recovery key").map_err(err)?;
        vault().recovery_key().map_err(err)
    })
    .await
    .map_err(err)?
}

/// Locks KeyBook again, here and in the agent: the window gets nothing until the fingerprint or the
/// password, and the key and every confirmation are forgotten for all programs.
#[tauri::command]
async fn lock() -> Result<(), String> {
    UNLOCKED.store(false, Ordering::SeqCst);
    vault().forget().map_err(err)?;
    tauri::async_runtime::spawn_blocking(|| access::lock_everywhere(vault())).await.map_err(err)?
}

/// Puts the vault key back from the recovery key, for a lost key or a forgotten password. Works
/// while KeyBook is locked: the recovery key is the proof. Opens the vault on success.
#[tauri::command]
async fn restore_key(key: String, to: String, password: Option<String>) -> Result<KeyChanged<Restored>, String> {
    let (target, password) = restore_target(&to, password)?;
    tauri::async_runtime::spawn_blocking(move || {
        let done = vault().restore_key(&key, target, password).map_err(err)?;
        let warning = access::ask_again(vault());
        UNLOCKED.store(true, Ordering::SeqCst);
        Ok(KeyChanged { done, warning })
    })
    .await
    .map_err(err)?
}

/// Makes this the vault from a backup copy and its recovery key. Only where no vault exists yet.
#[tauri::command]
async fn restore_vault(backup: String, key: String, to: String, password: Option<String>) -> Result<Restored, String> {
    let (target, password) = restore_target(&to, password)?;
    tauri::async_runtime::spawn_blocking(move || {
        let r = vault().restore_from(&PathBuf::from(backup), &key, target, password).map_err(err)?;
        UNLOCKED.store(true, Ordering::SeqCst);
        Ok(r)
    })
    .await
    .map_err(err)?
}

/// Saves an encrypted copy of the vault file (no key in it). Returns its size in bytes.
#[tauri::command]
async fn backup_vault(path: String) -> Result<u64, String> {
    need_unlock()?;
    tauri::async_runtime::spawn_blocking(move || vault().backup_to(&PathBuf::from(path)).map_err(err)).await.map_err(err)?
}

/// The default file name of a backup made today.
#[tauri::command]
fn backup_name() -> String {
    keybook_core::vault::backup_name_today()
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

/// The icon of a vault item's site as a data URL, or None for a letter tile. Comes from the cache
/// when it is fresh, else straight from the site (icons.rs). A site that does not answer keeps
/// its old icon.
#[tauri::command]
async fn site_icon(app: tauri::AppHandle, host: String) -> Result<Option<String>, String> {
    need_unlock()?;
    if !icons::valid_host(&host) {
        return Ok(None);
    }
    let dir = icons::dir_in(app.path().app_cache_dir().map_err(err)?);
    let stale = match icons::cached(&dir, &host) {
        icons::Cached::Icon(u) => return Ok(Some(u)),
        icons::Cached::Nothing => return Ok(None),
        icons::Cached::Stale(s) => s,
    };
    let f = icons::fetch(&host).await;
    if matches!(f, icons::Fetched::Unreachable) && stale.is_some() {
        return Ok(stale);
    }
    Ok(icons::store(&dir, &host, &f))
}

/// Deletes every cached site icon: the user turned site icons off.
#[tauri::command]
fn clear_site_icons(app: tauri::AppHandle) -> Result<(), String> {
    let dir = icons::dir_in(app.path().app_cache_dir().map_err(err)?);
    match std::fs::remove_dir_all(&dir) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(err(e)),
        _ => Ok(()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::thread::spawn(keep_backups);
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![vault_status, unlock, unlock_password, protection, set_protection, backups, set_backup, back_up_now, vault_init, recovery_key, lock, restore_key, restore_vault, backup_vault, backup_name, key_store, move_key, change_key_password, list_entries, save_entry, delete_entry, import_file, export_vault, totp_codes, generate_password, generator_spec, site_icon, clear_site_icons])
        .run(tauri::generate_context!())
        .expect("error while running KeyBook");
}
