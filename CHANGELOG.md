# Changelog

## [Unreleased]

### Fixed
- A new release becomes the latest one only when all its files are built. Until then the download link keeps pointing to the version before it, not to a page without the Mac app.

## [0.18.0] - 2026-12-22

### Added
- Settings, Backup: KeyBook copies the vault by itself after your changes. Turn on a folder (an external drive, Dropbox, iCloud Drive), a bucket (Cloudflare R2, Backblaze B2, Amazon S3 or another S3 storage), or both. The copies stay encrypted and hold no key. The first place asks for your recovery key, because nothing else opens a copy; the first copy is read back and checked before the place is turned on.
- Each place shows when its last copy was made and what went wrong. After 7 days without a good copy the main window says so.
- "Back up now" for a copy at once.

### Changed
- In a narrow space the buttons in Settings move to the next line instead of breaking their text.
- The first field of a form in Settings is ready for typing when the form opens.
- keybook-core 0.16.0.
- Releases: both macOS versions are built in one job, so the Intel files no longer wait for a second machine.

## [0.17.0] - 2026-12-22

### Added
- Settings, "How often KeyBook asks": four protection modes. Manual asks as before: the password in every session, the fingerprint for every secret. Balanced asks for the password once in 24 hours. Auto also asks for the fingerprint once in 24 hours for each secret and program. Custom takes your own periods: every time, 1, 8 or 24 hours, or until a restart. A switch to a mode that asks less often needs your fingerprint, or your password on a computer without a fingerprint sensor. A vault you already have stays in Manual until you choose; a new one starts in Balanced.
- One password for all of KeyBook. The app, the `keybook` command and every agent session share one background process, `keybook agent`, that keeps the opened key in memory only. When the password was already given to one of them, the app opens with the fingerprint; "Use the password" is still there.

### Changed
- Lock (⌘L) locks every KeyBook program, not only this window: agents and commands ask again too. If the background process does not answer, the lock screen says so. A new password, a new place for the key and a restored key also end every earlier confirmation, with the same warning.
- Messages at the bottom of the window show above Settings, not behind it.
- Settings scroll as one page. Before, each list in a low window scrolled on its own.
- keybook-core 0.15.0.

## [0.16.1] - 2026-12-17

### Added
- The bundled `keybook` CLI gains `keybook exec` and `keybook env`: tokens kept in the folder "env" reach commands and shells as environment variables after a fingerprint, so they no longer need to sit in plain text in `~/.zshrc`.

### Changed
- keybook-core 0.14.0.

## [0.16.0] - 2026-12-17

### Added
- Lock button in the sidebar footer (padlock, ⌘L). KeyBook forgets the key and the key file password, the items leave the window, and the lock screen comes back.
- "Forgot the password?" (key file) and "Use the recovery key" (Keychain) on the lock screen. Paste the recovery key, choose a new password for a key file, and the vault opens again. The old key is renamed, not deleted.
- When the key on this Mac is missing, or is a key that does not open this vault, the lock screen says so and asks for the recovery key, instead of a raw error.
- First start: "Restore from a backup…". Pick a backup copy, paste the recovery key, and the vault comes back with its key in the Keychain. This is the way onto a new Mac.
- Settings, Backup: "Save a backup copy…" writes "KeyBook backup <date>.toml" wherever you choose (a drive, a cloud folder). Entries stay encrypted, and only the recovery key opens the copy. "Show recovery key" shows it after your fingerprint, with Copy.

### Changed
- Showing the recovery key asks for the fingerprint first.
- keybook-core 0.13.0.

## [0.15.2] - 2026-12-16

### Fixed
- With core 0.12.1, the `keybook` CLI and its MCP server follow the vault key when it moves. An agent session started before the key went from the Keychain into the password-locked key file failed every call with "vault identity not found in the identity store"; now it finds the key file and asks for the password. Agent sessions already running keep the old binary in memory: reconnect KeyBook in them once (in Claude Code: /mcp).

