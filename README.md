<p align="center"><img src="docs/hero.svg" alt="KeyBook: passwords for people who trade. The encrypted vault file turns into entry names when opened with your key." width="100%"></p>

# KeyBook: a password manager for people who trade

[![License: Unlicense](https://img.shields.io/badge/license-Unlicense-blue.svg)](LICENSE)
[![Version](https://img.shields.io/github/v/tag/suenot/keybook-app?label=version&color=b9f34c)](CHANGELOG.md)
[![Site](https://img.shields.io/badge/site-keybook.marketmaker.cc-black)](https://keybook.marketmaker.cc)

Exchange logins, API keys, 2FA codes and secure notes, encrypted on your Mac. The key stays in the macOS Keychain, the app needs no account and no network, and an AI agent gets a secret only after you confirm with your fingerprint, as often as you choose.

**[Website](https://keybook.marketmaker.cc)** | **[Vault core (Rust)](https://github.com/suenot/keybook-core)** | **[Changelog](CHANGELOG.md)** | **[Telegram](https://t.me/suenot)**

![The KeyBook window with sample data: folders, a list of exchange logins and the Binance entry open with a live one-time code.](docs/screenshot.webp)

*Sample data. Nothing in the picture is a real account.*

---

## What it does

- **Everything is encrypted.** Names, sites and usernames are encrypted along with passwords, so the vault file does not tell anybody what you hold or where.
- **The key stays on your Mac.** It lives in the macOS Keychain or, if you choose in Settings, in a file locked with your password, never next to the vault. No cloud sync, no server in the middle.
- **Two-factor codes built in.** Live TOTP codes with a countdown sit next to their login, or all together in one view.
- **Agents need your fingerprint.** KeyBook ships an [MCP](https://modelcontextprotocol.io) server for Claude Code and other agents. They can look up names, but a password or a code is released only after a Touch ID confirmation that names the program and the secret.
- **One password a day, not one per window.** In Settings you choose how often KeyBook asks, see [How often KeyBook asks](#how-often-keybook-asks).
- **Backups that make themselves.** Turn on a folder (an external drive, Dropbox, iCloud Drive), a bucket (Cloudflare R2, Backblaze B2, Amazon S3 or another S3 storage), or both. KeyBook copies the vault there after your changes, still encrypted, see [Backups](#backups).
- **Import from anywhere, export when you leave.** Chrome, Edge, Brave, Firefox, Safari, Yandex, 1Password, Bitwarden, LastPass, KeePass, any CSV; 2FA from the Authenticator extension, Google Authenticator and Aegis. Importing the same file twice changes nothing.
- **A new password, made to the site's rules.** Generate, next to the password field, makes random characters, a passphrase of words, a PIN or a key. You set the length and the characters, pick the symbols the site accepts in one click (all, standard, basic `!@#$%^&*`, URL-safe `-_.~` or your own), can leave out look-alikes, and see the strength in bits.
- **A crypto wallet phrase.** Generate, Wallet makes a 12 or 24 word recovery phrase and shows its addresses for BTC, ETH (and other EVM networks), SOL, TRX, LTC and DOGE. The phrase is stored encrypted like any password; the item shows it as numbered words, ready to write down.
- **An RSA key pair without openssl.** Generate also makes RSA pairs of 2048, 4096 or 8192 bits. The private key goes straight into the item, encrypted with the rest, instead of a file on disk. The public key is ready to copy as PEM or as an OpenSSH line.
- **Site icons.** Each item shows its site's icon, loaded once from the site itself in the best quality it has and kept on your Mac. One switch in Settings turns this off and deletes the saved icons.
- **Your language.** The interface comes in 12 languages: English, Russian, Ukrainian, German, French, Spanish, Italian, Brazilian Portuguese, Turkish, Simplified Chinese, Japanese and Korean. It starts in the macOS language when it has it; Settings, Language switches it at once.
- **Careful with the clipboard.** Passwords stay hidden until you ask. Copied values are cleared after 30 seconds.

## How your passwords are kept

```
 you save an entry        age locks it with the PUBLIC key        fnox writes ciphertext to a plain file
 ───────────────►  one JSON block  ───────────────►  KB_4863495D… = "YWdlLWVuY3J5cHRpb24ub3Jn…"
                                                         │
 you open the app                                         ▼
 ◄───────────────  list in memory  ◄──────────  age unlocks it with the PRIVATE key  ◄── macOS Keychain
```

A public key can lock but cannot open, so saving never needs the secret key. The private key is held by the Keychain, so a copy of the vault file on a [backup](#backups) drive is just noise. At setup you also get a recovery key: keep it offline.

## How often KeyBook asks

| Mode | Password (key in a file) | Fingerprint |
|---|---|---|
| Manual | in every session and for every command | for every secret, every time |
| Balanced | once in 24 hours | for every secret, every time |
| Auto | once in 24 hours | once in 24 hours for each secret and program |
| Custom | your period | your period, for each secret and program |

- A new vault starts in Balanced. A vault from an earlier version stays in Manual until you choose.
- The 24 hours run from the moment you confirm; use does not extend them. A restart or Lock (⌘L) ends them at once, in every program.
- In Auto a confirmed secret goes to the same program without a question until its time ends. All Claude Code sessions, and the commands they run, count as one program; your terminal is another one.
- Export, the recovery key and a switch to a mode that asks less often need the fingerprint in every mode. On a computer without a fingerprint sensor your password confirms the switch.
- The AppImage has no modes: it asks as in Manual.

The app, the `keybook` command and the MCP servers share one background process, `keybook agent`. It keeps the opened key and the confirmations in memory only. Details: [keybook-core](https://github.com/suenot/keybook-core).

## Connect an agent (MCP)

```sh
claude mcp add --scope user keybook -- ~/.local/bin/keybook mcp
```

`find_entries` lists names, folders, sites and which secrets exist. `get_secret` returns a password, note or one-time code after Touch ID, and shows the program and the agent's stated reason in the prompt; how long the answer counts depends on the mode above. An agent cannot change the mode. Three refusals in a row pause secret access for five minutes, for all programs together, and every request, remembered ones too, lands in a local audit log (`keybook audit`, never a value). Details: [keybook-core](https://github.com/suenot/keybook-core#mcp-server-for-agents).

## Install

Download the file for your system from the [latest release](https://github.com/suenot/keybook-app/releases/latest) and check it against `SHA256SUMS.txt`.

- **macOS** (Apple Silicon and Intel): open the `.dmg` and drag KeyBook to Applications. The app is signed ad hoc and not notarized, so on the first start right-click it and choose Open.
- **Linux** (experimental): `.deb` or `.AppImage`. Needs a Secret Service (GNOME Keyring or KWallet) for the key and `fprintd` with an enrolled finger for the agent gate. Built in CI, not yet tried on a real fingerprint reader.

## Backups

Settings, Backup. Turn on a folder, a bucket, or both. The first one asks for your recovery key, because nothing else opens a copy; a later change asks for the fingerprint.

- A copy is the vault file as it is: every item encrypted, no key inside. It goes from your Mac straight to the storage.
- **Keep the recovery key outside KeyBook.** For a bucket keep the sign-in to the storage account (password, 2FA backup codes) outside KeyBook too. If the Mac is lost, you need both.
- A copy is made 10 minutes after the last change, at most once an hour, and once in 5 days even without changes. All copies of the last 31 days are kept, then the newest one of each month.
- Settings show when the last copy was made and what went wrong. After 7 days without a good copy the main window says so.
- For Cloudflare R2: create a private bucket and an API token with "Object Read & Write" for this one bucket. The address is `https://<account>.r2.cloudflarestorage.com/<bucket>`.
- To get the vault back on a new Mac: download a copy, then choose it on the first screen of KeyBook and enter the recovery key.
- The AppImage has no automatic backups; "Save a backup copy…" works there too.

"Save a backup copy…" makes one copy by hand. How the copies are named, checked and removed: [keybook-core](https://github.com/suenot/keybook-core#backups).

## Build and run

The app depends on [keybook-core](https://github.com/suenot/keybook-core) by path, so clone both side by side:

```sh
mkdir keybook && cd keybook
git clone https://github.com/suenot/keybook-core backend/keybook-core
git clone https://github.com/suenot/keybook-app  frontend/keybook-app
cd frontend/keybook-app
bun install
bun run app:dev      # fetches the pinned fnox, builds the CLI, syncs the theme, opens the app
bun run app:build    # release .app, installed into /Applications, CLI linked to ~/.local/bin/keybook
```

Needs [Rust](https://www.rust-lang.org/tools/install) and [Bun](https://bun.sh) on macOS (`bun run app:build` installs into /Applications; on Linux use `bun run tauri build`). `core.ref` names the keybook-core tag that releases are built against. The first launch asks for access to the Keychain item `cc.marketmaker.keybook`: choose Always Allow.

### Local signing

The release builds are signed ad hoc, so macOS sees every new version as a different program and asks for the login password when it first reads the vault key from the Keychain (click Always Allow once per version). Builds without an Apple Team ID, locally signed ones included, get that prompt after every rebuild too, once for the app and once for the `keybook` CLI and MCP server, because the Keychain ties the permission to the exact build. To stop the prompts, open Settings (⌘,) and keep the vault key in a file locked with a password. For your own builds, create a signing certificate once and `bun run app:build` uses it, so the identity stays the same across rebuilds:

```sh
openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 3650 -subj "/CN=KeyBook Local Signing" \
  -addext "basicConstraints=critical,CA:false" -addext "keyUsage=critical,digitalSignature" -addext "extendedKeyUsage=critical,codeSigning"
openssl pkcs12 -export -inkey k.pem -in c.pem -out k.p12 -passout pass:tmp -name "KeyBook Local Signing"
security import k.p12 -k ~/Library/Keychains/login.keychain-db -P tmp -T /usr/bin/codesign
rm k.pem c.pem k.p12
```

Asking for the fingerprint when the key is read needs a Developer ID signature with a provisioning profile (Apple restricts that Keychain feature), which these builds do not have yet.

## Tech stack

| Layer | Technology |
|-------|-----------|
| App shell and backend | [Tauri 2](https://tauri.app), Rust |
| Interface | [SolidJS](https://www.solidjs.com), TypeScript, Vite, Bun |
| Form controls | [Kobalte](https://kobalte.dev) primitives (the base of shadcn-solid), styled with the theme |
| Vault logic, import, TOTP, MCP | [keybook-core](https://github.com/suenot/keybook-core) (Rust) |
| Encryption | [age](https://age-encryption.org) (x25519) |
| Secret storage format | [fnox](https://github.com/jdx/fnox), bundled as a sidecar |
| Key storage and fingerprint | macOS Keychain and LocalAuthentication (Apple system services); on Linux the Secret Service and fprintd |
| One-time codes | RFC 6238 on the [RustCrypto](https://github.com/RustCrypto) crates |
| Theme | [themes.marketmaker.cc](https://themes.marketmaker.cc) (`scripts/sync-theme.ts`, generated, not committed) |

## Security: what this does and does not do

- **Does:** keep the vault unreadable without the vault key, keep names and URLs encrypted, never print secrets in logs, gate agent access behind Touch ID.
- **Does not:** make your Mac a sandbox. A program running as you can still ask the Keychain for the key, and macOS then asks you to allow it. The Touch ID gate protects the MCP interface and the commands, not the whole machine: malware running as you could start a program you confirmed and ask through it. Auto trades some of this protection for comfort, Manual keeps the most.
- **Key in a file (your choice in Settings):** no Keychain prompts. The file is encrypted with your password (age with scrypt, the format of `age -p`), so a copy of it opens nothing without the password. How often KeyBook asks for the password is your choice, see [the modes](#how-often-keybook-asks). Use at least 12 characters, longer is better, and keep the recovery key: it is the only way back if you forget the password. A key file left unencrypted by 0.10.0 opens Settings at start until you lock it.
- **Site icons are fetched from each site.** The site and your DNS provider see that this Mac asked for its icon; nothing from the vault but the host name goes out. Turn "Show site icons" off in Settings to stop it.
- **Exports are plain text.** Touch ID confirms them; delete the file when you are done.
- **No independent audit.** The building blocks (age, fnox, RustCrypto) are open source and widely used. KeyBook's own code is new: read it before you trust it with real money.
- The app has no Apple Team ID, so after each update the Keychain asks for permission again. Keeping the key in a file locked with a password (Settings) stops these prompts; KeyBook then asks for your password instead, in Balanced and Auto once in 24 hours.

## Repository notes

- `src/` is the SolidJS interface, `src-tauri/` the Tauri shell; all vault logic is in keybook-core.
- Logo: `public/logo.svg`; icons are drawn by `scripts/make-icons.py`.
- Import and export run in Rust; the interface only receives counters.
- Site icons: `src-tauri/src/icons.rs` finds, picks and caches them; `src/icons.ts` asks for them a few at a time.
- Languages: `src/i18n/en.ts` is the base dictionary and its type; every other language file must match it key for key, so `tsc` fails on a missing string. Flags come from `https://logos.marketmaker.cc/flag-logos/sm/<code>.webp`.
- Time is stored as integer microseconds (`*_us`).

## License

Public domain under the [Unlicense](LICENSE). Bundled third-party programs keep their own licenses, see [NOTICE](NOTICE).
