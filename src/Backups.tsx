import { Show, createSignal } from 'solid-js';
import { api, type BackupPlace, type BackupReport, type BackupReports } from './api';
import { errText, lang, t } from './i18n';
import en from './i18n/en';
import { tilde } from './path';
import { Input, TextArea } from './ui';

type What = 'folder' | 'bucket';
/** A change of one place that is not done yet. */
interface Change { what: What; off?: boolean; path?: string }

/** The storages call the two halves of a key so in every language. */
const KEY_ID = 'Access key ID';
const SECRET = 'Secret access key';

const when = (us: number) => new Date(us / 1000).toLocaleString(lang(), { dateStyle: 'medium', timeStyle: 'short' });

/** Where KeyBook copies the vault by itself, and how the last copies went. */
export function Backups(p: {
  reports: BackupReports;
  busy: boolean;
  /** Rejects with the backend's error. */
  onChange: (place: BackupPlace, recovery?: string, password?: string) => Promise<void>;
}) {
  const [change, setChange] = createSignal<Change | null>(null);
  /** The first place: the recovery key shows that the copies can be opened at all. */
  const [prove, setProve] = createSignal(false);
  /** This Mac has no fingerprint sensor to confirm the change. */
  const [confirm, setConfirm] = createSignal(false);
  const [working, setWorking] = createSignal(false);
  const [err, setErr] = createSignal('');
  const [address, setAddress] = createSignal('');
  const [keyId, setKeyId] = createSignal('');
  const [secret, setSecret] = createSignal('');
  const [rk, setRk] = createSignal('');
  const [pw, setPw] = createSignal('');

  const off = () => p.busy || working();
  const none = () => !p.reports.folder && !p.reports.bucket;
  const newBucket = () => change()?.what === 'bucket' && !change()?.off;
  const asking = () => !!change() && !working() && (newBucket() || prove() || confirm());
  const ready = () => (!newBucket() || (address().trim() && keyId().trim() && secret().trim())) && (!prove() || rk().trim()) && (!confirm() || pw());

  const reset = () => {
    setChange(null);
    setProve(false);
    setConfirm(false);
    for (const clear of [setErr, setAddress, setKeyId, setSecret, setRk, setPw]) clear('');
  };
  const place = (c: Change): BackupPlace => {
    if (c.what === 'folder') return { folder: c.off ? null : (c.path ?? null) };
    return { bucket: c.off ? null : { address: address().trim(), key_id: keyId().trim(), secret: secret().trim(), name: t().backups.entry } };
  };
  const apply = async (c: Change) => {
    setErr('');
    setChange(c);
    setWorking(true);
    try {
      await p.onChange(place(c), prove() ? rk().trim() : undefined, confirm() ? pw() : undefined);
      reset();
    } catch (e) {
      if (String(e) === en.errors.recoveryNeeded) setProve(true);
      else if (String(e) === en.errors.needsPassword) setConfirm(true);
      else setErr(errText(e));
      setPw('');
    }
    setWorking(false);
  };
  const turnOn = async (what: What) => {
    reset();
    const path = what === 'folder' ? await api.pickFolder() : null;
    if (what === 'folder' && !path) return;
    setProve(none());
    if (what === 'folder' && !none()) return apply({ what, path: path! });
    setChange({ what, path: path ?? undefined });
  };
  const turnOff = (what: What) => {
    reset();
    void apply({ what, off: true });
  };
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const c = change();
    if (c && ready() && !off()) void apply(c);
  };

  const Place = (r: { what: What; name: string; note: string }) => (
    <div class="place" role="group" aria-label={r.name}>
      <span class="opt-t">
        <span class="opt-n">{r.name}</span>
        <Show when={p.reports[r.what]} fallback={<span class="opt-d">{r.note}</span>}>
          {(b) => <Report {...b()} />}
        </Show>
      </span>
      <Show when={p.reports[r.what]} fallback={<button class="mini" disabled={off()} onClick={() => void turnOn(r.what)}>{t().backups.on}</button>}>
        <button class="mini" disabled={off()} onClick={() => turnOff(r.what)}>{t().backups.off}</button>
      </Show>
    </div>
  );

  return (
    <>
      <Show when={none()}><p class="opt-d">{t().backups.intro}</p></Show>
      <div class="places">
        <Place what="folder" name={t().backups.folder} note={t().backups.folderNote} />
        <Place what="bucket" name={t().backups.bucket} note={t().backups.bucketNote} />
      </div>
      <Show when={asking()}>
        <form class="sheet-form" onSubmit={submit}>
          <Show when={newBucket()}>
            <Input label={t().backups.address} placeholder="https://…r2.cloudflarestorage.com/keybook" mono value={address()} onChange={setAddress} autofocus />
            <Input label={KEY_ID} mono value={keyId()} onChange={setKeyId} />
            <Input label={SECRET} type="password" value={secret()} onChange={setSecret} />
            <p class="opt-d">{t().backups.rights}</p>
          </Show>
          <Show when={change()?.path}>{(path) => <p class="opt-d mono">{tilde(path())}</p>}</Show>
          <Show when={prove()}>
            <TextArea class="rk-in" label={t().recover.keyLabel} value={rk()} onChange={setRk} rows={2} mono autofocus={!newBucket()} />
            <p class="opt-d">{t().backups.prove}</p>
            <p class="opt-d strong">{newBucket() ? t().backups.keepBucket : t().backups.keepFolder}</p>
          </Show>
          <Show when={confirm()}>
            <p class="opt-d">{t().protect.confirm}</p>
            <Input aria-label={t().lock.passwordLabel} type="password" value={pw()} onChange={setPw} autofocus />
          </Show>
          <Show when={err()}>
            <p class="sheet-err" role="alert">{err()}</p>
          </Show>
          <div class="sheet-acts end">
            <button type="button" class="ghost" disabled={off()} onClick={reset}>{t().common.cancel}</button>
            <button type="submit" class="primary" disabled={off() || !ready()}>{change()?.off ? t().backups.off : t().backups.turnOn}</button>
          </div>
        </form>
      </Show>
      <Show when={working() && !change()?.off}>
        <div class="meter sheet-work" aria-live="polite">
          <div class="meter-bar busy"><i /></div>
          <span class="meter-t">{t().backups.first}</span>
        </div>
      </Show>
      <Show when={err() && !asking()}>
        <p class="sheet-err" role="alert">{err()}</p>
      </Show>
    </>
  );
}

function Report(r: BackupReport) {
  return (
    <>
      <span class="opt-d mono">{tilde(r.place)}</span>
      <Show when={r.ok_us}>
        <span class="opt-d" classList={{ bad: r.late }}>{t().backups.last(when(r.ok_us))}</span>
      </Show>
      <Show when={r.error} fallback={<Show when={r.waiting}><span class="opt-d">{t().backups.waiting}</span></Show>}>
        {(e) => <span class="opt-d bad">{errText(e())}</span>}
      </Show>
      <Show when={r.warning}>{(w) => <span class="opt-d">{errText(w())}</span>}</Show>
    </>
  );
}
