# Copy notes

Why user-facing lines in this repo read the way they do.

## README bullet for the password generator (0.7.0, 2026-12-16)

Meanings considered:
1. A strong password can be made right where it is typed. (kept)
2. Sites have odd rules (no symbols, a length cap, a PIN), and the generator follows them. (kept, leads)
3. The strength is visible, in bits. (kept, last)
4. Values come from the OS secure random source. (dropped here: in the security section and the changelog)

Headline variants: Strong passwords on demand / Make a password where you need it / Your rules, a strong password / A generator that fits any site's rules / New password in one click / Passwords made to the site's rules / Generate, don't invent / Strong passwords, your format / Pick the length and the characters / A new password, made to the site's rules.

Winner: "A new password, made to the site's rules." It names the result and the reason to use it (rules differ per site); "on demand" and "in one click" say nothing a button does not.

Body variants:
- A: "Generate, next to the password field, makes random characters, a passphrase of words, a PIN or a key. You set the length and the characters, can leave out look-alikes, and see the strength in bits." (chosen: says where the button is and lists the four kinds)
- B: "One click fills the field with random characters, words, a PIN or a key. Length, character sets and symbols are yours to set; the strength is shown in bits." (vaguer about where)

## README bullet for RSA key pairs (0.8.0, 2026-12-16)

