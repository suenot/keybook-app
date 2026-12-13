# keybook-app

KeyBook for macOS: view and manage passwords and secrets. Tauri 2 + SolidJS (Bun). The vault logic is [keybook-core](../../backend/keybook-core) (age encryption through [fnox](https://github.com/jdx/fnox), private key in the macOS Keychain). fnox ships inside the app as a sidecar.

## Run

```sh
bun install
bun run app:dev      # fetches the pinned fnox, syncs the theme, opens the app
bun run app:build    # release .app in src-tauri/target/release/bundle/macos
```

## Notes

- Theme comes from themes.marketmaker.cc (`scripts/sync-theme.ts`, generated file, not committed).
- Logo: `public/logo.svg` (source of truth: `project-logos/keybook/logo.svg`); icons are drawn by `scripts/make-icons.py`.
- The first launch asks for access to the Keychain item `cc.marketmaker.keybook`; choose Always Allow.
- LastPass CSV import runs in Rust; the UI only receives counters.
