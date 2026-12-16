import { For, Show, createSignal } from 'solid-js';
import type { KeyStore } from './api';
import { iconsOn, setIconsOn } from './icons';
import { Input, Switch } from './ui';

type Kind = KeyStore['kind'];

/** "/Users/name/..." as "~/...", the way people read their own paths. */
const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+\//, '~/');

/** Shortest password for the key file; keybook-core identity::MIN_PASSWORD checks it again. */
const MIN = 12;

const PLACES: { kind: Kind; name: string; note: string }[] = [
  { kind: 'keychain', name: 'macOS Keychain', note: 'macOS guards the key: other apps have to ask you first. After each KeyBook update, macOS asks once more.' },
  { kind: 'file', name: 'A file locked with a password', note: 'macOS stops asking. The key is encrypted with your password, so the file alone opens nothing. KeyBook asks for the password when it opens.' },
];

/** null when the new password is fine, else what to fix. */
const checkNew = (a: string, b: string) => ([...a].length < MIN ? `Use at least ${MIN} characters.` : a !== b ? 'The two passwords differ.' : null);

export function Settings(p: {
  store: KeyStore | null;
  busy: boolean;
  /** Resolves null when done, else the error to show. */
  onMove: (to: Kind, password?: string) => Promise<string | null>;
  onChangePassword: (current: string, next: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const current = () => p.store?.kind;
  /** The unlocked key file of 0.10.0: it gets a password before anything else. */
  const plain = () => !!p.store && p.store.kind === 'file' && !p.store.locked && !p.store.fixed;
  const [form, setForm] = createSignal<'set' | 'change' | null>(null);
  const mode = () => (plain() ? 'set' : form());
  const [a, setA] = createSignal('');
  const [b, setB] = createSignal('');
  const [cur, setCur] = createSignal('');
  const [err, setErr] = createSignal('');
  /** What is running now, shown under a progress bar; '' when idle. */
  const [work, setWork] = createSignal('');
  const reset = () => {
    setForm(null);
    setA('');
    setB('');
    setCur('');
    setErr('');
  };

  const pick = async (k: Kind) => {
    if (current() === k) return;
    setErr('');
    if (k === 'file') return setForm('set');
    reset();
    setWork('Moving the key to the Keychain…');
    const e = await p.onMove(k);
    setWork('');
    if (e) setErr(e);
  };

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    if (p.busy) return;
    const bad = checkNew(a(), b());
    if (bad) return setErr(bad);
    if (mode() === 'change' && !cur()) return setErr('Enter the current password.');
    setErr('');
    setWork(mode() === 'change' ? 'Changing the password…' : plain() ? 'Locking the key file…' : 'Moving the key to a locked file…');
    const e = mode() === 'change' ? await p.onChangePassword(cur(), a()) : await p.onMove('file', a());
    setWork('');
    if (e) setErr(e);
    else reset();
  };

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
                onClick={() => pick(o.kind)}
              >
                <span class="opt-dot" />
                <span class="opt-t">
                  <span class="opt-n">{o.name}</span>
                  <span class="opt-d">{o.note}</span>
                  <Show when={o.kind === 'file' && p.store}>
                    {(s) => <span class="opt-d mono">{tilde(s().kind === 'file' ? (s().path ?? s().file) : s().file)}</span>}
                  </Show>
                </span>
              </button>
            )}
          </For>
        </div>
        <Show when={work()}>
          <div class="meter sheet-work" aria-live="polite">
            <div class="meter-bar busy"><i /></div>
            <span class="meter-t">{work()}</span>
          </div>
        </Show>
        <Show when={p.store?.kind === 'file' && p.store.locked && !mode() && !work()}>
          <div class="sheet-acts">
            <button class="mini" disabled={p.busy} onClick={() => setForm('change')}>Change password…</button>
          </div>
        </Show>
        <Show when={!mode() && !work() && err()}>
          <p class="sheet-err" role="alert">{err()}</p>
        </Show>
        <Show when={mode() && !work()}>
          <form class="sheet-form" onSubmit={submit}>
            <Show when={plain()}>
              <p class="sheet-warn">The key file is not encrypted yet. Choose a password to lock it.</p>
            </Show>
            <Show when={mode() === 'change'}>
              <Input label="Current password" type="password" value={cur()} onChange={setCur} autofocus />
            </Show>
            <Input label={mode() === 'change' ? 'New password' : 'Password'} type="password" value={a()} onChange={setA} autofocus={mode() === 'set'} />
            <Input label="Repeat password" type="password" value={b()} onChange={setB} />
            <p class="opt-d">At least {MIN} characters. If you forget this password, only your recovery key opens the vault.</p>
            <Show when={err()}>
              <p class="sheet-err" role="alert">{err()}</p>
            </Show>
            <div class="sheet-acts end">
              <Show when={!plain()}>
                <button type="button" class="ghost" disabled={p.busy} onClick={reset}>Cancel</button>
              </Show>
              <button type="submit" class="primary" disabled={p.busy || !a() || !b()}>
                {mode() === 'change' ? 'Change password' : plain() ? 'Lock the file' : 'Move key to file'}
              </button>
            </div>
          </form>
        </Show>
        <div class="sheet-note">
          <Show when={!p.store?.fixed} fallback={<>KEYBOOK_IDENTITY_FILE is set, so the key stays in that file.</>}>
            Moving copies the key, checks the copy, then removes the old one. Your items stay as they are.
          </Show>
        </div>
        <div class="sheet-sec">
          <Switch label="Show site icons" checked={iconsOn()} onChange={(v) => void setIconsOn(v)} />
          <p class="opt-d">
            Each icon is loaded from its own site, so that site and your network can see this Mac visit it. Logins and
            passwords are never sent. Turning this off deletes the saved icons.
          </p>
        </div>
      </div>
    </div>
  );
}