Meanings considered:
1. An RSA pair can be made without the terminal and openssl flags. (kept, leads)
2. The private key goes straight into the encrypted item, not into a loose .pem file on disk. (kept: the real safety gain)
3. The public key is ready to paste into an exchange or authorized_keys, as PEM or OpenSSH. (kept, last)
4. Sizes 2048, 4096, 8192. (kept as a fact in the body)
5. AWS-LC does the math, keys work with OpenSSL and ssh-keygen. (dropped here: in keybook-core's README and the changelog)

Headline variants: Your own RSA keys / RSA key pairs, made and kept in one place / A key pair for an exchange API in one click / RSA keys without the terminal / Make an RSA key where you keep it / The private key never leaves the vault / RSA 2048, 4096 or 8192 / Keys for APIs and SSH / A key pair, private half locked / An RSA key pair without openssl / Generate the key and store it in one step.

Winner: "An RSA key pair without openssl." It names the thing and what it replaces, for the reader who would otherwise run openssl. "Never leaves the vault" overclaims (the user copies the key out to use it); "in one click" says nothing a button does not.

Body variants:
- A: "Generate also makes RSA pairs of 2048, 4096 or 8192 bits. The private key goes straight into the item, encrypted with the rest, instead of a file on disk. The public key is ready to copy as PEM or as an OpenSSH line." (chosen: carries meanings 2 to 4 in three short sentences)
- B: "The Key kind can be an RSA pair: 2048, 4096 or 8192 bits, private key in the password field, public key in its own field." (describes the form, not the gain)
- C: "Make an RSA pair for an exchange API or SSH next to the password field; the private key is stored encrypted, the public key is one Copy away." (names uses the reader may not have)

## Symbol set presets (0.9.0, 2026-12-16)

Request: sites accept different special characters, so the generator needs ready sets, one click, without editing the symbol field.

Meanings, picked:
1. Pick the set the site takes in one click (the job).
2. See exactly which characters will be used, so you can match the site's rule.
3. One line on when each set fits, so the choice needs no knowledge of encodings.
Dropped: entropy per set (the meter already shows the strength), a list of sites per set (goes stale).

Toggle labels, variants: All / Full / Every; Standard / Default / Safe; Basic / Common / Simple / Short; URL-safe / Web-safe / Config-safe / Plain; Custom / Own / Edit.
Chosen: All, Standard, Basic, URL-safe, Custom. Short, ordered from the widest set to the narrowest; "Standard" is the current default, so earlier passwords map to it; "URL-safe" names the real use (database and API strings), "Config-safe" was vaguer.

Notes under the set, variants considered for Basic:
- "The symbols above the digit keys. Sites with a short list accept these." (chosen: says what they are and why they work)
- "Accepted by banks and older sites."
- "Most sites take these eight."
For URL-safe: "Nothing to escape in URLs, connection strings and .env files." (chosen) over "For database passwords and links."
For Standard: "No quotes, backslash, backtick or pipe, which often break forms and configs." For All: "Every special character on the keyboard, for sites without limits."

## Settings: where the vault key is kept (0.10.0, 2026-12-16)

Request: the Keychain keeps asking for permission; let me choose not to keep the key there.

Meanings, picked:
1. What is being chosen: the place of the one key that opens every password.
2. Keychain: macOS guards the key, other apps must ask; the cost is the prompt after each KeyBook update.
3. File: the prompts stop; the cost is that any app you run can read it, and only FileVault protects it while the Mac is off.
4. A move is safe: the key is copied and checked before the old copy goes, items are not touched.
Dropped: Team ID and cdhash details (README only), recovery key reminder (shown at setup).

Section label, variants: Vault key; Key storage; Where the key is kept; Keep the vault key in; Store the key in; Key location; Where KeyBook keeps your key; Encryption key; Unlock key; Master key storage.
Chosen: "Keep the vault key in", it reads as one sentence with each option ("Keep the vault key in macOS Keychain / a file on this Mac"), so no extra word explains the choice.

Option names: macOS Keychain / Keychain / System Keychain; A file on this Mac / Key file / Local file / File in your home folder. Chosen "macOS Keychain" (what people know) and "A file on this Mac" (says it stays local).

Keychain note, variants:
- "macOS guards the key: other apps have to ask you first. After each KeyBook update, macOS asks once more." (chosen: the protection and the exact cost)
- "Safest. Other apps need your permission; macOS asks again after updates."
- "Protected by macOS. Expect a password prompt after each update."
File note, variants:
- "macOS stops asking. Any app you run can read the file; FileVault protects it while the Mac is off." (chosen: the gain first, then the plain cost)
- "No permission prompts. Less protected: apps you run can read it."
- "Readable only by your user. No prompts."  (rejected: "only by your user" sounds safer than it is)
Footer: "Moving copies the key, checks the copy, then removes the old one. Your items stay as they are. Touch ID confirms a move to a file."
Toasts: "The key is in a file now. macOS will not ask for it again." / "The key is back in the Keychain."

## Settings: a password for the key file (0.11.0, 2026-12-16)

Request: the key file of 0.10.0 lay on disk in the clear; it has to be encrypted with a password, as in KeePassXC, Bitwarden, age -p, sops and chezmoi.

Meanings, picked:
1. The file option is safe now: the key is encrypted with your password, the file alone opens nothing.
2. The cost moves from "any app can read it" to "you type a password when KeyBook opens".
3. Forgetting the password is survivable only with the recovery key.
4. An old plain key file is a problem to fix now, not a setting.
Dropped: scrypt, work factor and age -p details (README only), the attack model of offline guessing (README Limits).

Option name, variants: A file locked with a password; A password-protected file; An encrypted file on this Mac; A file with a password; Key file (password); Password file; Encrypted key file; A file on this Mac, with a password; Your password; A file you unlock with a password.
Chosen: "A file locked with a password", it reads with the label as one sentence ("Keep the vault key in a file locked with a password") and names both the place and the lock; "encrypted" alone does not say who holds the key.

File note, variants:
- "macOS stops asking. The key is encrypted with your password, so the file alone opens nothing. KeyBook asks for the password when it opens." (chosen: gain, protection, cost, in that order)
- "No permission prompts. Encrypted with your password; you type it when KeyBook opens."
- "macOS stops asking; your password guards the key instead."
- "Safe to copy: without your password the file is noise. You unlock KeyBook with the password."

Password hint, variants:
- "At least 12 characters. If you forget this password, only your recovery key opens the vault." (chosen: the rule and the one consequence that matters)
- "12 characters or more. Keep your recovery key: it is the only way back if you forget this password."
- "Use 12+ characters. There is no reset."
Buttons: "Move key to file" (says the action and the result), "Change password", "Lock the file" (for the old plain file), "Unlock" on the lock screen.
Lock screen: "Enter your KeyBook password." / busy "Checking the password…" / "Wrong password.".
Old plain file warning, variants: "The key file is not encrypted yet. Choose a password to lock it." (chosen: the fact, then the one action); "Your key is stored in the clear. Set a password."; "This key file has no password."
Errors: "Use at least 12 characters.", "The two passwords differ.", "Enter the current password.", "The current password is wrong."
Footer: "Moving copies the key, checks the copy, then removes the old one. Your items stay as they are." (the Touch ID sentence is gone: the password now confirms the move to a file)
Toasts: "Encrypting the key…", "The key is in a file locked with your password. macOS will not ask for it again.", "Password changed."
CLI and MCP prompts: "Enter your KeyBook password to open the vault." / "An AI agent asks to use your KeyBook vault. Enter your KeyBook password to open it for this session." / "Wrong password. Enter your KeyBook password again." The agent dialog names who asks and for how long, so the user knows why it appeared.

## Settings: progress of a key move (0.11.1)

Request: the move to a file finished at once and the owner did not see it happen; show the move for at least 2 seconds, with the same bar as RSA key generation.

Meanings, picked:
1. Something is happening to the key right now, and where it is going.
2. It ended: the radio moves and the toast says where the key is.
Dropped: the inner steps (copy, check, remove the old one). The core does them in one call, so a step list would claim progress it cannot see; the footer already names the steps.

Bar label, variants for the move to a file: "Moving the key to a locked file…" (chosen: the action and the destination, in the words of the option); "Encrypting the key…" (old toast; says how, not where); "Locking the key in a file…"; "Moving the key…"; "Saving the key to the file…"; "Encrypting and moving the key…".
Other labels follow the same pattern: "Moving the key to the Keychain…", "Locking the key file…" (button "Lock the file"), "Changing the password…" (button "Change password").

## Generator: Wallet tab and wallet items (0.12.0)

Request: generate 12 and 24 word seed phrases and ETH, BTC and other wallets; Words stopped at 16. Coin logos come from logos.marketmaker.cc.

Meanings, picked:
1. This makes a crypto wallet: a phrase plus the addresses it opens.
2. Where each part goes: the phrase into the password field, the addresses into the field below.
3. The phrase is standard: any wallet app opens the same addresses, no extra passphrase.
4. The ETH address also covers the EVM networks (answers "and others" without a long coin list).
Dropped: BIP39, BIP32 and path jargon on screen (the paths sit in each coin's tooltip); a warning that the phrase is secret (the app is a password manager; every value in it is).

Tab name, variants: "Wallet" (chosen: names what the user gets, fits the short tab row); "Seed"; "Seed phrase"; "Crypto"; "Recovery"; "BIP39"; "Mnemonic"; "Phrase"; "Coins"; "Wallet phrase".
Coin row label: "Coins" (chosen; the field below is "Addresses", so the two never share a name); "Addresses"; "Networks"; "Chains".
Note, variants:
- "The phrase goes into the password field, the addresses into the field below. Enter the phrase in any wallet app to open the same addresses; no extra passphrase is set." (chosen: meanings 2 and 3)
- "Any BIP39 wallet restores these addresses from the phrase alone."
- "Phrase into the password field, addresses below. Import the phrase into any wallet app to get the same addresses."
- "The phrase works in Ledger, Trezor, MetaMask, Phantom and other wallets."
EVM line: "ETH: The same address works on BNB Chain, Polygon, Arbitrum, Base and other EVM networks." Shown only while ETH is on.
Item view labels: "Recovery phrase" (wallet apps say this; "Password" would hide what it is) and "Addresses"; per-address toast "BTC address copied".

## Delete: the question in the bottom bar (0.13.0)

Request: the owner double-clicked Save on a new item and the second click hit Delete, which sat in the same spot. Deleting must ask first, in another place (the bottom bar), and that bar needs a way to delete without questions for 5 minutes.

Meanings, picked:
1. Nothing is gone yet: a question about this item, by name.
2. A way through the question for a run of deletes: this delete now, the next ones for 5 minutes without asking.
3. After a delete: what went, and that it can come back (Undo).
4. The no-ask mode is on, how long it has left, and how to end it now.
Dropped: "This cannot be undone" (false: Undo works for 8 seconds); why the bar is at the bottom (the user does not need the reason to use it); a count of deleted items.

Question, variants: `Delete "{name}"?` (chosen: the action and the item, in the words of the button); "Are you sure you want to delete "{name}"?"; "Delete this item?"; ""{name}" will be deleted"; "Really delete "{name}"?"; "Remove "{name}" from the vault?"; "Delete "{name}" for good?"; "Delete "{name}"? You can undo it for a few seconds."; "Confirm delete: "{name}""; "Delete "{name}" and its password?".
Buttons: "Delete" (same word as the header button; red) and "Cancel".
No-ask button, variants: "Delete, and don't ask for 5 min" (chosen: says what this click does now and what changes after); "Don't ask for 5 minutes" (hides that it deletes now); "Delete without asking for 5 min"; "Stop asking for 5 min"; "Delete and turn off warnings for 5 min"; "Skip this question for 5 min"; "Delete all without asking (5 min)". Shown as a quiet link so the plain Delete stays the main answer.
After a delete, variants: `"{name}" deleted` + "Undo" (chosen: past tense of the same verb, the name again); "Deleted. Undo?"; ""{name}" is gone"; ""{name}" removed from the vault".
Mode line, variants: "Deleting without asking, {m:ss} left" + "Ask again" (chosen: names the state in the words of the button that started it); "Warnings off for {m:ss}"; "Quick delete on, {m:ss} left"; "No confirmations for {m:ss}". Button: "Ask again" (chosen) over "Turn off", "Stop", "Ask before deleting".

## Settings: site icons (0.14.0)

Request: items should show the favicons of their own sites, taken from the sites, cached per user, in the best quality available.

Meanings, picked:
1. What the switch does: the icons in the list come from the sites themselves.
2. The cost: each site, and the network on the way, sees this Mac ask, so the list of sites leaks to them.
3. What never goes out: logins and passwords.
4. Off cleans up: the saved icons are deleted.
Dropped: how the best icon is chosen (SVG, manifest; the user sees the result); refresh periods; where the cache lives; "no cookies" (true, but adds no decision).

Label, variants: "Show site icons" (chosen: the owner's words, says what appears); "Site icons"; "Load icons from sites"; "Fetch favicons"; "Icons from websites"; "Download site icons"; "Show website logos"; "Use site favicons"; "Icons for items"; "Get icons from each site".
Note, variants:
- "Each icon is loaded from its own site, so that site and your network can see this Mac visit it. Logins and passwords are never sent. Turning this off deletes the saved icons." (chosen: meanings 2, 3 and 4, one sentence each)
- "Icons come straight from each site. The site learns that this Mac asked; nothing from the vault goes with it."
- "KeyBook asks each site for its icon once a month. Turn this off to keep your list of sites to yourself."
- "Sites and your DNS provider see a request for each icon. Off: no requests, saved icons deleted."

## Settings: language (0.15.0)

Request: English as the base, a language choice in Settings, the main languages, each with its country flag; flags as square SVGs from a GitHub project under a permissive license, served from logos.marketmaker.cc.

Meanings, picked:
1. Where to change it: one field, "Language", at the top of Settings.
2. Find your language whatever is on screen: each option is written in its own language and script, with its flag.
3. The app is in your language from the first start: it follows the macOS language order, English when none fits.
Dropped: a note that the choice is saved (expected; it simply stays); "restart needed" (false, the switch is live); a "System language" option (the first start already follows macOS, one more option adds a decision for nothing); translator credits; a line on Touch ID still being in English (in the changelog, not in the UI).

Label, variants: "Language" (chosen: the word every OS uses for this, short, no qualifier needed in a Settings sheet); "Interface language"; "App language"; "Display language"; "Language of KeyBook"; "Language and region"; "UI language"; "Show KeyBook in"; "Menus and buttons in"; "Your language".
Option names, variants: native name only ("Deutsch", "日本語") (chosen: a reader lost in a foreign UI scans for their own word); English name ("German"); both ("Deutsch (German)"); code ("DE"). Portuguese is "Português" with the Brazilian flag, because the text is Brazilian Portuguese.

Translation rules kept in every language: the same verb on a button and on the message after it (Delete / deleted, Export / exported); German "du", French "vous", Spanish, Italian and Brazilian Portuguese informal, Turkish polite; straight quotes in European languages and Korean, 「」 in Japanese, “” in Chinese, never « »; French no-break space before : ; ? ! and a narrow one in 7 776; Russian without ё.
Fixes found while translating:
- "Basic" symbols note: "the symbols above the digit keys" is true only on a US layout, so every language other than English says "on a US keyboard".
- The EFF word list note says the words are English, so nobody expects a passphrase in their own language.
- Search placeholder, measured against the 205 px field: Russian, Ukrainian, German, Spanish and Japanese were cut. Chosen shorter forms keep all four fields (name, site, user, folder) and drop the verb where needed: "Поиск: имя, сайт, логин, папка" (180 px), "Пошук: назва, сайт, логін, папка" (189), "Name, Website, Nutzer, Ordner" (179), "Nombre, sitio, usuario, carpeta" (175), "名前、サイト、ユーザ、フォルダ" (195). Rejected: shorter forms that drop "folder" ("Buscar: nombre, sitio, usuario", "名前、サイト、ユーザで検索").
- Japanese "Webサイト" turned into "WEBサイト" under the uppercase field labels; "ウェブサイト" instead.

## Sidebar footer: icons instead of words (0.15.1)

The owner asked for three icon buttons in one row instead of three stacked text buttons. No new words: the existing labels (nav.import, nav.export, nav.settings, with the ellipsis that says a sheet opens) became the tooltips and the accessible names, so all 12 translations still apply.
- Meaning to keep: which button brings data in, which sends it out, which opens settings. The icons carry it: arrow down into a tray (in), arrow up out of a tray (out), gear (settings, as across macOS).
- Rejected: a cloud with arrows (says sync, which the app does not do), a sliders icon for Settings (less familiar on the Mac than the gear), text under the icons (does not fit three in a 205 px sidebar in de or ru).

## Settings: how often KeyBook asks (0.17.0, 2026-12-22)

Request: the password and the fingerprint are asked far too often; give levels to choose from, like the modes of Claude Code (manual, auto).

Meanings, picked:
1. What each mode asks for, and how often: this is the whole choice, so it is the note under each name.
2. Auto remembers per secret and per program: another secret, or another program, asks again.
3. How to end it at once: a restart or Lock, in every program.
4. What always asks, whatever the mode: export and the recovery key.
Dropped: the background process (README only: the user never meets it), "24 hours from the confirmation, not extended by use" (README), signatures and program detection, "less secure" warnings (the notes state the cost by saying what is asked), a "recommended" badge (the owner of the vault decides).

Section label, variants: How often to ask; Protection mode; Protection; When to ask; When KeyBook asks; Confirmations; Asking for password and fingerprint; Password and fingerprint; Security level; Ask me; How strict.
Chosen: "How often KeyBook asks", it names what changes for the user; "protection" and "security level" make every step down sound like a mistake and do not say what happens.

Mode names, variants: Manual / Strict / Always ask / Every time; Balanced / Standard / Daily / Normal; Auto / Relaxed / Easy / Remember; Custom / Own / Your own. Chosen: Manual, Balanced, Auto, Custom. Manual and Auto are the owner's words and known from Claude Code; Balanced says it sits between them.

Notes, variants for Auto:
- "Password once a day, fingerprint once a day for each secret and program." (chosen: same shape as the other notes, so the modes compare line by line)
- "KeyBook remembers a confirmed secret for 24 hours, for the same program."
- "Fewest questions: one password a day, one fingerprint per secret."
Without a password (key in the Keychain) the notes name the fingerprint only, and Manual and Balanced become one row, because they differ only in the password.

Note under the list, variants:
- "After a restart or Lock (⌘L), KeyBook asks again in every program. Export and the recovery key always need the fingerprint." (chosen: meanings 3 and 4)
- "Lock (⌘L) or restart to make KeyBook forget. Some actions always ask."

Lock screen with the password already given elsewhere: the existing fingerprint screen, plus the link "Use the password" (over "Enter password instead", "Type the password", "Other way to unlock").

## Settings: automatic backups (0.18.0, 2026-12-22)

Request: think about backups in Cloudflare or somewhere else. The owner chose both: a bucket (own R2 or any S3) and a folder, each on its own.

Meanings, picked:
1. KeyBook makes the copies itself, after changes. This is the news; "Save a backup copy…" stays for a copy by hand.
2. Two places to choose from, named by what people already have: a drive or a synced folder, a bucket.
3. Only the recovery key opens a copy. So it is asked once, at the first place: a copy without the key is worth nothing, and the day the Mac is lost is too late to find out.
4. What to keep outside KeyBook: the recovery key, and for a bucket the sign-in to the storage account. A login that is only in the lost vault cannot open the storage that holds the vault.
5. Is it working: when the last copy was made, what went wrong, and a sign in the main window after 7 days without one.
Dropped: the schedule (10 minutes, once an hour, 5 days) and how long copies are kept (README; no choice depends on it), the signature format and the encryption (the note under the section already says "still encrypted, and no key"), "safe", "secure" and "automatic" as praise, a guide to creating a bucket (README; it differs per storage), a percentage (one small file).

Intro, variants:
- "KeyBook can back up by itself after your changes. Choose where." (chosen: meaning 1, then what to do; shown only while no place is on)
- "KeyBook can copy the vault by itself after each change." (false: changes are gathered, at most one copy an hour)
- "Automatic backups"
- "Back up without thinking about it."
- "Never lose your vault."
- "Turn on a place, and KeyBook keeps a fresh copy there."
- "Your vault, copied after every change."
- "Choose where KeyBook puts its copies."
- "KeyBook keeps copies up to date in the places you choose."
- "A lost Mac should not mean lost passwords."
- "Set it once. KeyBook makes the copies."

Names of the places, variants: Folder / Folder on this Mac / Drive or folder / Local copy; Cloud bucket / Bucket / S3 storage / Cloud / Object storage. Chosen: "Folder" and "Cloud bucket". "Cloud" alone would also mean Dropbox and iCloud, which go under Folder; "S3 storage" is known to fewer people, so it is in the note with the names of the services.

Why the recovery key is asked, variants:
- "Only your recovery key opens a backup. Enter it once to make sure you have it." (chosen: the reason, then the action)
- "Enter your recovery key to turn on backups." (no reason, reads like one more password)
- "Do you still have your recovery key?"
- "Without the recovery key a backup is useless. Prove that you have it."

What to keep outside, variants for a bucket:
- "Keep the recovery key and the sign-in to your storage account (password and 2FA backup codes) outside KeyBook. If you lose this Mac, you need both." (chosen: names the exact things and the moment they are needed; the only line of the form in the main text colour)
- "Do not keep the Cloudflare password only in KeyBook."
- "Print the recovery key and the backup codes."
- "Remember: a login inside the vault cannot open the storage of the vault."

Late backup in the sidebar, variants:
- "No backup for 12 days" with the name of the place under it (chosen: the fact and which place; a click opens the section)
- "Backup overdue"; "Backups are not working"; "Last backup: 12 days ago"; "Your backup is 12 days old"; "Check your backup"; "Backup problem"; "Bucket: no copy for 12 days"; "KeyBook could not back up"; "Backup needs attention"

Buttons: "Turn on…" and "Turn off" (over "Enable", "Set up", "Connect", "Add a place"); messages after them: "The first copy is made and checked." and "Turned off. The copies already made stay where they are." The second one answers the question people have after turning it off. "Back up now" is followed by "Everything is backed up."
"Access key ID" and "Secret access key" stay English in every language: the storages show these words, and people look for them there.

Errors: what is wrong, and what to do where it is not obvious ("The folder … is not there; is the drive connected?"). An answer of the storage keeps the storage's own reason, because its help pages are searched by it.
