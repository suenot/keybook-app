import { For, Show, createSignal } from 'solid-js';
import type { BackupPlace, BackupReports, KeyStore, Policy } from './api';
import { Backups } from './Backups';
import { iconsOn, setIconsOn } from './icons';
import { LANGS, flagUrl, lang, setLang, t, type Lang } from './i18n';
import { tilde } from './path';
import { Protection } from './Protection';
import { Input, Select, Switch } from './ui';

type Kind = KeyStore['kind'];

/** Shortest password for the key file; keybook-core identity::MIN_PASSWORD checks it again. */
export const MIN = 12;

const PLACES: Kind[] = ['keychain', 'file'];
const placeName = (k: Kind) => (k === 'file' ? t().settings.file : t().settings.keychain);
const placeNote = (k: Kind) => (k === 'file' ? t().settings.fileNote : t().settings.keychainNote);
const languages = () => LANGS.map((l) => ({ value: l.id, label: l.name, icon: flagUrl(l.flag) }));

/** null when the new password is fine, else what to fix. */
export const checkNew = (a: string, b: string) => ([...a].length < MIN ? t().settings.tooShort(MIN) : a !== b ? t().settings.differ : null);

export function Settings(p: {
  store: KeyStore | null;
  /** How often KeyBook asks; null while it loads and where it cannot be chosen. */
  policy: Policy | null;
  /** The automatic backups; null while they load and where there are none. */
  backups: BackupReports | null;
  busy: boolean;
  onProtect: (policy: Policy, password?: string) => Promise<void>;
  /** Resolves null when done, else the error to show. */
  onMove: (to: Kind, password?: string) => Promise<string | null>;
  onChangePassword: (current: string, next: string) => Promise<string | null>;
  onSetBackup: (place: BackupPlace, recovery?: string, password?: string) => Promise<void>;
  /** Copies the vault to the places that are on; null when done, else the error. */
  onBackUpNow: () => Promise<string | null>;
  /** Saves a backup copy; null when done or cancelled, else the error. */
  onBackup: () => Promise<string | null>;
  /** The recovery key after the fingerprint, or the error. */
  onShowKey: () => Promise<{ key?: string; err?: string }>;
  onCopyKey: (key: string) => void;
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
  /** The recovery key while shown; '' when hidden. Gone when Settings closes. */
  const [rk, setRk] = createSignal('');
  const [saving, setSaving] = createSignal(false);
  const [bErr, setBErr] = createSignal('');
  const backup = async (make: () => Promise<string | null>) => {
    setBErr('');
    setSaving(true);
    const e = await make();
    setSaving(false);
    if (e) setBErr(e);
  };
  const showKey = async () => {
    setBErr('');
    const r = await p.onShowKey();
    if (r.err) setBErr(r.err);
    else setRk(r.key ?? '');
  };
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
    setWork(t().settings.toKeychain);
    const e = await p.onMove(k);
    setWork('');
    if (e) setErr(e);
  };

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    if (p.busy) return;
    const bad = checkNew(a(), b());
    if (bad) return setErr(bad);
    if (mode() === 'change' && !cur()) return setErr(t().settings.enterCurrent);
    setErr('');
    setWork(mode() === 'change' ? t().settings.changing : plain() ? t().settings.locking : t().settings.toFile);
    const e = mode() === 'change' ? await p.onChangePassword(cur(), a()) : await p.onMove('file', a());
    setWork('');
    if (e) setErr(e);
    else reset();
  };

  return (
    <div class="scrim" onClick={p.onClose}>
      <div class="sheet" role="dialog" aria-label={t().settings.title} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-h">
          <h2>{t().settings.title}</h2>
          <button class="mini" onClick={p.onClose}>{t().common.close}</button>
        </div>
        <div class="sheet-body">
          <div class="sheet-lang">
            <Select label={t().settings.language} options={languages()} value={lang()} onChange={(v) => void setLang(v as Lang)} />
          </div>
          <Show when={p.store && p.policy}>
            {(policy) => <Protection policy={policy()} password={!!p.store?.locked} busy={p.busy} onChange={p.onProtect} />}
          </Show>
          <div class="sheet-sub" id="key-place">{t().settings.keyIn}</div>
          <div class="sheet-list" role="radiogroup" aria-labelledby="key-place">
            <For each={PLACES}>
              {(o) => (
                <button
                  class="opt pick"
                  classList={{ on: current() === o }}
                  role="radio"
                  aria-checked={current() === o}
                  disabled={!p.store || p.busy || p.store.fixed}
                  onClick={() => pick(o)}
                >
                  <span class="opt-dot" />
                  <span class="opt-t">
                    <span class="opt-n">{placeName(o)}</span>
                    <span class="opt-d">{placeNote(o)}</span>
                    <Show when={o === 'file' && p.store}>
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
              <button class="mini" disabled={p.busy} onClick={() => setForm('change')}>{t().settings.changeMenu}</button>
            </div>
          </Show>
          <Show when={!mode() && !work() && err()}>
            <p class="sheet-err" role="alert">{err()}</p>
          </Show>
          <Show when={mode() && !work()}>
            <form class="sheet-form" onSubmit={submit}>
              <Show when={plain()}>
                <p class="sheet-warn">{t().settings.plain}</p>
              </Show>
              <Show when={mode() === 'change'}>
                <Input label={t().settings.current} type="password" value={cur()} onChange={setCur} autofocus />
              </Show>
              <Input label={mode() === 'change' ? t().settings.newPassword : t().settings.password} type="password" value={a()} onChange={setA} autofocus={mode() === 'set'} />
              <Input label={t().settings.repeat} type="password" value={b()} onChange={setB} />
              <p class="opt-d">{t().settings.rule(MIN)}</p>
              <Show when={err()}>
                <p class="sheet-err" role="alert">{err()}</p>
              </Show>
              <div class="sheet-acts end">
                <Show when={!plain()}>
                  <button type="button" class="ghost" disabled={p.busy} onClick={reset}>{t().common.cancel}</button>
                </Show>
                <button type="submit" class="primary" disabled={p.busy || !a() || !b()}>
                  {mode() === 'change' ? t().settings.change : plain() ? t().settings.lock : t().settings.move}
                </button>
              </div>
            </form>
          </Show>
          <div class="sheet-note">
            <Show when={!p.store?.fixed} fallback={<>{t().settings.fixed}</>}>
              {t().settings.moveNote}
            </Show>
          </div>
          <div class="sheet-sec" id="backups">
            <div class="sheet-sub flat">{t().settings.backup}</div>
            <Show when={p.backups}>
              {(reports) => <Backups reports={reports()} busy={p.busy || saving()} onChange={p.onSetBackup} />}
            </Show>
            <div class="sheet-acts">
              <Show when={p.backups?.folder || p.backups?.bucket}>
                <button class="mini" disabled={p.busy || saving()} onClick={() => void backup(p.onBackUpNow)}>{t().backups.now}</button>
              </Show>
              <button class="mini" disabled={p.busy || saving()} onClick={() => void backup(p.onBackup)}>{t().settings.backupSave}</button>
              <Show when={!rk()} fallback={<button class="mini" onClick={() => setRk('')}>{t().common.hide}</button>}>
                <button class="mini" disabled={p.busy || saving()} onClick={showKey}>{t().settings.showKey}</button>
              </Show>
            </div>
            <Show when={saving()}>
              <div class="meter sheet-work" aria-live="polite">
                <div class="meter-bar busy"><i /></div>
                <span class="meter-t">{t().settings.savingBackup}</span>
              </div>
            </Show>
            <p class="opt-d">{t().settings.backupNote}</p>
            <Show when={rk()}>
              <pre class="rk">{rk()}</pre>
              <div class="sheet-acts">
                <button class="mini" onClick={() => p.onCopyKey(rk())}>{t().common.copy}</button>
              </div>
              <p class="sheet-warn">{t().settings.keyNote}</p>
            </Show>
            <Show when={bErr()}>
              <p class="sheet-err" role="alert">{bErr()}</p>
            </Show>
          </div>
          <div class="sheet-sec">
            <Switch label={t().settings.icons} checked={iconsOn()} onChange={(v) => void setIconsOn(v)} />
            <p class="opt-d">{t().settings.iconsNote}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