## [0.15.1] - 2026-12-16

### Changed
- The sidebar footer is one row of three icon buttons: Import (arrow into a tray), Export (arrow out of a tray) and Settings (gear). It was three full-width text buttons stacked on top of each other and took a third of the sidebar height off the folder list. The names stay in the tooltips and for VoiceOver.

## [0.15.0] - 2026-12-16

### Added
- The interface in 12 languages: English, Русский, Українська, Deutsch, Français, Español, Italiano, Português (Brazil), Türkçe, 简体中文, 日本語 and 한국어.
- Settings, Language: each language is listed in its own name with its flag (from logos.marketmaker.cc), so you can find yours whatever language is on screen. The switch is instant, with no restart.
- The first start follows the macOS language order, and falls back to English when none of those languages is there. The choice is kept on this Mac.
- Dates, numbers and plural forms follow the chosen language.

### Known gaps
- The Touch ID prompt line, the `keybook` command-line tool and the MCP server are still in English.

## [0.14.0] - 2026-12-16

### Added
- Site icons in the list and on the item. KeyBook loads each icon from the item's own site (the Website field) and keeps it on this Mac, so a site is asked again only after 30 days. It takes the sharpest icon the site offers: an SVG first, then the largest from the page, its web app manifest, the Apple touch icon or favicon.ico, scaled to a 128 px tile; icons under 32 px are skipped. Notes, items without a site, IP addresses and sites behind a bot check keep their letter.
- Settings, "Show site icons", on by default. Off stops every request to the sites and deletes the saved icons.

### Security
- An icon request shows that site, and your DNS provider, that this Mac asked for it. Only the host name is used: no path, login or cookie from the item goes out. Requests are https only, redirects too, with size and time limits. The switch above turns them off.

## [0.13.0] - 2026-12-16

### Changed
- Delete asks first, and asks somewhere else: a bar at the bottom of the item pane says `Delete "name"?` with Delete and Cancel. The question is far from the Delete button, so a second click on the same spot (a double click on Save that lands on Delete) cannot remove an item. The system confirm dialog is gone.
- A click on Delete in the first 0.8 seconds after Save is ignored.
- Escape, another item or the editor closes the question.

### Added
- "Delete, and don't ask for 5 min" in that bar: it deletes the item, and for the next 5 minutes every delete goes through at once. The bar counts the time down; "Ask again" ends it early. The mode lives in memory only, so quitting KeyBook ends it too.
- Undo for 8 seconds after each delete: the item comes back with its id and dates.

## [0.12.0] - 2026-12-16

### Added
- A Wallet tab in Generate: a recovery phrase of 12 or 24 words and the addresses of the coins you pick (BTC, ETH, SOL, TRX, LTC, DOGE), each with its logo from logos.marketmaker.cc. The phrase goes into the password field, the addresses into their own field; any wallet app opens the same wallet from the phrase.
- A wallet item shows its recovery phrase as numbered words, ready to write down, and each address on its own row with the coin logo and its own Copy button.

### Changed
- New default password: 18 characters, all four character sets, Basic symbols `!@#$%^&*`. Generator settings saved by an older version make way for it once.
- Passphrases go up to 64 words.
- keybook-core 0.12.0.

## [0.11.1] - 2026-12-16

### Changed
- Moving the vault key and changing its password show a progress bar in Settings with what is going on ("Moving the key to a locked file…", "Moving the key to the Keychain…", "Locking the key file…", "Changing the password…"), the same bar as RSA key generation. It stays at least 2 seconds, so a move that takes a few milliseconds is still seen; the result appears when the bar ends. An error, such as a wrong current password, shows at once.
- The "Encrypting the key…" toast is gone: the bar in Settings says it.

## [0.11.0] - 2026-12-16

