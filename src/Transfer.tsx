import { For, Show } from 'solid-js';
import { t } from './i18n';

export const SOURCES = ['chrome', 'firefox', 'safari', '1password', 'bitwarden', 'lastpass', 'keepass', 'authenticator', 'google', 'aegis', 'other'] as const;
export type Source = (typeof SOURCES)[number];

export interface Format { id: 'csv' | 'bitwarden-csv' | 'json' | 'otpauth'; file: string }

export const FORMATS: Format[] = [
  { id: 'csv', file: 'keybook-passwords.csv' },
  { id: 'bitwarden-csv', file: 'keybook-bitwarden.csv' },
  { id: 'json', file: 'keybook-vault.json' },
  { id: 'otpauth', file: 'keybook-2fa.txt' },
];

export function Transfer(p: {
  mode: 'import' | 'export';
  busy: boolean;
  onImport: (s: Source) => void;
  onExport: (f: Format) => void;
  onClose: () => void;
}) {
  const w = () => t().transfer;
  return (
    <div class="scrim" onClick={p.onClose}>
      <div class="sheet" role="dialog" aria-label={p.mode === 'import' ? w().import : w().export} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-h">
          <h2>{p.mode === 'import' ? w().importFrom : w().exportAs}</h2>
          <button class="mini" onClick={p.onClose}>{t().common.close}</button>
        </div>
        <Show when={p.mode === 'import'}>
          <div class="sheet-list">
            <For each={SOURCES}>
              {(s) => (
                <button class="opt" disabled={p.busy} onClick={() => p.onImport(s)}>
                  <span class="opt-n">{w().sources[s].name}</span>
                  <span class="opt-d">{w().sources[s].how}</span>
                </button>
              )}
            </For>
          </div>
          <div class="sheet-note">{w().importNote}</div>
        </Show>
        <Show when={p.mode === 'export'}>
          <div class="sheet-list">
            <For each={FORMATS}>
              {(f) => (
                <button class="opt" disabled={p.busy} onClick={() => p.onExport(f)}>
                  <span class="opt-n">{w().formats[f.id].name}</span>
                  <span class="opt-d">{w().formats[f.id].note}</span>
                </button>
              )}
            </For>
          </div>
          <div class="sheet-note warn">{w().exportNote}</div>
        </Show>
      </div>
    </div>
  );
}
