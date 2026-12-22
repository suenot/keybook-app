//! How this window gets into the vault, together with the KeyBook agent.
//!
//! With the key in a file locked with a password, the agent holds the opened key for every KeyBook
//! program. A password given to any of them opens this window with the fingerprint, and a password
//! typed here counts for the others. With the key in the Keychain there is no password to share, so
//! the window reads the key itself, after the fingerprint.

use anyhow::Error;
use keybook_core::agent::{self, Asker, Client, Failure, FailureKind, Purpose};
use keybook_core::backup::{self, BucketTarget, Change, Overview};
use keybook_core::identity::{self, ExposeSecret, SecretString};
use keybook_core::policy::{self, Policy};
use keybook_core::{auth, Entry, Vault};
use serde::Deserialize;
use std::path::PathBuf;

/// The window shows the password field when it gets this one.
const NEEDS_PASSWORD: &str = "KeyBook needs your password";
const WRONG_PASSWORD: &str = "Wrong password.";
const AGENT_SILENT: &str = "This window is locked, but the KeyBook agent did not answer. Other programs may still have access.";
const OTHERS_OPEN: &str = "The KeyBook agent did not answer. Other programs may still have access.";

/// An AppImage is mounted only while its window runs, so an agent started from it would lose its own
/// program file when the window closes.
fn has_agent() -> bool {
    let mounted = std::env::var_os("APPDIR").is_some_and(|d| std::env::current_exe().is_ok_and(|p| p.starts_with(d)));
    !mounted
}

/// What the window shows for an error of the agent.
fn explain(e: Error) -> String {
    match Failure::kind_of(&e) {
        Some(FailureKind::WrongPassword) => WRONG_PASSWORD.into(),
        // Without a fingerprint sensor the password confirms instead.
        Some(FailureKind::PasswordNeeded | FailureKind::NoFingerprint) => NEEDS_PASSWORD.into(),
        _ => e.to_string(),
    }
}

/// Another KeyBook program opened the vault with the password already.
pub fn open_in_agent(v: &Vault) -> bool {
    has_agent() && Client::running(v).is_some_and(|mut c| c.status().is_ok_and(|s| s.open))
}

/// Brings the key from the agent into this window's vault. A password opens the agent's first.
fn take_key(v: &Vault, c: &mut Client, password: Option<&SecretString>) -> Result<(), Error> {
    let key = c.with(|c| {
        if let Some(p) = password {
            c.unlock_with(p, Asker::App)?;
        }
        c.key(Purpose::App)
    })?;
    v.adopt(key.expose_secret())
}