### Changed
- The key file is encrypted with your password. In Settings the second option is now "A file locked with a password": choosing it asks for a password (at least 12 characters, twice), encrypts the key and only then moves it. The file is a standard age file locked with scrypt, so a copy of it opens nothing without the password. 0.10.0 kept that file in the clear.
- With the key in that file, KeyBook opens with a password field instead of the fingerprint button. The Keychain path is unchanged.
- The move to a file no longer asks for Touch ID: the new password confirms it.

### Added
- "Change password…" in Settings for the key file.
- A key file left unencrypted by 0.10.0 opens Settings at start with a form that locks it.
- keybook-core 0.11.0: the `keybook` CLI asks for the password in the terminal, the MCP server shows a system password dialog once per session, and `keybook key-password` changes the password.

## [0.10.0] - 2026-12-16

### Added
- Settings (the button under Export, or ⌘,) with one choice: keep the vault key in the macOS Keychain or in a file on this Mac. KeyBook builds have no Apple Team ID, so the Keychain asks for permission after every update, once for the app and once for the CLI and MCP server; with the key in a file it stops asking. The trade-off is spelled out next to each option: a file can be read by any app you run, and FileVault protects it while the Mac is off. Touch ID confirms a move to a file. Moving copies the key, checks the copy, then removes the old one; items are not touched.

### Changed
- keybook-core 0.10.0. The welcome screen says "the stored key" instead of "the Keychain item", since the key may live in a file.

## [0.9.0] - 2026-12-16

### Added
- Ready symbol sets in the Characters generator, one click each: All, Standard, Basic (`!@#$%^&*`), URL-safe (`-_.~`) and Custom. Sites accept different special characters, so you pick the set the site takes instead of editing the list by hand. The chosen set is spelled out under the toggles with a line on when to use it; Custom opens the field and remembers its own set apart from the ready ones.

### Changed
- keybook-core 0.9.0.

## [0.8.0] - 2026-12-16

