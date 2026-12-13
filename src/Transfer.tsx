import { For, Show } from 'solid-js';

export interface Source { id: string; name: string; how: string }

export const SOURCES: Source[] = [
  { id: 'chrome', name: 'Chrome, Edge, Brave', how: 'Settings, Passwords, Export passwords (a .csv file).' },
  { id: 'firefox', name: 'Firefox', how: 'about:logins, the ... menu, Export passwords (a .csv file).' },
  { id: 'safari', name: 'Safari and macOS Passwords', how: 'Passwords app, File, Export All Passwords (a .csv file).' },
  { id: '1password', name: '1Password', how: 'File, Export, choose CSV.' },
  { id: 'bitwarden', name: 'Bitwarden', how: 'Tools, Export vault, format .csv or .json (not encrypted).' },
  { id: 'lastpass', name: 'LastPass', how: 'Account options, Advanced, Export (a .csv file).' },
  { id: 'keepass', name: 'KeePass', how: 'File, Export, KeePass CSV.' },
  { id: 'authenticator', name: 'Authenticator extension', how: 'Export in the extension: a .txt file with otpauth:// links.' },
  { id: 'google', name: 'Google Authenticator', how: 'Export accounts, save the otpauth-migration:// link in a .txt file.' },
  { id: 'aegis', name: 'Aegis', how: 'Settings, Export, plain-text JSON (not encrypted).' },
  { id: 'other', name: 'Any other CSV', how: 'A .csv with name, url, username and password columns.' },
];

export interface Format { id: string; name: string; file: string; note: string }

export const FORMATS: Format[] = [
  { id: 'csv', name: 'CSV for browsers', file: 'keybook-passwords.csv', note: 'Chrome, Edge, Brave, Firefox and most other tools import it. Logins only.' },
  { id: 'bitwarden-csv', name: 'Bitwarden CSV', file: 'keybook-bitwarden.csv', note: 'Logins, secure notes, folders, favorites and 2FA secrets.' },
  { id: 'json', name: 'KeyBook JSON', file: 'keybook-vault.json', note: 'Everything, in KeyBook\u2019s own format.' },
  { id: 'otpauth', name: '2FA links (.txt)', file: 'keybook-2fa.txt', note: 'One otpauth:// link per line, for any authenticator app.' },
];

export function Transfer(p: {
  mode: 'import' | 'export';
  busy: boolean;
  onImport: (s: Source) => void;
  onExport: (f: Format) => void;
  onClose: () => void;
}) {
  return (
    <div class="scrim" onClick={p.onClose}>
      <div class="sheet" role="dialog" aria-label={p.mode === 'import' ? 'Import' : 'Export'} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-h">
          <h2>{p.mode === 'import' ? 'Import from' : 'Export as'}</h2>
          <button class="mini" onClick={p.onClose}>Close</button>
        </div>
        <Show when={p.mode === 'import'}>
          <div class="sheet-list">
            <For each={SOURCES}>
              {(s) => (
                <button class="opt" disabled={p.busy} onClick={() => p.onImport(s)}>
                  <span class="opt-n">{s.name}</span>
                  <span class="opt-d">{s.how}</span>
                </button>
              )}
            </For>
          </div>
          <div class="sheet-note">Pick a source, then the exported file. Delete the file afterwards: it holds your passwords in plain text.</div>
        </Show>
        <Show when={p.mode === 'export'}>
          <div class="sheet-list">
            <For each={FORMATS}>
              {(f) => (
                <button class="opt" disabled={p.busy} onClick={() => p.onExport(f)}>
                  <span class="opt-n">{f.name}</span>
                  <span class="opt-d">{f.note}</span>
                </button>
              )}
            </For>
          </div>
          <div class="sheet-note warn">The file is plain text: anyone who gets it reads every password. Touch ID confirms the export. Delete the file when you are done.</div>
        </Show>
      </div>
    </div>
  );
}