/// Opens the vault after the fingerprint. A Mac without a sensor cannot be asked: with the key in
/// the Keychain the window opens without it, else the password is needed.
pub fn with_finger(v: &Vault) -> Result<(), String> {
    if v.needs_password().map_err(|e| e.to_string())? {
        let mut c = has_agent().then(|| Client::running(v)).flatten().ok_or(NEEDS_PASSWORD)?;
        return take_key(v, &mut c, None).map_err(explain);
    }
    match auth::confirm_fingerprint("open your KeyBook vault") {
        Ok(()) | Err(auth::AuthError::Unavailable(_)) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// Opens a key file locked with a password. The password takes the place of the fingerprint: it is
/// what opens the key.
pub fn with_password(v: &Vault, password: SecretString) -> Result<(), String> {
    if has_agent() {
        match Client::connect(v).and_then(|mut c| take_key(v, &mut c, Some(&password))) {
            Ok(()) => return Ok(()),
            Err(e) if Failure::kind_of(&e) == Some(FailureKind::WrongPassword) => return Err(explain(e)),
            // The password opens this window without the agent too.
            Err(e) => eprintln!("KeyBook agent: {e:#}"),
        }
    }
    v.unlock_with(password).map_err(|e| if identity::is_wrong_password(&e) { WRONG_PASSWORD.into() } else { e.to_string() })
}

/// Makes the agent forget the key and every confirmation, so every program asks again.
pub fn lock_everywhere(v: &Vault) -> Result<(), String> {
    agent::lock_running(v).map(drop).map_err(|_| AGENT_SILENT.into())
}

/// The same after the key got a new place or a new password: what was confirmed before counts no
/// more. The change is done either way, so an agent that did not answer is a warning, not an error.
pub fn ask_again(v: &Vault) -> Option<String> {
    agent::lock_running(v).err().map(|_| OTHERS_OPEN.into())
}

/// The protection mode of an open vault. None where no agent can keep it.
pub fn protection(v: &Vault) -> Result<Option<Policy>, String> {
    if !has_agent() {
        return Ok(None);
    }
    let key = v.recovery_key().map_err(|e| e.to_string())?;
    Ok(Some(policy::load(v.dir(), &key)))
}

/// Changes the protection mode. The agent asks for the fingerprint when the new one asks less often;
/// without a sensor it takes the password instead.
pub fn protect(v: &Vault, wanted: Policy, password: Option<SecretString>) -> Result<(), String> {
    let key = SecretString::from(v.recovery_key().map_err(|e| e.to_string())?);
    let policy = Policy::new(wanted.mode, wanted.password, wanted.fingerprint);
    Client::connect(v)
        .and_then(|mut c| {
            c.with(|c| {
                if let Some(p) = &password {
                    c.unlock_with(p, Asker::App)?;
                }
                c.protect(policy, Some(&key))
            })
        })
        .map_err(explain)
}

/// A place for the automatic backups as Settings sends it; None turns it off.
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Place {
    Folder(Option<PathBuf>),
    Bucket(Option<Bucket>),
}

/// A bucket as typed in Settings.
#[derive(Deserialize)]
pub struct Bucket {
    address: String,
    key_id: String,
    secret: String,
    /// What to call the login that will hold the access key.
    name: String,
}

/// Where the automatic backups go and how the last ones went. None where no agent can make them.
pub fn backups(v: &Vault) -> Option<Overview> {
    has_agent().then(|| backup::overview(v))
}

/// Turns one place of the backups on or off. The first copy is made and checked before a place
/// counts as on. The first place needs the recovery key, any other change the fingerprint, or the
/// password on a computer without a sensor.
pub fn set_backup(v: &Vault, place: Place, recovery: Option<&str>, password: Option<SecretString>) -> Result<(), String> {
    let bucket = match place {
        Place::Folder(f) => return change_backup(v, &Change::Folder(f), recovery, password),
        Place::Bucket(None) => return change_backup(v, &Change::Bucket(None), recovery, password),
        Place::Bucket(Some(b)) => b,
    };
    // The access key lives in the vault as a login, so a new one is changed there like any password.
    let entries = v.list().map_err(|e| e.to_string())?;
    let known = entries.into_iter().find(|e| e.username == bucket.key_id && e.password == bucket.secret).map(|e| e.id);
    let id = match &known {
        Some(id) => id.clone(),
        None => {
            let login = Entry { name: bucket.name, url: bucket.address.clone(), username: bucket.key_id, password: bucket.secret, ..Default::default() };
            v.put(login).map_err(|e| e.to_string())?.id
        }
    };
    let target = BucketTarget { address: bucket.address, key_id: id.clone(), secret: id.clone() };
    let done = change_backup(v, &Change::Bucket(Some(target)), recovery, password);
    if done.is_err() && known.is_none() {
        if let Err(e) = v.delete(&id) {
            eprintln!("KeyBook backup: the login of the bucket is left in the vault: {e:#}");
        }
    }
    done
}

fn change_backup(v: &Vault, change: &Change, recovery: Option<&str>, password: Option<SecretString>) -> Result<(), String> {
    let key = SecretString::from(v.recovery_key().map_err(|e| e.to_string())?);
    Client::connect(v)
        .and_then(|mut c| {
            c.with(|c| {
                if let Some(p) = &password {
                    c.unlock_with(p, Asker::App)?;
                }
                c.set_backup(change, recovery, Some(&key))
            })
        })
        .map_err(explain)
}

/// Copies the vault to every place now. How it went is in `backups`.
pub fn back_up(v: &Vault) -> Result<(), String> {
    copy(v, true).map_err(explain)
}

/// Copies the vault where a copy is due. In the Manual mode the agent does not keep the key, so the
/// open window hands it over.
pub fn back_up_if_due(v: &Vault) {
    if has_agent() && backup::due(v, true) {
        if let Err(e) = copy(v, false) {
            eprintln!("KeyBook backup: {e:#}");
        }
    }
}

fn copy(v: &Vault, all: bool) -> Result<(), Error> {
    let key = SecretString::from(v.recovery_key()?);
    Client::connect(v)?.with(|c| c.backup(all, Some(&key)))
}

#[cfg(all(test, unix, debug_assertions))]
mod tests {
    //! With the real agent, in a throwaway vault. The agent hands the key only to `keybook-app` in its
    //! own folder, so the first test puts a copy of this test program there under that name and runs
    //! the second one in it. The finger is pretended (`KEYBOOK_TEST_AUTH`, debug builds only).
    use super::*;
    use keybook_core::identity::IdentityStore;
    use keybook_core::vault::KeyState;
    use std::io::{Read, Write};
    use std::os::unix::fs::PermissionsExt;
    use std::os::unix::net::UnixStream;
    use std::path::Path;
    use std::process::Command;

    const PASSWORD: &str = "correct horse battery";

    /// Keeps the entries as comments in the vault file, so a copy of the file has them too.
    const FNOX: &str = r##"#!/bin/sh
[ -n "$FNOX_AGE_KEY" ] || [ "$3" = set ] || exit 1
case "$3" in
export) printf '{"secrets":{%s}}' "$(sed -n 's/^#entry //p' "$2" | paste -sd, -)" ;;
set) printf '#entry "%s":"%s"\n' "$4" "$(sed 's/\\/\\\\/g; s/"/\\"/g')" >> "$2" ;;
remove) left=$(grep -v "^#entry \"$4\"" "$2"); printf '%s\n' "$left" > "$2" ;;
*) exit 1 ;;
esac
"##;

    fn password(p: &str) -> SecretString {
        SecretString::from(p.to_string())
    }

    #[test]
    fn the_window_and_the_agent_share_one_password() {
        let core = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../backend/keybook-core");
        let built = Command::new(env!("CARGO")).args(["build", "--quiet", "--bin", "keybook"]).current_dir(&core).status().unwrap();
        assert!(built.success());

        let root = std::env::temp_dir().join(format!("kb-app-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let bin = root.join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::copy(core.join("target/debug/keybook"), bin.join("keybook")).unwrap();
        std::fs::copy(std::env::current_exe().unwrap(), bin.join("keybook-app")).unwrap();
        std::fs::write(bin.join("fnox"), FNOX).unwrap();
        std::fs::set_permissions(bin.join("fnox"), std::fs::Permissions::from_mode(0o755)).unwrap();

        let store = || IdentityStore::File(root.join("key.txt"));
        let key = Vault::open(root.join("vault"), bin.join("fnox"), store()).init().unwrap();
        store().delete().unwrap();
        store().save(&key, Some(&password(PASSWORD))).unwrap();

        let ran = Command::new(bin.join("keybook-app"))
            .args(["access::tests::inside_the_app_folder", "--exact", "--ignored", "--nocapture"])
            .env("KEYBOOK_HOME", root.join("vault"))
            .env("KEYBOOK_IDENTITY_FILE", root.join("key.txt"))
            .env("KEYBOOK_TEST_AUTH", "allow")
            .env_remove("KEYBOOK_FNOX")
            .output()
            .unwrap();
        let said = format!("{}{}", String::from_utf8_lossy(&ran.stdout), String::from_utf8_lossy(&ran.stderr));
        // The agent outlives the window on purpose, so the test ends it.
        if let Ok(mut s) = UnixStream::connect(root.join("vault/agent.sock")) {
            let _ = s.write_all(b"{\"op\":\"quit\"}\n");
            let _ = s.read_to_end(&mut Vec::new());
        }
        std::fs::remove_dir_all(&root).unwrap();
        assert!(ran.status.success() && said.contains("1 passed"), "{said}");
    }

    /// A window that has just started.
    fn window() -> Vault {
        Vault::open_default()
    }

    fn copies_go_where_the_owner_says(v: &Vault) {
        let login = Entry { name: "Example".into(), username: "demo".into(), password: "a \"quoted\" one".into(), ..Default::default() };
        v.put(login).unwrap();
        let folder = std::env::current_exe().unwrap().parent().unwrap().with_file_name("copies");
        std::fs::create_dir(&folder).unwrap();
        let on = || Place::Folder(Some(folder.clone()));
        let off = backups(v).unwrap();
        assert!(off.folder.is_none() && off.bucket.is_none());

        // The first place needs the recovery key of this vault.
        let refused = set_backup(v, on(), None, None).unwrap_err();
        assert_eq!(refused, "a backup opens only with your recovery key; give it to show that you have it");
        assert!(set_backup(v, on(), Some("AGE-SECRET-KEY-1"), None).is_err());
        assert!(backups(v).unwrap().folder.is_none());
        let key = v.recovery_key().unwrap();
        set_backup(v, on(), Some(&key), None).unwrap();
        let first = backups(v).unwrap().folder.unwrap();
        assert!(first.last.ok_us > 0 && first.last.error.is_none() && !first.late);
        assert_eq!(std::fs::read_dir(&folder).unwrap().count(), 1);

        // A bucket that does not answer leaves nothing behind, its login neither.
        std::thread::sleep(std::time::Duration::from_secs(3)); // two questions in a row are refused
        let bucket = Bucket { address: "https://127.0.0.1:1/copies".into(), key_id: "id".into(), secret: "secret".into(), name: "Bucket".into() };
        let silent = set_backup(v, Place::Bucket(Some(bucket)), None, None).unwrap_err();
        assert!(silent.starts_with("no answer from 127.0.0.1"), "{silent}");
        assert_eq!(v.list().unwrap().len(), 1);
        assert!(backups(v).unwrap().bucket.is_none());

        back_up(v).unwrap();
        assert!(backups(v).unwrap().folder.unwrap().last.error.is_none());
        std::thread::sleep(std::time::Duration::from_secs(3));
        set_backup(v, Place::Folder(None), None, None).unwrap();
        assert!(backups(v).unwrap().folder.is_none());
    }

    #[test]
    #[ignore = "run by the test above"]
    fn inside_the_app_folder() {
        let needs = Err(NEEDS_PASSWORD.to_string());
        let first = window();
        assert!(!open_in_agent(&first));
        assert_eq!(with_finger(&first), needs, "nobody gave the password yet");
        assert_eq!(with_password(&first, password("not the password")), Err(WRONG_PASSWORD.into()));
        assert!(!open_in_agent(&first));

        // A new vault starts in Balanced: one password for every program.
        with_password(&first, password(PASSWORD)).unwrap();
        assert!(matches!(first.key_state().unwrap(), KeyState::Ok));
        assert_eq!(protection(&first).unwrap(), Some(Policy::BALANCED));
        let second = window();
        assert!(open_in_agent(&second), "another start needs only the finger");
        with_finger(&second).unwrap();
        assert!(matches!(second.key_state().unwrap(), KeyState::Ok));

        // Manual keeps the password to the window that got it.
        protect(&second, Policy::MANUAL, None).unwrap();
        assert_eq!(protection(&first).unwrap(), Some(Policy::MANUAL));
        assert!(!open_in_agent(&window()));
        assert_eq!(with_finger(&window()), needs);
        let third = window();
        with_password(&third, password(PASSWORD)).unwrap();
        assert!(!open_in_agent(&window()));

        // The open window gives its key along with the new mode, so nobody types the password again.
        protect(&third, Policy::AUTO, None).unwrap();
        assert_eq!(protection(&third).unwrap(), Some(Policy::AUTO));
        with_finger(&window()).unwrap();

        copies_go_where_the_owner_says(&third);

        assert_eq!(ask_again(&third), None);
        assert!(!open_in_agent(&window()));
        with_password(&window(), password(PASSWORD)).unwrap();
        lock_everywhere(&third).unwrap();
        assert!(!open_in_agent(&window()));
        assert_eq!(with_finger(&window()), needs);
    }
}