### Added
- RSA key pairs in the generator. The Key tab has a Type choice: Random bytes, RSA 2048, RSA 4096 or RSA 8192. The private key (PKCS#8 PEM) goes into the item's password field, the public key into a new Public key field, as PEM or as an OpenSSH line. A 4096-bit key takes under a second, an 8192-bit key several seconds; the window stays responsive and the panel says the key is being made.
- Public key field in items: shown in full with Copy (it is not secret), kept in the vault, and added to the end of the notes in CSV and Bitwarden CSV exports.

### Changed
- A password with line breaks (a pasted or generated key) is edited in a multi-line field labeled Private key, and shown in full, monospaced, when revealed. Pasting a multi-line key into the password field no longer drops its line breaks.
- Generating runs off the main thread, so a slow key never freezes the window.
- Built against keybook-core 0.8.0: the bundled CLI has `keybook generate rsa`, the MCP tool `generate_password` makes RSA pairs.

## [0.7.2] - 2026-12-16

### Fixed
- The New item button (+) is drawn, not typed: the plus sits exactly in the middle (a text "+" sits on the font's math axis, below center), and the button has the same shadow and corners as the search field. It is a Kobalte Button now.

## [0.7.1] - 2026-12-16

### Fixed
- The New item button (+) next to search is the same height as the search field again. Since 0.7.0 the field kept the bottom margin of form fields, so the button stretched taller and sat lower.

## [0.7.0] - 2026-12-16

### Added
- Password generator. Generate, next to the password field, opens a panel with four kinds: characters (4 to 128, upper and lower case, digits, symbols, your own symbol set, look-alikes left out), words (3 to 16 words of the EFF list, separator, capitals, a digit), PIN (4 to 16 digits) and key (16 to 128 bytes as hex, base64url or base32). Every change makes a new value, the strength is shown in bits, the settings are remembered, and the previous password can be put back. Values come from keybook-core, from the OS secure random source.

### Changed
- Form controls are built on [Kobalte](https://kobalte.dev), the accessible primitives for SolidJS that shadcn-solid uses: the Type select, the text fields, notes, search, the recovery key checkbox and every generator control. Keyboard use and screen readers work the same in all of them; the look follows the theme.
- Built against keybook-core 0.7.0: the bundled CLI has `keybook generate`, the MCP server has `generate_password`.

## [0.6.1] - 2026-12-15

### Changed
- Built against keybook-core 0.6.0. The bundled `keybook` CLI and MCP server: `find_entries` returns every entry (the cap of 200 is gone), urls reach agents without tokens, and `keybook scrub-urls` moves tokens in urls into the notes.

## [0.6.0] - 2026-12-14

### Added
- Lock screen. At start the app asks for the fingerprint (no password fallback) and shows nothing until it is confirmed. The vault key is not read from the Keychain before that, and every command that touches the vault refuses while the app is locked. A Mac without a fingerprint sensor opens without it.

### Changed
- Built against keybook-core 0.5.3.

## [0.5.3] - 2026-12-14

### Fixed
- The app opened the vault anew for every command and read the key from the Keychain each time, so macOS kept asking for the login password. It now keeps one vault for the whole run and reads the key once. Built against keybook-core 0.5.2.

## [0.5.2] - 2026-12-14

### Changed
- Local builds (`bun run app:build`) are signed with a stable "KeyBook Local Signing" certificate when it exists, so rebuilding no longer brings back the Keychain password prompt for the vault key. README explains how to create it.
- Built against keybook-core 0.5.1: the fingerprint prompt of the MCP server reads clearly and cannot be faked by the agent.

## [0.5.1] - 2026-12-14

### Fixed
- The window could not be dragged by its top strip. The app uses a custom title bar, and the permission to start a window drag was missing. The logo area is draggable too.

## [0.5.0] - 2026-12-14

### Added
- Downloads. Pushing a tag builds the app on GitHub Actions and attaches it to the release: macOS (Apple Silicon and Intel, .dmg and .app.zip) and Linux (.deb and .AppImage, experimental), with SHA256SUMS.txt. Manual runs keep the builds as workflow artifacts.
- Linux support through keybook-core 0.5.0 (Secret Service for the key, fprintd for the fingerprint).
- `core.ref`: the keybook-core tag the release is built against.

### Changed
- The build scripts take `TARGET=<triple>` and name sidecars per platform.
- README rewritten: animated header, screenshot, how keys are kept, agent setup, build steps, tech stack and an honest security section.

## [0.4.2] - 2026-12-14

### Added
- LICENSE (Unlicense) and NOTICE for the bundled third-party programs.

## [0.4.1] - 2026-12-14

### Changed
- The version moved next to the logo; the "fnox + age" footer is gone.

## [0.4.0] - 2026-12-14

### Changed
- The two import buttons became "Import…" and "Export…". Import asks where from (browsers, password managers, 2FA apps) and shows how to export there. Export asks for a format, then Touch ID, then where to save.

### Removed
- Separate LastPass and 2FA import buttons (covered by Import…).

## [0.3.0] - 2026-12-14

### Added
- The app bundle ships the `keybook` CLI and MCP server; `bun run app:build` links it to `~/.local/bin/keybook`.

## [0.2.0] - 2026-12-14

### Added
- Two-factor codes: live code with a countdown on every entry that has a one-time secret, a "Two-factor codes" view listing all codes at once, copy a code with one click.
- "Import 2FA codes…" for an Authenticator text export (read in Rust, the UI only gets counters).

## [0.1.1] - 2026-12-14

### Added
- `bun run app:build` now installs the fresh KeyBook.app into /Applications (quits a running copy first); `bun run install-app` does only the copy.

## [0.1.0] - 2026-12-14

### Added
- macOS app: sidebar with folders, search, item card, create, edit, delete, favorites.
- Passwords hidden by default; copy clears the clipboard after 30 s.
- First run creates the vault and shows the recovery key once.
- LastPass CSV import from the UI.
- Logo in the profitmaker.cc badge style (black circle, pink and green).

### Known gaps
- No app lock or Touch ID gate yet.
- Entries live in the webview memory while the app is open.
