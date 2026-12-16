import { For, Show } from 'solid-js';
import type { KeyStore } from './api';

type Kind = KeyStore['kind'];

/** "/Users/name/..." as "~/...", the way people read their own paths. */
const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+\//, '~/');

const PLACES: { kind: Kind; name: string; note: string }[] = [
  { kind: 'keychain', name: 'macOS Keychain', note: 'macOS guards the key: other apps have to ask you first. After each KeyBook update, macOS asks once more.' },
  { kind: 'file', name: 'A file on this Mac', note: 'macOS stops asking. Any app you run can read the file; FileVault protects it while the Mac is off.' },
];

export function Settings(p: { store: KeyStore | null; busy: boolean; onMove: (to: Kind) => void; onClose: () => void }) {
  const current = () => p.store?.kind;
  return (
    <div class="scrim" onClick={p.onClose}>
      <div class="sheet" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-h">
          <h2>Settings</h2>
          <button class="mini" onClick={p.onClose}>Close</button>
        </div>
        <div class="sheet-sub" id="key-place">Keep the vault key in</div>
        <div class="sheet-list" role="radiogroup" aria-labelledby="key-place">
          <For each={PLACES}>
            {(o) => (
              <button
                class="opt pick"
                classList={{ on: current() === o.kind }}
                role="radio"
                aria-checked={current() === o.kind}
                disabled={!p.store || p.busy || p.store.fixed}
                onClick={() => current() !== o.kind && p.onMove(o.kind)}
              >
                <span class="opt-dot" />
                <span class="opt-t">
                  <span class="opt-n">{o.name}</span>
                  <span class="opt-d">{o.note}</span>
                  <Show when={o.kind === 'file' && p.store}>
                    {(s) => <span class="opt-d mono">{tilde(s().path ?? s().file)}</span>}
                  </Show>
                </span>
              </button>
            )}
          </For>
        </div>
        <div class="sheet-note">
          <Show when={!p.store?.fixed} fallback={<>KEYBOOK_IDENTITY_FILE is set, so the key stays in that file.</>}>
            Moving copies the key, checks the copy, then removes the old one. Your items stay as they are. Touch ID confirms a move to a file.
          </Show>
        </div>
      </div>
    </div>
  );
}
